import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';
import { Resource, Action } from '../../shared/rbac';

const router = Router();
router.use(authenticate);

/* ── A. Ticket assignment ─────────────────────────────────────────────── */
router.patch('/tickets/:id/assign',
  authorize(Resource.TICKET, Action.ASSIGN),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const ticketId = Number(req.params.id);
      const { agentId, reason, departmentId } = req.body;
      const user = req.user;

      const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
      if (!ticket) return res.status(404).json({ error: 'NOT_FOUND' });

      let agent: any = null;
      if (agentId) {
        agent = await prisma.user.findUnique({ where: { id: agentId } });
        if (!agent || agent.isActive === false) {
          return res.status(400).json({ error: 'INVALID_AGENT' });
        }
      }

      const isAdmin = user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN;
      const ticketDept = ticket.assignedDeptId || ticket.departmentId;
      const userDept = user.departmentId || user.defaultDeptId;

      if (!isAdmin) {
        if (ticketDept && userDept && ticketDept !== userDept) {
          auditDenial(user, 'TICKET', 'assign', req, ticketId, 'Out of department scope');
          return res.status(403).json({ error: 'OUT_OF_SCOPE' });
        }
        if (agent && agent.departmentId && ticketDept && agent.departmentId !== ticketDept) {
          auditDenial(user, 'TICKET', 'assign', req, ticketId, 'Cross-department assign forbidden');
          return res.status(403).json({ error: 'CROSS_DEPT_ASSIGN_FORBIDDEN' });
        }
      }

      const previousAgentId = ticket.assignedToUserId || ticket.assignedAgentId || null;
      const assignedAt = new Date().toISOString();

      const updateData: any = {
        assignedToUserId: agentId || null,
        assignedAgentId: agentId || null,
        assignedById: user.id,
        assignedAt,
        status: agentId ? 'ASSIGNED' : ticket.status,
      };
      if (departmentId) {
        updateData.assignedDeptId = departmentId;
        updateData.departmentId = departmentId;
      }

      const updated = await prisma.ticket.update({
        where: { id: ticketId },
        data: updateData,
      });

      const assignment = await prisma.assignment.create({
        data: {
          ticketId,
          assignedToUserId: agentId || 'unassigned',
          assignedByUserId: user.id,
          previousAssignedToUserId: previousAgentId,
          departmentId: departmentId || ticketDept,
          reason: reason || 'Ticket assigned via console',
        },
      });

      await prisma.auditLog.create({
        data: {
          ticketId,
          action: 'ASSIGNED',
          oldValue: JSON.stringify({ assignedTo: previousAgentId }),
          newValue: JSON.stringify({ assignedTo: agentId, assignedBy: user.id, reason }),
          performedBy: user.id,
        },
      });

      auditSuccess(user, Resource.TICKET, Action.ASSIGN, req, ticket.id);

      const io = req.app.get('io');
      if (io) {
        if (ticketDept) io.to(`dept:${ticketDept}:tickets`).emit('ticket:assigned', { ticketId: ticket.id, agentId });
        if (agentId) io.to(`user:${agentId}`).emit('ticket:assigned', { ticketId: ticket.id });
      }

      return res.json({
        ok: true,
        success: true,
        assignment,
        ticket: updated,
      });
    } catch (err: any) {
      return res.status(500).json({ error: 'Assignment failed: ' + err.message });
    }
  }
);

/* ── B. Client -> Agent permanent link (account manager) ───────────────── */
router.post('/customers/:orgId/agents',
  authorize(Resource.CUSTOMER, Action.UPDATE),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user;
      if (user.role !== Role.ADMIN && user.role !== Role.SUPER_ADMIN) {
        auditDenial(user, 'CUSTOMER', 'update', req, req.params.orgId, 'Admin only');
        return res.status(403).json({ error: 'ADMIN_ONLY' });
      }

      const { orgId } = req.params;
      const { agentId, notes, isPrimary } = req.body;

      const org = await prisma.organization.findUnique({ where: { id: orgId } });
      if (!org) return res.status(404).json({ error: 'NOT_FOUND' });

      const agent = await prisma.user.findUnique({ where: { id: agentId } });
      if (!agent || agent.isActive === false) return res.status(400).json({ error: 'INVALID_AGENT' });

      const link = await prisma.clientAgentLink.create({
        data: {
          organizationId: orgId,
          agentId,
          assignedById: user.id,
          notes: notes || 'Primary dedicated technical account lead',
          isPrimary: Boolean(isPrimary ?? true),
        },
      });

      auditSuccess(user, Resource.CUSTOMER, Action.UPDATE, req, orgId);
      return res.status(201).json({
        ok: true,
        success: true,
        link,
        organization: org.name,
        agentName: agent.fullName,
      });
    } catch (err: any) {
      return res.status(500).json({ error: 'Link creation failed: ' + err.message });
    }
  }
);

/* ── B2. List assigned agents for customer organization ────────────────── */
router.get('/customers/:orgId/agents',
  authorize(Resource.CUSTOMER, Action.READ),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user;
      const { orgId } = req.params;
      if ((user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) && user.organizationId !== orgId) {
        auditDenial(user, Resource.CUSTOMER, Action.READ, req, orgId, 'Cross-organization agent link access forbidden');
        return res.status(403).json({ error: 'FORBIDDEN: Cannot access agent links for another organization' });
      }
      const links = await prisma.clientAgentLink.findMany({ where: { organizationId: orgId } });
      const agents = await prisma.user.findMany();

      const enriched = links.map((l: any) => {
        const ag = agents.find((u: any) => u.id === l.agentId);
        return {
          ...l,
          agent: ag ? { id: ag.id, fullName: ag.fullName, email: ag.email, role: ag.role, phone: ag.phone } : null,
        };
      });

      return res.json(enriched);
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to fetch customer agents: ' + err.message });
    }
  }
);

/* ── B3. Delete assigned agent link ────────────────────────────────────── */
router.delete('/customers/:orgId/agents/:agentId',
  authorize(Resource.CUSTOMER, Action.UPDATE),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user;
      if (user.role !== Role.ADMIN && user.role !== Role.SUPER_ADMIN) {
        return res.status(403).json({ error: 'ADMIN_ONLY' });
      }
      const { orgId, agentId } = req.params;
      await prisma.clientAgentLink.deleteMany({
        where: { organizationId: orgId, agentId },
      });
      return res.json({ success: true, message: 'Agent unlinked from customer organization' });
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to unlink agent: ' + err.message });
    }
  }
);

/* ── C. Bulk reassignment (offboarding / shift handoffs) ───────────────── */
router.post('/tickets/bulk-reassign',
  authorize(Resource.TICKET, Action.ASSIGN),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { fromAgentId, toAgentId, deptId, ticketIds, reason } = req.body;
      const user = req.user;
      const isAdmin = user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN;
      const userDept = user.departmentId || user.defaultDeptId;

      if (!isAdmin && !userDept) {
        auditDenial(user, 'TICKET', 'assign', req, null, 'Bulk reassign requires department assignment');
        return res.status(403).json({ error: 'OUT_OF_SCOPE' });
      }
      if (!isAdmin && deptId && deptId !== userDept) {
        auditDenial(user, 'TICKET', 'assign', req, null, 'Bulk reassign cross-department forbidden');
        return res.status(403).json({ error: 'OUT_OF_SCOPE' });
      }

      const targetAgentId = toAgentId || req.body.targetAgentId || null;
      if (!isAdmin && targetAgentId) {
        const targetAgent = await prisma.user.findUnique({ where: { id: targetAgentId } });
        const targetDept = targetAgent?.departmentId || targetAgent?.defaultDeptId;
        if (targetAgent && targetDept && targetDept !== userDept) {
          auditDenial(user, 'TICKET', 'assign', req, null, 'Cross-department bulk target agent forbidden');
          return res.status(403).json({ error: 'CROSS_DEPT_ASSIGN_FORBIDDEN' });
        }
      }

      let affected: any[] = [];
      if (fromAgentId && deptId) {
        const allTickets = await prisma.ticket.findMany({ where: {} });
        affected = allTickets.filter((t: any) => {
          const tDept = t.assignedDeptId || t.departmentId;
          const tAgent = t.assignedToUserId || t.assignedAgentId;
          return tDept === deptId && tAgent === fromAgentId;
        });
      } else if (Array.isArray(ticketIds) && ticketIds.length > 0) {
        const allTickets = await prisma.ticket.findMany({ where: {} });
        const idSet = new Set(ticketIds.map(Number));
        affected = allTickets.filter((t: any) => idSet.has(Number(t.id)));
        if (!isAdmin) {
          const foreignTicket = affected.find((t: any) => (t.assignedDeptId || t.departmentId) !== userDept);
          if (foreignTicket) {
            auditDenial(user, 'TICKET', 'assign', req, foreignTicket.id, 'Bulk reassign ticketIds contains foreign department ticket');
            return res.status(403).json({ error: 'OUT_OF_SCOPE: All tickets in bulk reassign must belong to your department' });
          }
        }
      }

      const assignedAt = new Date().toISOString();

      for (const t of affected) {
        await prisma.ticket.update({
          where: { id: Number(t.id) },
          data: {
            assignedToUserId: targetAgentId,
            assignedAgentId: targetAgentId,
            assignedById: user.id,
            assignedAt,
          },
        });
        await prisma.assignment.create({
          data: {
            ticketId: Number(t.id),
            assignedToUserId: targetAgentId || 'unassigned',
            assignedByUserId: user.id,
            previousAssignedToUserId: t.assignedToUserId || t.assignedAgentId,
            departmentId: deptId || t.assignedDeptId,
            reason: reason || 'Bulk reassignment',
          },
        });
      }

      auditSuccess(user, Resource.TICKET, Action.ASSIGN, req, null);
      return res.json({
        ok: true,
        success: true,
        count: affected.length,
        ticketIds: affected.map((t: any) => t.id),
      });
    } catch (err: any) {
      return res.status(500).json({ error: 'Bulk reassignment failed: ' + err.message });
    }
  }
);

/* ── Logs ──────────────────────────────────────────────────────────────── */
router.get('/assignments/logs',
  authorize(Resource.AUDIT_LOG, Action.READ),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const ticketId = req.query.ticketId as string;
      const where: any = {};
      if (ticketId) where.ticketId = ticketId;
      const logs = await prisma.assignment.findMany({ where });
      return res.json(logs);
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to fetch logs: ' + err.message });
    }
  }
);

router.get('/access-logs',
  authorize(Resource.AUDIT_LOG, Action.READ),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const logs = await prisma.accessLog.findMany({ take: 300 });
      return res.json(logs);
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to fetch access logs: ' + err.message });
    }
  }
);

export default router;
