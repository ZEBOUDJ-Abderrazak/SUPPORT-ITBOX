import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../utils/prisma';
import { saveLocalFile, validateUploadFile } from '../utils/localStorage';
import { clientAgentLinks } from '../utils/mockDb';
import { guardTicketAccess, Role } from '../middleware/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';
import { Action, PERMISSIONS, Resource } from '../../shared/rbac';
import { computeSlaDeadline, isTicketResolvedStatus } from '../../shared/sla';
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';

const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

// Synchronous per-ticket mutex preventing concurrent claim race conditions
const claimInFlight = new Set<number>();

function csvEscape(val: any): string {
  let str = val === null || val === undefined ? '' : String(val);
  // Neutralize CSV formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const VALID_TICKET_STATUSES = new Set([
  'NEW',
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'PENDING_CUSTOMER',
  'PENDING_VENDOR',
  'ESCALATED',
  'RESOLVED',
  'COMPLETED',
  'CLOSED',
  'REOPENED',
]);

const VALID_TICKET_PRIORITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

function emitScopedTicketEvent(io: any, ticket: any, eventName: string, payload: any) {
  if (!io || !ticket) return;
  const deptId = ticket.assignedDeptId || ticket.departmentId;
  if (deptId) {
    io.to(`dept:${deptId}:tickets`).emit(eventName, payload);
  }
  if (ticket.organizationId) {
    io.to(`org:${ticket.organizationId}:tickets`).emit(eventName, payload);
  }
  io.to('staff:global:tickets').emit(eventName, payload);
  io.to(`ticket:${ticket.id}`).emit(eventName, payload);
}

function buildTicketScopeWhere(user: any, contextDept?: string) {
  const where: any = {};
  const role = user.role;

  if (role === Role.SUPER_ADMIN || role === Role.ADMIN || role === Role.FINANCE || role === Role.AUDITOR || role === Role.API_SERVICE) {
    // Global read scope
  } else if (role === Role.DEPT_MANAGER || role === Role.AGENT_L3 || role === Role.AGENT_L2) {
    const deptId = user.departmentId || user.defaultDeptId;
    if (deptId) {
      where.assignedDeptId = deptId;
    } else {
      where.id = -999999; // fail closed if scoped staff lacks department
    }
  } else if (role === Role.AGENT_L1) {
    const deptId = user.departmentId || user.defaultDeptId;
    if (deptId) {
      where.assignedDeptId = deptId;
      where.agentL1Scope = { userId: user.id };
    } else {
      where.id = -999999;
    }
  } else if (role === Role.FIELD_TECH) {
    where.fieldTechScope = { userId: user.id };
  } else if (role === Role.CLIENT_ADMIN || role === 'CUSTOMER_ADMIN') {
    if (user.organizationId) {
      where.organizationId = user.organizationId;
    } else {
      where.createdById = user.id;
    }
  } else if (role === Role.CLIENT_USER || role === 'CUSTOMER_USER' || role === 'USER') {
    where.createdById = user.id;
  } else {
    where.id = -999999; // fail closed
  }

  if ((user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN) && contextDept && contextDept !== 'ALL') {
    where.assignedDeptId = contextDept;
  }

  return where;
}

function filterTicketsByQuery(tickets: any[], query: any) {
  const { slaStatus, startDate, endDate, search } = query;
  let result = tickets;

  if (slaStatus && slaStatus !== 'ALL') {
    result = result.filter((t: any) => t.slaStatus === slaStatus);
  }
  if (startDate) {
    const sTime = new Date(startDate as string).getTime();
    if (!Number.isNaN(sTime)) {
      result = result.filter((t: any) => new Date(t.createdAt).getTime() >= sTime);
    }
  }
  if (endDate) {
    const eTime = new Date(endDate as string).getTime() + 86400000;
    if (!Number.isNaN(eTime)) {
      result = result.filter((t: any) => new Date(t.createdAt).getTime() <= eTime);
    }
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    result = result.filter((t: any) =>
      (t.ticketKey && t.ticketKey.toLowerCase().includes(q)) ||
      (t.title && t.title.toLowerCase().includes(q)) ||
      (t.description && t.description.toLowerCase().includes(q)) ||
      (t.organizationName && t.organizationName.toLowerCase().includes(q)) ||
      (t.requesterName && t.requesterName.toLowerCase().includes(q))
    );
  }

  return result;
}

export const createTicket = async (req: AuthRequest, res: Response) => {
  let { title, description, chosenDeptId, otAssetTag, priority, assetId, organizationId, category } = req.body;
  const user = req.user;
  const userId = user.id;

  if (!title || typeof title !== 'string' || title.trim().length < 2) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Ticket title is required (minimum 2 characters)' });
  }

  // Validate uploaded files before touching DB
  const files = req.files as Express.Multer.File[];
  if (files && files.length > 0) {
    for (const file of files) {
      const check = validateUploadFile(file);
      if (!check.valid) {
        return res.status(400).json({ error: `INVALID_UPLOAD: ${check.reason}` });
      }
    }
  }

  // Forgery check: CLIENT_USER or CLIENT_ADMIN cannot forge a different organizationId
  if (user.role === Role.CLIENT_USER || user.role === Role.CLIENT_ADMIN) {
    if (organizationId && user.organizationId && organizationId !== user.organizationId) {
      auditDenial(user, 'TICKET', 'create', req, null, 'Cross-organization ticket forgery attempt');
      return res.status(403).json({ error: 'FORBIDDEN_ORG_FORGERY: Cannot create tickets for other organizations' });
    }
  }

  // Dept check: AGENT_L1 / AGENT_L2 / AGENT_L3 cannot forge ticket to another dept
  if (user.role === Role.AGENT_L1 || user.role === Role.AGENT_L2 || user.role === Role.AGENT_L3) {
    const agentDept = user.departmentId || user.defaultDeptId;
    if (agentDept) {
      chosenDeptId = agentDept;
    }
  }

  const effectiveOrgId = (user.role === Role.CLIENT_USER || user.role === Role.CLIENT_ADMIN)
    ? (user.organizationId || organizationId)
    : (organizationId || user.organizationId);

  const cleanDescription = DOMPurify.sanitize(description || '', {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'pre', 'code', 'img'],
    ALLOWED_ATTR: ['href', 'src', 'alt'],
  });

  const assignedDeptId = chosenDeptId === 'general' ? null : (chosenDeptId || (user.departmentId || user.defaultDeptId || null));

  // Auto-assign to customer designated primary fidelity agent if configured
  let assignedAgentId: string | null = null;
  let isFidelityTicket = false;
  if (effectiveOrgId) {
    const primaryLink = (clientAgentLinks || []).find((l: any) => l.organizationId === effectiveOrgId);
    if (primaryLink) {
      assignedAgentId = primaryLink.agentId;
      isFidelityTicket = true;
    }
  }

  const safePriority = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(priority) ? priority : 'MEDIUM';
  const slaDeadline = computeSlaDeadline(safePriority);

  const ticket = await (prisma.ticket as any).create({
    data: {
      title: title.trim(),
      description: cleanDescription,
      createdById: userId,
      organizationId: effectiveOrgId || undefined,
      assetId: assetId || undefined,
      category: category || 'General IT',
      assignedDeptId,
      assignedToUserId: assignedAgentId,
      assignedAgentId,
      isFidelityTicket,
      fidelityAgentId: assignedAgentId,
      departmentChosenByUser: chosenDeptId,
      otAssetTag,
      priority: safePriority,
      slaDeadline,
    },
  });

  const updatedTicket = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { ticketKey: `TKT-${new Date().getFullYear()}-${String(ticket.id).padStart(4, '0')}` },
  });

  if (files && files.length > 0) {
    const clientUser = await prisma.user.findUnique({ where: { id: userId } });
    const rawClientName = (clientUser?.fullName || clientUser?.email || 'client').split('@')[0];
    const cleanClientName = rawClientName.replace(/[^a-zA-Z0-9-_]/g, '_');
    const cleanTicketKey = updatedTicket.ticketKey.replace(/[^a-zA-Z0-9-_]/g, '_');

    for (const file of files) {
      const cleanOriginalName = file.originalname.replace(/[^a-zA-Z0-9.-_]/g, '_');
      const customFileName = `${cleanClientName}_${cleanTicketKey}_${cleanOriginalName}`;
      const storagePath = await saveLocalFile(file, ticket.id, customFileName);
      await prisma.attachment.create({
        data: { ticketId: ticket.id, fileName: customFileName, storagePath, uploadedBy: userId },
      });
    }
  }

  await prisma.auditLog.create({
    data: {
      ticketId: ticket.id,
      action: 'TICKET_CREATED',
      oldValue: null,
      newValue: JSON.stringify({ title: updatedTicket.title, priority: safePriority, assignedDeptId }),
      performedBy: userId,
    },
  });

  const io = req.app.get('io');
  if (io) {
    io.to(`dept:${assignedDeptId || 'unassigned'}:tickets`).emit('ticket:new', updatedTicket);
    if (effectiveOrgId) {
      io.to(`org:${effectiveOrgId}:tickets`).emit('ticket:new', updatedTicket);
    }
  }

  res.status(201).json(updatedTicket);
};

export const getTicketById = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  if (Number.isNaN(ticketId)) return res.status(400).json({ error: 'Invalid ticket ID' });

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const guard = await guardTicketAccess(req.user, ticket, Action.READ);
  if (!guard.allowed) {
    auditDenial(req.user, 'TICKET', 'read', req, ticketId, guard.reason || 'Ticket access out of scope');
    return res.status(403).json({ error: guard.reason || 'Forbidden: Access denied to ticket' });
  }

  res.json(ticket);
};

export const getTickets = async (req: AuthRequest, res: Response) => {
  const {
    status,
    priority,
    departmentId,
    supportGroupId,
    assignedToUserId,
    organizationId,
    assetId,
    paginated,
    page,
    limit,
  } = req.query;
  const user = req.user;
  const contextDept = req.headers['x-department-context'] as string;
  const where = buildTicketScopeWhere(user, contextDept);

  if (status && status !== 'ALL') where.status = status;
  if (priority && priority !== 'ALL') where.priority = priority;
  if (departmentId && departmentId !== 'ALL') {
    // Do not allow scoped users to override their own department filter
    if (user.role === Role.SUPER_ADMIN || user.role === Role.ADMIN || user.role === Role.AUDITOR || user.role === Role.FINANCE) {
      where.assignedDeptId = departmentId;
    }
  }
  if (supportGroupId && supportGroupId !== 'ALL') where.supportGroupId = supportGroupId;
  if (assignedToUserId && assignedToUserId !== 'ALL') where.assignedToUserId = assignedToUserId;
  if (organizationId && organizationId !== 'ALL') {
    if (user.role !== Role.CLIENT_ADMIN && user.role !== Role.CLIENT_USER) {
      where.organizationId = organizationId;
    }
  }
  if (assetId && assetId !== 'ALL') where.assetId = assetId;

  let tickets = await prisma.ticket.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  tickets = filterTicketsByQuery(tickets, req.query);

  if (paginated === 'true' || page !== undefined) {
    const pageNum = Math.max(1, Number(page) || 1);
    const pageSize = Math.max(1, Math.min(100, Number(limit) || 20));
    const total = tickets.length;
    const start = (pageNum - 1) * pageSize;
    const slice = tickets.slice(start, start + pageSize);
    return res.json({
      data: slice,
      total,
      page: pageNum,
      limit: pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  }

  res.json(tickets);
};

export const exportTicketsCsv = async (req: AuthRequest, res: Response) => {
  const user = req.user;
  const contextDept = req.headers['x-department-context'] as string;
  const where = buildTicketScopeWhere(user, contextDept);

  let tickets = await prisma.ticket.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });
  tickets = filterTicketsByQuery(tickets, req.query);

  const header = ['TicketKey', 'Title', 'Status', 'Priority', 'SLAStatus', 'Department', 'Organization', 'AssignedAgent', 'CreatedAt'].join(',');
  const rows = tickets.map((t: any) =>
    [
      csvEscape(t.ticketKey),
      csvEscape(t.title),
      csvEscape(t.status),
      csvEscape(t.priority),
      csvEscape(t.slaStatus),
      csvEscape(t.assignedDept?.name || t.assignedDeptId || 'General'),
      csvEscape(t.organizationName || ''),
      csvEscape(t.assignedAgent?.fullName || 'Unassigned'),
      csvEscape(t.createdAt ? new Date(t.createdAt).toISOString() : ''),
    ].join(',')
  );

  const csv = [header, ...rows].join('\n');

  await prisma.auditLog.create({
    data: {
      ticketId: 0,
      action: 'TICKETS_EXPORTED',
      oldValue: null,
      newValue: JSON.stringify({ count: tickets.length, exportedBy: user.email }),
      performedBy: user.id,
    },
  });
  auditSuccess(user, Resource.TICKET, Action.EXPORT, req, null);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="itbox-tickets-export.csv"');
  res.send(csv);
};

export const updateTicketStatus = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { status, priority } = req.body;

  if (status !== undefined && !VALID_TICKET_STATUSES.has(status)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Invalid ticket status' });
  }
  if (priority !== undefined && !VALID_TICKET_PRIORITIES.has(priority)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Invalid ticket priority' });
  }

  const oldTicket = await prisma.ticket.findUnique({ where: { id: Number(id) } });
  if (!oldTicket) return res.status(404).json({ error: 'Ticket not found' });

  const requiredAction = (status === 'ESCALATED' || priority === 'CRITICAL') ? 'escalate' : 'update';
  const guard = guardTicketAccess(req.user, oldTicket, requiredAction);
  if (!guard.allowed) {
    auditDenial(req.user.id, req.user.role, 'TICKET', requiredAction, req.ip || '127.0.0.1', guard.reason || 'Denied by RBAC ticket guard', id);
    return res.status(403).json({ error: guard.reason || 'Forbidden: Insufficient permissions to update ticket' });
  }

  const updateData: any = {};
  if (status) {
    updateData.status = status;
    if (isTicketResolvedStatus(status)) {
      if (!oldTicket.completedAt) updateData.completedAt = new Date();
    } else {
      updateData.completedAt = null;
    }
  }
  if (priority) {
    updateData.priority = priority;
    if (priority !== oldTicket.priority) {
      updateData.slaDeadline = computeSlaDeadline(priority);
    }
  }

  const ticket = await prisma.ticket.update({
    where: { id: Number(id) },
    data: updateData,
  });

  if (status) {
    await prisma.auditLog.create({
      data: {
        ticketId: ticket.id,
        action: 'STATUS_CHANGE',
        oldValue: JSON.stringify({ status: oldTicket.status }),
        newValue: JSON.stringify({ status }),
        performedBy: req.user.id,
      },
    });
  }
  if (priority) {
    await prisma.auditLog.create({
      data: {
        ticketId: ticket.id,
        action: 'PRIORITY_CHANGE',
        oldValue: JSON.stringify({ priority: oldTicket.priority }),
        newValue: JSON.stringify({ priority }),
        performedBy: req.user.id,
      },
    });
  }
  emitScopedTicketEvent(req.app.get('io'), ticket, 'ticket:updated', ticket);
  res.json(ticket);
};

export const completeTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const guard = guardTicketAccess(req.user, ticket, Action.UPDATE);
  if (!guard.allowed) {
    auditDenial(req.user, 'TICKET', 'update', req, ticketId, guard.reason || 'Forbidden ticket completion');
    return res.status(403).json({ error: guard.reason || 'Not authorized to complete this ticket' });
  }

  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data: { status: 'COMPLETED', completedAt: new Date() },
  });
  await prisma.auditLog.create({
    data: { ticketId, action: 'USER_COMPLETED', oldValue: JSON.stringify({ status: ticket.status }), newValue: JSON.stringify({ status: 'COMPLETED' }), performedBy: req.user.id },
  });
  emitScopedTicketEvent(req.app.get('io'), updated, 'ticket:updated', updated);
  res.json(updated);
};

export const openTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const guard = guardTicketAccess(req.user, ticket, Action.UPDATE);
  if (!guard.allowed) {
    auditDenial(req.user, 'TICKET', 'update', req, ticketId, guard.reason || 'Forbidden ticket reopen');
    return res.status(403).json({ error: guard.reason || 'Not authorized to reopen this ticket' });
  }

  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data: { status: 'OPEN', completedAt: null },
  });
  await prisma.auditLog.create({
    data: { ticketId, action: 'USER_REOPENED', oldValue: JSON.stringify({ status: ticket.status }), newValue: JSON.stringify({ status: 'OPEN' }), performedBy: req.user.id },
  });
  emitScopedTicketEvent(req.app.get('io'), updated, 'ticket:updated', updated);
  res.json(updated);
};

export const reassignDepartment = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const { newDeptId, departmentId } = req.body || {};
  const targetDeptId = newDeptId || departmentId;
  const user = req.user;

  const oldTicket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!oldTicket) return res.status(404).json({ error: 'Ticket not found' });

  const guard = guardTicketAccess(user, oldTicket, Action.ASSIGN);
  if (!guard.allowed) {
    auditDenial(user, 'TICKET', 'assign', req, ticketId, guard.reason || 'Out of scope department reassignment');
    return res.status(403).json({ error: guard.reason || 'Forbidden: Out of scope' });
  }

  const isAdmin = user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN;
  const userDept = user.departmentId || user.defaultDeptId;
  const oldDept = oldTicket.assignedDeptId || oldTicket.departmentId;
  if (!isAdmin && oldDept && userDept && oldDept !== userDept) {
    auditDenial(user, 'TICKET', 'assign', req, ticketId, 'Cross-department ticket transfer forbidden');
    return res.status(403).json({ error: 'CROSS_DEPT_FORBIDDEN: Cannot reassign tickets belonging to another department' });
  }

  if (!targetDeptId || typeof targetDeptId !== 'string') {
    return res.status(400).json({ error: 'VALIDATION_ERROR: newDeptId is required' });
  }
  const targetDept = await prisma.department.findUnique({ where: { id: targetDeptId } });
  if (!targetDept) {
    return res.status(404).json({ error: 'Target department not found' });
  }

  // Clear stale cross-department assignee when moving ticket to a different department
  const deptUpdateData: Record<string, any> = {
    assignedDeptId: targetDeptId,
    departmentId: targetDeptId,
  };
  const currentAssigneeId = oldTicket.assignedToUserId || oldTicket.assignedAgentId;
  let clearedAssignee: string | null = null;
  if (currentAssigneeId && targetDeptId !== oldDept) {
    const assignee = await prisma.user.findUnique({ where: { id: currentAssigneeId } });
    const assigneeDept = (assignee as any)?.departmentId || assignee?.defaultDeptId;
    if (!assignee || assigneeDept !== targetDeptId) {
      deptUpdateData.assignedToUserId = null;
      deptUpdateData.assignedAgentId = null;
      if (oldTicket.status === 'ASSIGNED' || oldTicket.status === 'IN_PROGRESS') {
        deptUpdateData.status = 'OPEN';
      }
      clearedAssignee = currentAssigneeId;
    }
  }

  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data: deptUpdateData,
  });
  await prisma.auditLog.create({
    data: {
      ticketId,
      action: 'DEPARTMENT_REASSIGNED',
      oldValue: JSON.stringify({ assignedDeptId: oldTicket?.assignedDeptId, assignedToUserId: currentAssigneeId }),
      newValue: JSON.stringify({ assignedDeptId: targetDeptId, clearedStaleAssignee: clearedAssignee }),
      performedBy: user.id,
    },
  });
  auditSuccess(user, Resource.TICKET, Action.ASSIGN, req, ticketId);
  emitScopedTicketEvent(req.app.get('io'), updated, 'ticket:updated', updated);
  res.json(updated);
};

export const updateTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const { title, description, priority, otAssetTag, assignedToUserId, assignedDeptId, status, supportGroupId, dueDate } = req.body;
  const userId = req.user.id;
  const role = req.user.role as Role;

  if (status !== undefined && !VALID_TICKET_STATUSES.has(status)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Invalid ticket status' });
  }
  if (priority !== undefined && !VALID_TICKET_PRIORITIES.has(priority)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Invalid ticket priority' });
  }

  const oldTicket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!oldTicket) return res.status(404).json({ error: 'Ticket not found' });

  const requiredAction = (status === 'ESCALATED' || priority === 'CRITICAL') ? 'escalate' : 'update';
  const guard = guardTicketAccess(req.user, oldTicket, requiredAction);
  if (!guard.allowed) {
    auditDenial(req.user.id, req.user.role, 'TICKET', requiredAction, req.ip || '127.0.0.1', guard.reason || 'Denied by RBAC ticket guard', ticketId);
    return res.status(403).json({ error: guard.reason || 'Forbidden: Insufficient permissions to update ticket' });
  }

  // Enforce Action.ASSIGN before allowing assignedToUserId or assignedDeptId mutation
  if (assignedToUserId !== undefined || assignedDeptId !== undefined) {
    const canAssign = (PERMISSIONS[role]?.[Resource.TICKET] || []).includes(Action.ASSIGN);
    if (!canAssign) {
      auditDenial(req.user, 'TICKET', 'assign', req, ticketId, 'Unauthorized assignment change via updateTicket');
      return res.status(403).json({ error: `Forbidden: Role ${role} is not permitted to reassign tickets or departments` });
    }
    const isAdmin = role === Role.ADMIN || role === Role.SUPER_ADMIN;
    const userDept = req.user.departmentId || req.user.defaultDeptId;
    if (!isAdmin && assignedDeptId !== undefined && assignedDeptId !== userDept) {
      auditDenial(req.user, 'TICKET', 'assign', req, ticketId, 'Non-admin cannot transfer ticket to foreign department');
      return res.status(403).json({ error: 'CROSS_DEPT_FORBIDDEN: Cannot move ticket to another department' });
    }
  }

  const updateData: any = {};
  if (title !== undefined) updateData.title = String(title).trim();
  if (description !== undefined) {
    updateData.description = DOMPurify.sanitize(description, {
      ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'pre', 'code', 'img'],
      ALLOWED_ATTR: ['href', 'src', 'alt'],
    });
  }
  if (priority !== undefined) {
    updateData.priority = priority;
    if (priority !== oldTicket.priority) {
      updateData.slaDeadline = computeSlaDeadline(priority);
    }
  }
  if (otAssetTag !== undefined) updateData.otAssetTag = otAssetTag;
  if (assignedToUserId !== undefined) {
    updateData.assignedToUserId = assignedToUserId || null;
    updateData.assignedAgentId = assignedToUserId || null;
  }
  if (assignedDeptId !== undefined) {
    const d = assignedDeptId === 'general' ? null : (assignedDeptId || null);
    updateData.assignedDeptId = d;
    updateData.departmentId = d;
    // Clear stale assignee if moving departments without specifying a compatible agent
    if (d && d !== oldTicket.assignedDeptId && assignedToUserId === undefined && oldTicket.assignedToUserId) {
      const currAgent = await prisma.user.findUnique({ where: { id: oldTicket.assignedToUserId } });
      const currAgentDept = (currAgent as any)?.departmentId || currAgent?.defaultDeptId;
      if (!currAgent || currAgentDept !== d) {
        updateData.assignedToUserId = null;
        updateData.assignedAgentId = null;
      }
    }
  }
  if (supportGroupId !== undefined) updateData.supportGroupId = supportGroupId || null;
  if (status !== undefined) {
    updateData.status = status;
    if (isTicketResolvedStatus(status)) {
      if (!oldTicket.completedAt) updateData.completedAt = new Date();
    } else {
      updateData.completedAt = null;
    }
  }
  if (dueDate !== undefined) updateData.dueDate = dueDate;

  const ticket = await (prisma.ticket as any).update({
    where: { id: ticketId },
    data: updateData,
  });

  if (status && status !== oldTicket.status) {
    await prisma.auditLog.create({
      data: { ticketId, action: 'STATUS_CHANGE', oldValue: JSON.stringify({ status: oldTicket.status }), newValue: JSON.stringify({ status }), performedBy: userId },
    });
  }
  if (priority && priority !== oldTicket.priority) {
    await prisma.auditLog.create({
      data: { ticketId, action: 'PRIORITY_CHANGE', oldValue: JSON.stringify({ priority: oldTicket.priority }), newValue: JSON.stringify({ priority }), performedBy: userId },
    });
  }
  if (assignedDeptId !== undefined && assignedDeptId !== oldTicket.assignedDeptId) {
    await prisma.auditLog.create({
      data: { ticketId, action: 'DEPARTMENT_REASSIGNED', oldValue: JSON.stringify({ assignedDeptId: oldTicket.assignedDeptId }), newValue: JSON.stringify({ assignedDeptId }), performedBy: userId },
    });
  }
  if (assignedToUserId !== undefined && assignedToUserId !== oldTicket.assignedToUserId) {
    await prisma.auditLog.create({
      data: { ticketId, action: 'ASSIGNEE_CHANGED', oldValue: JSON.stringify({ assignedToUserId: oldTicket.assignedToUserId }), newValue: JSON.stringify({ assignedToUserId }), performedBy: userId },
    });
  }
  if (supportGroupId !== undefined && supportGroupId !== (oldTicket as any).supportGroupId) {
    await prisma.auditLog.create({
      data: { ticketId, action: 'SUPPORT_GROUP_CHANGED', oldValue: JSON.stringify({ supportGroupId: (oldTicket as any).supportGroupId }), newValue: JSON.stringify({ supportGroupId }), performedBy: userId },
    });
  }

  emitScopedTicketEvent(req.app.get('io'), ticket, 'ticket:updated', ticket);
  res.json(ticket);
};

export const addWorkLog = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const { hours, note } = req.body;
  const userId = req.user.id;
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const guard = guardTicketAccess(req.user, ticket, Action.UPDATE);
  if (!guard.allowed) {
    auditDenial(req.user, 'TICKET', 'update', req, ticketId, guard.reason || 'Forbidden worklog attempt');
    return res.status(403).json({ error: guard.reason || 'Forbidden: Cannot add work log to this ticket' });
  }

  const parsedHours = Number(hours);
  if (!Number.isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Work log hours must be between 0.1 and 24' });
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  const cleanNote = DOMPurify.sanitize(String(note || 'Work performed on ticket'), { ALLOWED_TAGS: [], ALLOWED_ATTR: [] }).trim();

  const workLog = {
    id: `wl-${Date.now()}`,
    ticketId,
    loggedBy: userId,
    loggedByName: user?.fullName || user?.email || 'Technician',
    hours: parsedHours,
    note: cleanNote || 'Work performed on ticket',
    loggedAt: new Date().toISOString(),
  };

  const currentLogs = [...((ticket as any).workLogs || [])];
  currentLogs.unshift(workLog);

  await (prisma.ticket as any).update({
    where: { id: ticketId },
    data: { workLogs: currentLogs },
  });

  await prisma.auditLog.create({
    data: {
      ticketId,
      action: 'WORK_LOGGED',
      oldValue: null,
      newValue: JSON.stringify({ hours: workLog.hours, note: workLog.note }),
      performedBy: userId,
    },
  });

  res.status(201).json(workLog);
};

export const deleteTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  if (req.user.role !== 'ADMIN' && req.user.role !== 'SUPER_ADMIN') {
    auditDenial(req.user.id, req.user.role, 'TICKET', 'delete', req.ip || '127.0.0.1', 'Only administrators can delete tickets', ticketId);
    return res.status(403).json({ error: 'Forbidden: Only administrators can delete tickets' });
  }

  try {
    // Preserve append-only audit trail: do NOT delete historical auditLog entries
    await prisma.ticketMessage.deleteMany({ where: { ticketId } });
    await prisma.attachment.deleteMany({ where: { ticketId } });
    await prisma.ticket.delete({ where: { id: ticketId } });

    await prisma.auditLog.create({
      data: {
        ticketId,
        action: 'TICKET_DELETED',
        oldValue: JSON.stringify({ ticketKey: ticket.ticketKey, title: ticket.title, status: ticket.status }),
        newValue: JSON.stringify({ deletedBy: req.user.email || req.user.id }),
        performedBy: req.user.id,
      },
    });
    auditSuccess(req.user, Resource.TICKET, Action.DELETE, req, ticketId);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to delete ticket: ' + error.message });
  }
};

export const claimTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const user = req.user;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  // Acquire synchronous lock before any await to prevent concurrent claim race conditions
  if (claimInFlight.has(ticketId)) {
    auditDenial(user, 'TICKET', 'update', req, ticketId, 'Concurrent claim race blocked by lock');
    return res.status(409).json({
      error: 'TICKET_LOCKED',
      message: 'Another agent is concurrently claiming this ticket.',
    });
  }
  claimInFlight.add(ticketId);

  try {
    const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const role = user.role as Role;
    if ([Role.CLIENT_USER, Role.CLIENT_ADMIN, Role.TELEPHONY_OPERATOR, Role.FINANCE, Role.AUDITOR, Role.API_SERVICE].includes(role)) {
      auditDenial(user, 'TICKET', 'update', req, ticketId, 'Role not authorized to claim technical tickets');
      return res.status(403).json({ error: 'FORBIDDEN_ROLE: You do not have permission to claim technical tickets' });
    }

    const isAdmin = role === Role.ADMIN || role === Role.SUPER_ADMIN;
    const ticketDept = ticket.assignedDeptId || ticket.departmentId;
    const userDept = user.departmentId || user.defaultDeptId;

    // Fail closed when non-admin lacks a department or ticket belongs to a foreign department
    if (!isAdmin && (!userDept || (ticketDept && ticketDept !== userDept))) {
      auditDenial(user, 'TICKET', 'update', req, ticketId, 'Agent cannot claim ticket outside assigned department');
      return res.status(403).json({ error: 'CROSS_DEPT_FORBIDDEN: You can only claim tickets within your own department' });
    }

    const currentAssignee = ticket.assignedToUserId || ticket.assignedAgentId;
    if (currentAssignee && currentAssignee !== user.id && !isAdmin && role !== Role.DEPT_MANAGER) {
      const allUsers = await prisma.user.findMany();
      const assignedUser = allUsers.find((u: any) => u.id === currentAssignee);
      const assigneeName = assignedUser?.fullName || assignedUser?.email || 'another agent';

      auditDenial(user, 'TICKET', 'update', req, ticketId, `Ticket already claimed by ${assigneeName}`);
      return res.status(409).json({
        error: 'TICKET_LOCKED',
        message: `This ticket is already locked by ${assigneeName}. Only the assigned agent or a department manager may release it.`,
        lockedBy: currentAssignee,
        lockedByName: assigneeName,
      });
    }

    const now = new Date().toISOString();
    const updatedTicket = await prisma.ticket.update({
      where: { id: ticketId },
      data: {
        assignedToUserId: user.id,
        assignedAgentId: user.id,
        assignedById: user.id,
        assignedAt: now,
        claimedAt: now,
        status: 'IN_PROGRESS',
      },
    });

    await prisma.assignment.create({
      data: {
        ticketId,
        assignedToUserId: user.id,
        assignedByUserId: user.id,
        previousAssignedToUserId: currentAssignee,
        departmentId: ticketDept,
        reason: req.body?.reason || 'Claimed by support engineer',
      },
    });

    await prisma.auditLog.create({
      data: {
        ticketId,
        action: 'TICKET_CLAIMED',
        oldValue: JSON.stringify({ assignedTo: currentAssignee }),
        newValue: JSON.stringify({ assignedTo: user.id, claimedBy: user.fullName || user.email, status: 'IN_PROGRESS' }),
        performedBy: user.id,
      },
    });

    const io = req.app.get('io');
    if (io) {
      if (ticketDept) io.to(`dept:${ticketDept}:tickets`).emit('ticket:claimed', { ticketId, agentId: user.id, agentName: user.fullName });
      emitScopedTicketEvent(io, updatedTicket, 'ticket:updated', updatedTicket);
    }

    return res.json({
      ok: true,
      success: true,
      message: 'Ticket claimed successfully',
      ticket: updatedTicket,
    });
  } finally {
    claimInFlight.delete(ticketId);
  }
};

export const releaseTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const user = req.user;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const currentAssignee = ticket.assignedToUserId || ticket.assignedAgentId;
  const role = user.role as Role;
  const isAdmin = role === Role.ADMIN || role === Role.SUPER_ADMIN;
  const isDeptManager = role === Role.DEPT_MANAGER && (user.departmentId === (ticket.assignedDeptId || ticket.departmentId));
  const isCurrentAssignee = currentAssignee === user.id;

  if (!isCurrentAssignee && !isAdmin && !isDeptManager) {
    auditDenial(user, 'TICKET', 'update', req, ticketId, 'Cannot release ticket assigned to someone else');
    return res.status(403).json({
      error: 'FORBIDDEN_RELEASE',
      message: 'You cannot release a ticket assigned to another agent. Only the active assignee or a manager may release it.',
    });
  }

  const { reason } = req.body;
  const now = new Date().toISOString();
  const ticketDept = ticket.assignedDeptId || ticket.departmentId;

  const updatedTicket = await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      assignedToUserId: null,
      assignedAgentId: null,
      status: 'OPEN',
      releasedAt: now,
      releaseReason: reason || 'Released back to department queue for reassignment',
    },
  });

  await prisma.assignment.create({
    data: {
      ticketId,
      assignedToUserId: 'unassigned',
      assignedByUserId: user.id,
      previousAssignedToUserId: currentAssignee,
      departmentId: ticketDept,
      reason: reason || 'Released by agent',
    },
  });

  await prisma.auditLog.create({
    data: {
      ticketId,
      action: 'TICKET_RELEASED',
      oldValue: JSON.stringify({ assignedTo: currentAssignee }),
      newValue: JSON.stringify({ assignedTo: null, status: 'OPEN', releasedBy: user.fullName || user.email, reason }),
      performedBy: user.id,
    },
  });

  const io = req.app.get('io');
  if (io) {
    if (ticketDept) io.to(`dept:${ticketDept}:tickets`).emit('ticket:released', { ticketId, releasedBy: user.id, reason });
    emitScopedTicketEvent(io, updatedTicket, 'ticket:updated', updatedTicket);
  }

  return res.json({
    ok: true,
    success: true,
    message: 'Ticket released and returned to queue',
    ticket: updatedTicket,
  });
};
