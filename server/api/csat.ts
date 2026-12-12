import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, AuthenticatedRequest, guardTicketAccess, Role } from '../middleware/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';
import { Action, Resource } from '../../shared/rbac';

const router = Router();
const prismaClient = prisma as any;

router.use(authenticate);

// Submit CSAT Feedback (1-5 stars + comment + tags)
router.post('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    const { ticketId, rating, comment, tags } = req.body || {};
    const numTicketId = Number(ticketId);
    const numRating = Number(rating);

    if (!ticketId || Number.isNaN(numTicketId)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Valid ticketId is required' });
    }
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Rating must be an integer between 1 and 5' });
    }

    // Only clients or admins can submit customer satisfaction feedback
    const isClient = user.role === Role.CLIENT_USER || user.role === Role.CLIENT_ADMIN || user.role === 'CUSTOMER_USER' || user.role === 'CUSTOMER_ADMIN' || user.role === 'USER';
    const isAdmin = user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN;
    if (!isClient && !isAdmin) {
      auditDenial(user, 'CSAT', 'create', req, numTicketId, 'Only clients or administrators can submit CSAT ratings');
      return res.status(403).json({ error: 'FORBIDDEN: Only clients may submit CSAT feedback' });
    }

    const ticket = await prismaClient.ticket.findUnique({ where: { id: numTicketId } });
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const guard = guardTicketAccess(user, ticket, Action.READ);
    if (!guard.allowed) {
      auditDenial(user, 'CSAT', 'create', req, numTicketId, guard.reason || 'Out of scope');
      return res.status(403).json({ error: guard.reason || 'Forbidden: Cannot rate a ticket outside your scope' });
    }

    // Prevent duplicate CSAT submission for the same ticket
    const existing = await prismaClient.csatFeedback.findFirst({ where: { ticketId: numTicketId } });
    if (existing) {
      return res.status(409).json({ error: 'CSAT_ALREADY_SUBMITTED', message: 'Feedback has already been recorded for this ticket.' });
    }

    const created = await prismaClient.csatFeedback.create({
      data: {
        ticketId: numTicketId,
        ticketKey: ticket.ticketKey,
        organizationId: ticket.organizationId || user.organizationId || null,
        departmentId: ticket.assignedDeptId || ticket.departmentId || null,
        agentId: ticket.assignedToUserId || ticket.assignedAgentId || null,
        submittedById: user.id,
        submittedByName: user.fullName || user.email,
        rating: numRating,
        comment: typeof comment === 'string' ? comment.trim() : '',
        tags: Array.isArray(tags) ? tags : [],
        reopened: false,
      },
    });

    await prismaClient.ticket.update({
      where: { id: numTicketId },
      data: {
        csatRating: numRating,
        csatComment: created.comment,
        csatSubmittedAt: created.createdAt,
      },
    });

    await prismaClient.auditLog.create({
      data: {
        ticketId: numTicketId,
        action: 'CSAT_SUBMITTED',
        oldValue: null,
        newValue: JSON.stringify({ rating: numRating, comment: created.comment, submittedBy: user.email }),
        performedBy: user.id,
      },
    });

    auditSuccess(user, Resource.REPORT, Action.CREATE, req, numTicketId);
    const io = req.app.get('io');
    if (io) {
      const deptId = ticket.assignedDeptId || ticket.departmentId;
      if (deptId) io.to(`dept:${deptId}:tickets`).emit('csat:submitted', created);
      if (ticket.organizationId) io.to(`org:${ticket.organizationId}:tickets`).emit('csat:submitted', created);
      io.to('staff:global:tickets').emit('csat:submitted', created);
    }

    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to submit CSAT feedback: ' + err.message });
  }
});

// List CSAT Feedback (scoped by role)
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    const role = user.role as Role;
    const where: any = {};

    if (role === Role.TELEPHONY_OPERATOR) {
      auditDenial(user, 'CSAT', 'read', req, null, 'Telephony Operator cannot access CSAT reports');
      return res.status(403).json({ error: 'FORBIDDEN: Telephony Operator cannot access CSAT analytics' });
    }

    if (role === Role.DEPT_MANAGER || role === Role.AGENT_L3 || role === Role.AGENT_L2 || role === Role.AGENT_L1) {
      const deptId = user.departmentId || user.defaultDeptId;
      if (!deptId) return res.json([]);
      where.departmentId = deptId;
    } else if (role === Role.CLIENT_ADMIN) {
      if (user.organizationId) where.organizationId = user.organizationId;
      else where.submittedById = user.id;
    } else if (role === Role.CLIENT_USER) {
      where.submittedById = user.id;
    }

    const list = await prismaClient.csatFeedback.findMany({ where });
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to load CSAT feedbacks: ' + err.message });
  }
});

// CSAT Summary & Breakdown by Department / Agent
router.get('/summary', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    const role = user.role as Role;

    if (role === Role.TELEPHONY_OPERATOR) {
      auditDenial(user, 'CSAT', 'read', req, null, 'Telephony Operator cannot access CSAT summary');
      return res.status(403).json({ error: 'FORBIDDEN: Telephony Operator cannot access CSAT summary' });
    }

    const where: any = {};
    if (role === Role.DEPT_MANAGER || role === Role.AGENT_L3 || role === Role.AGENT_L2 || role === Role.AGENT_L1) {
      const deptId = user.departmentId || user.defaultDeptId;
      where.departmentId = deptId || '__none__';
    } else if (role === Role.CLIENT_ADMIN) {
      if (user.organizationId) where.organizationId = user.organizationId;
      else where.submittedById = user.id;
    } else if (role === Role.CLIENT_USER) {
      where.submittedById = user.id;
    }

    const [list, departments, allUsers] = await Promise.all([
      prismaClient.csatFeedback.findMany({ where }),
      prismaClient.department.findMany(),
      prismaClient.user.findMany(),
    ]);

    const totalResponses = list.length;
    const avgScore = totalResponses
      ? Number((list.reduce((sum: number, c: any) => sum + c.rating, 0) / totalResponses).toFixed(2))
      : 0;
    const satisfiedCount = list.filter((c: any) => c.rating >= 4).length;
    const satisfactionRate = totalResponses ? Math.round((satisfiedCount / totalResponses) * 100) : 0;

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    list.forEach((c: any) => {
      if (distribution[c.rating] !== undefined) distribution[c.rating]++;
    });

    const byDepartment = departments
      .filter((d: any) => !where.departmentId || d.id === where.departmentId)
      .map((d: any) => {
        const deptItems = list.filter((c: any) => c.departmentId === d.id);
        const avg = deptItems.length
          ? Number((deptItems.reduce((s: number, c: any) => s + c.rating, 0) / deptItems.length).toFixed(2))
          : 0;
        const sat = deptItems.length
          ? Math.round((deptItems.filter((c: any) => c.rating >= 4).length / deptItems.length) * 100)
          : 0;
        return {
          departmentId: d.id,
          departmentName: d.name,
          responses: deptItems.length,
          avgScore: avg,
          satisfactionRate: sat,
        };
      });

    const agentMap = new Map<string, any[]>();
    list.forEach((c: any) => {
      if (!c.agentId) return;
      const arr = agentMap.get(c.agentId) || [];
      arr.push(c);
      agentMap.set(c.agentId, arr);
    });

    const byAgent = Array.from(agentMap.entries()).map(([agentId, items]) => {
      const ag = allUsers.find((u: any) => u.id === agentId);
      const avg = Number((items.reduce((s, c) => s + c.rating, 0) / items.length).toFixed(2));
      return {
        agentId,
        agentName: ag?.fullName || ag?.email || agentId,
        role: ag?.role || 'AGENT',
        responses: items.length,
        avgScore: avg,
        satisfactionRate: Math.round((items.filter(c => c.rating >= 4).length / items.length) * 100),
      };
    });

    const dissatisfiedCases = list.filter((c: any) => c.rating <= 2);

    return res.json({
      totalResponses,
      avgScore,
      satisfactionRate,
      distribution,
      byDepartment,
      byAgent,
      dissatisfiedCases,
      recentFeedback: list.slice(0, 10),
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to summarize CSAT: ' + err.message });
  }
});

// Reopen a dissatisfied ticket from CSAT review
router.post('/:id/reopen', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    const role = user.role as Role;
    const { id } = req.params;
    const { reason } = req.body || {};

    if (![Role.SUPER_ADMIN, Role.ADMIN, Role.DEPT_MANAGER, Role.CLIENT_ADMIN, Role.CLIENT_USER].includes(role)) {
      auditDenial(user, 'CSAT', 'update', req, id, 'Unauthorized CSAT reopen attempt');
      return res.status(403).json({ error: 'FORBIDDEN: Insufficient permissions to reopen dissatisfied case' });
    }

    const csat = await prismaClient.csatFeedback.findUnique({ where: { id } });
    if (!csat) return res.status(404).json({ error: 'CSAT feedback record not found' });

    const ticket = await prismaClient.ticket.findUnique({ where: { id: csat.ticketId } });
    if (!ticket) return res.status(404).json({ error: 'Linked ticket not found' });

    const guard = guardTicketAccess(user, ticket, Action.UPDATE);
    if (!guard.allowed) {
      auditDenial(user, 'CSAT', 'update', req, id, guard.reason || 'Out of scope CSAT reopen');
      return res.status(403).json({ error: guard.reason || 'OUT_OF_SCOPE: Cannot reopen this ticket' });
    }

    if (role === Role.DEPT_MANAGER) {
      const userDept = user.departmentId || user.defaultDeptId;
      if (!userDept || ticket.assignedDeptId !== userDept) {
        return res.status(403).json({ error: 'OUT_OF_SCOPE: Cannot reopen ticket outside your department' });
      }
    } else if (role === Role.CLIENT_ADMIN) {
      if (!user.organizationId || ticket.organizationId !== user.organizationId) {
        return res.status(403).json({ error: 'OUT_OF_SCOPE: Cannot reopen ticket outside your organization' });
      }
    } else if (role === Role.CLIENT_USER) {
      if (ticket.createdById !== user.id) {
        return res.status(403).json({ error: 'OUT_OF_SCOPE: You can only reopen your own tickets' });
      }
      if (user.organizationId && ticket.organizationId && ticket.organizationId !== user.organizationId) {
        return res.status(403).json({ error: 'OUT_OF_SCOPE: Cannot reopen ticket outside your organization' });
      }
    }

    const reopenNote = reason || 'Reopened following low CSAT feedback score for quality follow-up';
    const updatedCsat = await prismaClient.csatFeedback.update({
      where: { id },
      data: { reopened: true, reopenReason: reopenNote },
    });

    const updatedTicket = await prismaClient.ticket.update({
      where: { id: csat.ticketId },
      data: { status: 'REOPENED', completedAt: null },
    });

    await prismaClient.auditLog.create({
      data: {
        ticketId: csat.ticketId,
        action: 'CSAT_DISPUTE_REOPENED',
        oldValue: JSON.stringify({ status: ticket.status, csatRating: csat.rating }),
        newValue: JSON.stringify({ status: 'REOPENED', reason: reopenNote }),
        performedBy: user.id,
      },
    });

    return res.json({
      ok: true,
      csat: updatedCsat,
      ticket: updatedTicket,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to reopen dissatisfied case: ' + err.message });
  }
});

export default router;
