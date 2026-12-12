import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { adminOnly } from '../middleware/auth';
import { authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import {
  Resource,
  Action,
  ALL_ROLES,
  ALL_RESOURCES,
  ALL_ACTIONS,
  getPermissionsSnapshot,
  getRolePermissions,
  updateRolePermissions,
  resetRolePermissions,
} from '../../shared/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const router = Router();
const prismaClient = prisma as any;

function csvEscape(val: any): string {
  let str = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

router.get('/departments', async (req, res) => {
  const depts = await prisma.department.findMany();
  res.json(depts);
});

router.post('/departments', adminOnly, async (req, res) => {
  const { name, type, slaHours } = req.body;
  try {
    const dept = await prisma.department.create({
      data: {
        name,
        type: type || 'IT',
        slaHours: parseInt(slaHours) || 24,
      },
    });
    res.json(dept);
  } catch (error: any) {
    res.status(400).json({ error: 'Department name already exists or is invalid.' });
  }
});

router.get('/stats', adminOnly, async (req, res) => {
  const [total, open, inProgress, completed, closed, critical, high] = await Promise.all([
    prisma.ticket.count(),
    prisma.ticket.count({ where: { status: 'OPEN' } }),
    prisma.ticket.count({ where: { status: 'IN_PROGRESS' } }),
    prisma.ticket.count({ where: { status: 'COMPLETED' } }),
    prisma.ticket.count({ where: { status: 'CLOSED' } }),
    prisma.ticket.count({ where: { priority: 'CRITICAL' } }),
    prisma.ticket.count({ where: { priority: 'HIGH' } }),
  ]);

  const byDept = await prisma.ticket.groupBy({
    by: ['assignedDeptId'],
    _count: true,
  });

  const depts = await prisma.department.findMany();
  const byDeptNamed = byDept.map(d => ({
    dept: depts.find(dep => dep.id === d.assignedDeptId)?.name || 'Unassigned',
    count: d._count,
  }));

  const recentTickets = await prisma.ticket.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
    include: { assignedDept: true, createdBy: { select: { email: true, fullName: true } } },
  });

  res.json({ total, open, inProgress, completed, closed, critical, high, byDept: byDeptNamed, recentTickets });
});

router.get('/users', authorize(Resource.USER, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  const actor = req.user;
  if (![Role.SUPER_ADMIN, Role.ADMIN, Role.AUDITOR].includes(actor.role as Role)) {
    auditDenial(actor, Resource.USER, Action.READ, req, null, 'Admin user directory requires ADMIN/SUPER_ADMIN/AUDITOR');
    return res.status(403).json({ error: 'FORBIDDEN' });
  }
  const users = await prisma.user.findMany({ include: { defaultDept: true } });
  res.json(users.map(({ passwordHash, ...u }: any) => u));
});

router.post('/users', adminOnly, authorize(Resource.USER, Action.CREATE), async (req: AuthenticatedRequest, res: Response) => {
  const actor = req.user;
  const { email, password, role, defaultDeptId, organizationId, fullName, isBlocked, jobTitle, agentLevel } = req.body || {};

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Valid email is required' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await prismaClient.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    return res.status(409).json({ error: 'USER_EXISTS: An account with this email already exists' });
  }

  const requestedRole = (role || Role.AGENT_L1) as Role;
  if (!ALL_ROLES.includes(requestedRole)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Invalid role specified' });
  }
  if (requestedRole === Role.SUPER_ADMIN && actor?.role !== Role.SUPER_ADMIN) {
    auditDenial(actor, Resource.USER, Action.CREATE, req, null, 'Only SUPER_ADMIN can provision SUPER_ADMIN');
    return res.status(403).json({ error: 'FORBIDDEN: Only Super Admin can create a Super Admin user' });
  }
  if (password !== undefined && (typeof password !== 'string' || password.length < 6)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Password must be at least 6 characters' });
  }

  const rawPassword = password || crypto.randomBytes(18).toString('base64url');
  const hashed = await bcrypt.hash(rawPassword, 10);
  const derivedLevel =
    agentLevel ||
    (requestedRole === Role.AGENT_L3 ? 3 : requestedRole === Role.AGENT_L2 ? 2 : requestedRole === Role.AGENT_L1 ? 1 : undefined);

  const user = await prismaClient.user.create({
    data: {
      email: normalizedEmail,
      passwordHash: hashed,
      role: requestedRole,
      defaultDeptId: defaultDeptId || null,
      departmentId: defaultDeptId || null,
      organizationId: organizationId || null,
      fullName: fullName ? String(fullName).trim() : normalizedEmail.split('@')[0],
      jobTitle: jobTitle ? String(jobTitle).trim() : '',
      agentLevel: derivedLevel,
      isBlocked: isBlocked !== undefined ? Boolean(isBlocked) : false,
      isActive: isBlocked !== undefined ? !Boolean(isBlocked) : true,
    },
  });

  await prisma.auditLog.create({
    data: {
      ticketId: 0,
      action: 'USER_CREATED',
      oldValue: null,
      newValue: JSON.stringify({ email: normalizedEmail, role: requestedRole, createdBy: actor.email }),
      performedBy: actor.id,
    },
  });
  auditSuccess(actor, Resource.USER, Action.CREATE, req, user.id);

  const { passwordHash, ...safe } = user;
  res.json(safe);
});

router.put('/users/:id', adminOnly, authorize(Resource.USER, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  const actor = req.user;
  const { id } = req.params;
  const target = await prismaClient.user.findUnique({ where: { id } });
  if (!target) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (target.role === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
    auditDenial(actor, Resource.USER, Action.UPDATE, req, id, 'Only SUPER_ADMIN can modify SUPER_ADMIN account');
    return res.status(403).json({ error: 'FORBIDDEN: Only Super Admin can modify a Super Admin user' });
  }

  const { email, password, role, defaultDeptId, organizationId, fullName, isBlocked, jobTitle } = req.body || {};

  if (role !== undefined && !ALL_ROLES.includes(role as Role)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Invalid role specified' });
  }
  if (role === Role.SUPER_ADMIN && actor?.role !== Role.SUPER_ADMIN) {
    auditDenial(actor, Resource.USER, Action.UPDATE, req, id, 'Only SUPER_ADMIN can assign SUPER_ADMIN role');
    return res.status(403).json({ error: 'FORBIDDEN: Only Super Admin can assign SUPER_ADMIN role' });
  }
  if (password && (typeof password !== 'string' || password.length < 6)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Password must be at least 6 characters' });
  }

  const nextRole = actor?.id === id ? actor?.role : (role ?? target.role);
  const data: any = {
    role: nextRole,
    defaultDeptId: defaultDeptId !== undefined ? (defaultDeptId || null) : target.defaultDeptId,
    departmentId: defaultDeptId !== undefined ? (defaultDeptId || null) : target.departmentId,
    fullName: fullName !== undefined ? (fullName ? String(fullName).trim() : null) : target.fullName,
  };
  if (email !== undefined) {
    if (typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Valid email is required' });
    }
    data.email = email.trim().toLowerCase();
  }
  if (organizationId !== undefined) data.organizationId = organizationId || null;
  if (jobTitle !== undefined) data.jobTitle = String(jobTitle).trim();
  if (nextRole === Role.AGENT_L3) data.agentLevel = 3;
  else if (nextRole === Role.AGENT_L2) data.agentLevel = 2;
  else if (nextRole === Role.AGENT_L1) data.agentLevel = 1;

  if (isBlocked !== undefined) {
    data.isBlocked = Boolean(isBlocked);
    data.isActive = !Boolean(isBlocked);
  }
  if (password) {
    data.passwordHash = await bcrypt.hash(password, 10);
  }

  try {
    const user = await prismaClient.user.update({ where: { id }, data });
    await prisma.auditLog.create({
      data: {
        ticketId: 0,
        action: 'USER_UPDATED',
        oldValue: JSON.stringify({ email: target.email, role: target.role, isBlocked: target.isBlocked }),
        newValue: JSON.stringify({ email: user.email, role: user.role, isBlocked: user.isBlocked, updatedBy: actor.email }),
        performedBy: actor.id,
      },
    });
    auditSuccess(actor, Resource.USER, Action.UPDATE, req, id);
    const { passwordHash, ...safe } = user;
    res.json(safe);
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to update user. Email might be in use.' });
  }
});

router.delete('/users/:id', adminOnly, authorize(Resource.USER, Action.DELETE), async (req: AuthenticatedRequest, res: Response) => {
  const actor = req.user;
  const { id } = req.params;
  if (actor?.id === id) {
    return res.status(400).json({ error: 'CANNOT_DELETE_SELF: You cannot delete your own active account' });
  }
  const target = await prismaClient.user.findUnique({ where: { id } });
  if (!target) {
    return res.status(404).json({ error: 'User not found' });
  }
  if (target.role === Role.SUPER_ADMIN && actor?.role !== Role.SUPER_ADMIN) {
    auditDenial(actor, Resource.USER, Action.DELETE, req, id, 'Only SUPER_ADMIN can delete SUPER_ADMIN');
    return res.status(403).json({ error: 'FORBIDDEN: Only Super Admin can delete a Super Admin account' });
  }
  try {
    // Preserve append-only audit trail: do NOT delete auditLog rows
    await prisma.ticketMessage.deleteMany({ where: { senderId: id } });
    await prisma.ticket.updateMany({
      where: { assignedToUserId: id },
      data: { assignedToUserId: null },
    });
    await prisma.ticket.deleteMany({ where: { createdById: id } });
    await prisma.user.delete({ where: { id } });

    await prisma.auditLog.create({
      data: {
        ticketId: 0,
        action: 'USER_DELETED',
        oldValue: JSON.stringify({ id: target.id, email: target.email, role: target.role }),
        newValue: JSON.stringify({ deletedBy: actor?.email || 'admin' }),
        performedBy: actor?.id || 'system',
      },
    });
    auditSuccess(actor, Resource.USER, Action.DELETE, req, id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to delete user: ' + error.message });
  }
});

router.put('/departments/:id', adminOnly, async (req, res) => {
  const { id } = req.params;
  const { name, type, slaHours, isActive } = req.body;
  try {
    const dept = await prisma.department.update({
      where: { id },
      data: {
        name,
        type: type || 'IT',
        slaHours: parseInt(slaHours) || 24,
        isActive: isActive !== undefined ? isActive : true,
      },
    });
    res.json(dept);
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to update department. Name might be in use.' });
  }
});

router.delete('/departments/:id', adminOnly, async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.ticket.updateMany({ where: { assignedDeptId: id }, data: { assignedDeptId: null } });
    await prisma.user.updateMany({ where: { defaultDeptId: id }, data: { defaultDeptId: null } });
    await prisma.department.delete({ where: { id } });
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to delete department: ' + error.message });
  }
});

async function buildUnifiedAuditFeed(req: AuthenticatedRequest) {
  const user = req.user;
  const isDeptScoped = user.role === Role.DEPT_MANAGER || user.role === Role.AGENT_L3;
  const userDeptId = user.departmentId || user.defaultDeptId;

  const [accessLogs, auditLogs, assignments, allUsers, allTickets] = await Promise.all([
    prismaClient.accessLog.findMany({ take: 200 }),
    prismaClient.auditLog.findMany({ take: 200 }),
    prismaClient.assignment.findMany({ take: 200 }),
    prisma.user.findMany(),
    prisma.ticket.findMany(),
  ]);

  const getUser = (id?: string) => allUsers.find((usr: any) => usr.id === id);
  const getUserName = (id?: string) => {
    const u = getUser(id);
    return u?.fullName || u?.email || id || 'System';
  };
  const getTicket = (id?: number | string) => allTickets.find((tk: any) => String(tk.id) === String(id));
  const getTicketKey = (id?: number | string) => {
    const t = getTicket(id);
    return t ? `${t.ticketKey} (${t.title.slice(0, 32)})` : id && Number(id) > 0 ? `Ticket #${id}` : 'System Config';
  };

  const unified: any[] = [];

  (accessLogs || []).forEach((acl: any) => {
    let category = 'SECURITY_ACCESS';
    if (acl.resource === 'AUTH' || acl.action === 'login' || acl.action === 'logout') category = 'AUTH';
    else if (acl.resource === 'INVOICE' || acl.resource === 'PAYMENT') category = 'PAYMENT';
    else if (acl.action === 'export') category = 'EXPORT';

    unified.push({
      id: acl.id || `acl-${Math.random()}`,
      correlationId: acl.correlationId || null,
      category,
      action: `${String(acl.action || '').toUpperCase()} ${acl.resource}`,
      user: acl.userEmail || getUserName(acl.userId),
      userRole: acl.userRole || 'UNKNOWN',
      status: acl.status === 'ALLOWED' ? 'SUCCESS' : 'DENIED',
      target: acl.targetId ? getTicketKey(acl.targetId) : acl.resource,
      targetTicketId: acl.targetId || null,
      ipAddress: acl.ipAddress || '127.0.0.1',
      oldValue: null,
      newValue: null,
      details: acl.reason || `Action ${acl.action} on ${acl.resource}`,
      timestamp: acl.timestamp || new Date().toISOString(),
    });
  });

  (auditLogs || []).forEach((aud: any) => {
    let category = 'TICKET';
    if (aud.action === 'TICKET_CLAIMED') category = 'CLAIM';
    else if (aud.action === 'TICKET_RELEASED') category = 'RELEASE';
    else if (['AGENT_LEVEL_UPDATED', 'CLIENT_FIDELITY_UPDATED', 'USER_CREATED', 'USER_UPDATED'].includes(aud.action)) category = 'AGENT_LEVEL';
    else if (['ASSIGNED', 'ASSIGNEE_CHANGED', 'DEPARTMENT_REASSIGNED'].includes(aud.action)) category = 'ASSIGNMENT';
    else if (['CSAT_SUBMITTED', 'CSAT_DISPUTE_REOPENED'].includes(aud.action)) category = 'CSAT';
    else if (aud.action === 'TICKETS_EXPORTED') category = 'EXPORT';

    const ticket = aud.ticketId ? getTicket(aud.ticketId) : null;
    if (isDeptScoped && userDeptId && ticket && ticket.assignedDeptId !== userDeptId) {
      return;
    }

    unified.push({
      id: `aud-${aud.id}`,
      correlationId: aud.correlationId || null,
      category,
      action: aud.action,
      user: getUserName(aud.performedBy),
      userRole: getUser(aud.performedBy)?.role || 'STAFF',
      status: 'SUCCESS',
      target: getTicketKey(aud.ticketId),
      targetTicketId: aud.ticketId || null,
      ipAddress: '127.0.0.1',
      oldValue: aud.oldValue || null,
      newValue: aud.newValue || null,
      details: aud.newValue ? (typeof aud.newValue === 'string' ? aud.newValue : JSON.stringify(aud.newValue)) : (aud.oldValue || aud.action),
      timestamp: aud.timestamp ? new Date(aud.timestamp).toISOString() : new Date().toISOString(),
    });
  });

  (assignments || []).forEach((asg: any) => {
    if (isDeptScoped && userDeptId && asg.departmentId && asg.departmentId !== userDeptId) {
      return;
    }
    unified.push({
      id: asg.id || `asg-${Math.random()}`,
      correlationId: null,
      category: 'ASSIGNMENT',
      action: 'TICKET_ASSIGNMENT',
      user: getUserName(asg.assignedByUserId),
      userRole: getUser(asg.assignedByUserId)?.role || 'ADMIN',
      status: 'SUCCESS',
      target: getTicketKey(asg.ticketId),
      targetTicketId: asg.ticketId || null,
      ipAddress: '127.0.0.1',
      oldValue: asg.previousAssignedToUserId || null,
      newValue: asg.assignedToUserId || null,
      details: `Assigned to: ${getUserName(asg.assignedToUserId)}${asg.reason ? ` — ${asg.reason}` : ''}`,
      timestamp: asg.assignedAt || new Date().toISOString(),
    });
  });

  unified.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const { status, category, search } = req.query;
  let filtered = unified;
  if (status && status !== 'ALL') {
    filtered = filtered.filter(item => item.status === status);
  }
  if (category && category !== 'ALL') {
    filtered = filtered.filter(item => {
      if (category === 'TICKET_LIFECYCLE') return ['TICKET', 'CLAIM', 'RELEASE'].includes(item.category);
      if (category === 'AGENT_MANAGEMENT') return item.category === 'AGENT_LEVEL';
      return item.category === category;
    });
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(item =>
      item.action.toLowerCase().includes(q) ||
      item.user.toLowerCase().includes(q) ||
      item.target.toLowerCase().includes(q) ||
      item.details.toLowerCase().includes(q) ||
      (item.correlationId && item.correlationId.toLowerCase().includes(q))
    );
  }

  return filtered;
}

// Unified Global Platform Audit Stream (authorized by RBAC AUDIT_LOG:READ)
router.get('/global-audit', authorize(Resource.AUDIT_LOG, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { limit = 50 } = req.query;
    const filtered = await buildUnifiedAuditFeed(req);
    res.json(filtered.slice(0, Number(limit)));
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch global audit: ' + err.message });
  }
});

// Export Audit Trail CSV (AUDITOR, ADMIN, SUPER_ADMIN via AUDIT_LOG:EXPORT)
router.get('/global-audit/export', authorize(Resource.AUDIT_LOG, Action.EXPORT), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const filtered = await buildUnifiedAuditFeed(req);
    const header = ['Timestamp', 'CorrelationId', 'Category', 'Action', 'Status', 'Actor', 'Role', 'Target', 'IPAddress', 'Details'].join(',');
    const rows = filtered.map(item =>
      [
        csvEscape(item.timestamp),
        csvEscape(item.correlationId || ''),
        csvEscape(item.category),
        csvEscape(item.action),
        csvEscape(item.status),
        csvEscape(item.user),
        csvEscape(item.userRole),
        csvEscape(item.target),
        csvEscape(item.ipAddress || ''),
        csvEscape(item.details || ''),
      ].join(',')
    );
    auditSuccess(req.user, Resource.AUDIT_LOG, Action.EXPORT, req, null);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="itbox-global-audit.csv"');
    res.send([header, ...rows].join('\n'));
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to export global audit: ' + err.message });
  }
});

// Live Role Permissions Matrix (Read: ADMIN, SUPER_ADMIN, AUDITOR)
router.get('/permissions', authorize(Resource.SETTINGS, Action.READ), (req: AuthenticatedRequest, res: Response) => {
  return res.json({
    matrix: getPermissionsSnapshot(),
    roles: ALL_ROLES,
    resources: ALL_RESOURCES,
    actions: ALL_ACTIONS,
  });
});

// Live Update Role Permissions (Write: ADMIN or SUPER_ADMIN only)
router.put('/permissions', authorize(Resource.SETTINGS, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = req.user;
    if (actor.role !== Role.ADMIN && actor.role !== Role.SUPER_ADMIN) {
      auditDenial(actor, Resource.SETTINGS, Action.UPDATE, req, null, 'Only ADMIN or SUPER_ADMIN can edit role permissions');
      return res.status(403).json({ error: 'FORBIDDEN: Only administrators may edit role permissions' });
    }

    const { role, permissions } = req.body || {};
    if (!role || !ALL_ROLES.includes(role as Role)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Valid target role is required' });
    }
    if (role === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
      auditDenial(actor, Resource.SETTINGS, Action.UPDATE, req, role, 'Only SUPER_ADMIN may edit SUPER_ADMIN permissions');
      return res.status(403).json({ error: 'FORBIDDEN: Only Super Admin can update SUPER_ADMIN policy' });
    }
    if (!permissions || typeof permissions !== 'object') {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Permissions object is required' });
    }

    const previous = getRolePermissions(role as Role);
    const updated = updateRolePermissions(role as Role, permissions);

    await prisma.auditLog.create({
      data: {
        ticketId: 0,
        action: 'ROLE_PERMISSIONS_UPDATED',
        oldValue: JSON.stringify({ role, permissions: previous }),
        newValue: JSON.stringify({ role, permissions: updated, updatedBy: actor.email }),
        performedBy: actor.id,
      },
    });
    auditSuccess(actor, Resource.SETTINGS, Action.UPDATE, req, role);

    return res.json({
      ok: true,
      role,
      permissions: updated,
      matrix: getPermissionsSnapshot(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update role permissions: ' + err.message });
  }
});

// Reset Role Permissions to Default Policy
router.post('/permissions/reset', authorize(Resource.SETTINGS, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = req.user;
    if (actor.role !== Role.ADMIN && actor.role !== Role.SUPER_ADMIN) {
      auditDenial(actor, Resource.SETTINGS, Action.UPDATE, req, null, 'Only ADMIN or SUPER_ADMIN can reset permissions');
      return res.status(403).json({ error: 'FORBIDDEN' });
    }
    const targetRole = req.body?.role as Role | undefined;
    if (targetRole && !ALL_ROLES.includes(targetRole)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Invalid target role' });
    }

    const matrix = resetRolePermissions(targetRole);
    await prisma.auditLog.create({
      data: {
        ticketId: 0,
        action: 'ROLE_PERMISSIONS_RESET',
        oldValue: null,
        newValue: JSON.stringify({ role: targetRole || 'ALL', resetBy: actor.email }),
        performedBy: actor.id,
      },
    });
    auditSuccess(actor, Resource.SETTINGS, Action.UPDATE, req, targetRole || 'ALL');
    return res.json({ ok: true, matrix });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to reset permissions: ' + err.message });
  }
});

export default router;
