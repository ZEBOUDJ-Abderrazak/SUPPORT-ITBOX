import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../utils/prisma';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';

const router = Router();
const prismaClient = prisma as any;

router.use(authenticate);

const STAFF_DIRECTORY_READ_ROLES = new Set<string>([
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.AUDITOR,
  Role.FINANCE,
  Role.TELEPHONY_OPERATOR,
  Role.API_SERVICE,
]);

// Get users (scoped by role & enriched with active ticket count)
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    const role = user.role as string;

    // Allow staff with USER:READ or internal operational directory lookup (L2/L3/Manager) while blocking client cross-org leaks
    const isAdminOrGlobal = role === Role.SUPER_ADMIN || role === Role.ADMIN || role === Role.AUDITOR || role === Role.TELEPHONY_OPERATOR || role === Role.API_SERVICE;
    const isDeptScoped = role === Role.DEPT_MANAGER || role === Role.AGENT_L3 || role === Role.AGENT_L2;
    const isClientAdmin = role === Role.CLIENT_ADMIN;

    if (!isAdminOrGlobal && !isDeptScoped && !isClientAdmin && role !== Role.AGENT_L1 && role !== Role.FINANCE) {
      auditDenial(user, Resource.USER, Action.READ, req, null, `Role ${role} denied access to user directory`);
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions to read user directory' });
    }

    const [allUsers, allTickets] = await Promise.all([
      prismaClient.user.findMany({ include: { defaultDept: true } }),
      prismaClient.ticket.findMany({ where: {} }),
    ]);

    let scoped = allUsers;
    if (role === Role.DEPT_MANAGER || role === Role.AGENT_L2 || role === Role.AGENT_L3) {
      const deptId = user.departmentId || user.defaultDeptId;
      if (deptId) {
        scoped = allUsers.filter((u: any) => u.departmentId === deptId || u.defaultDeptId === deptId || u.id === user.id);
      }
    } else if (role === Role.AGENT_L1) {
      scoped = allUsers.filter((u: any) => u.id === user.id);
    } else if (role === Role.CLIENT_ADMIN) {
      scoped = allUsers.filter((u: any) => user.organizationId ? u.organizationId === user.organizationId : u.id === user.id);
    } else if (!STAFF_DIRECTORY_READ_ROLES.has(role)) {
      scoped = allUsers.filter((u: any) => u.id === user.id);
    }

    const cleanUsers = scoped.map((u: any) => {
      const { passwordHash, ...rest } = u;
      const openCount = allTickets.filter(
        (t: any) =>
          (t.assignedToUserId === u.id || t.assignedAgentId === u.id) &&
          !['COMPLETED', 'RESOLVED', 'CLOSED'].includes(t.status)
      ).length;
      return {
        ...rest,
        assignedTicketsCount: openCount,
        assignedOpenCount: openCount,
        workloadLimit: u.workloadLimit ?? 10,
      };
    });

    res.json(cleanUsers);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch users: ' + err.message });
  }
});

// Create / Invite User (ADMIN / SUPER_ADMIN only via RBAC matrix)
router.post('/', authorize(Resource.USER, Action.CREATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = req.user;
    const {
      email,
      password,
      fullName,
      role,
      phone,
      organizationId,
      departmentId,
      defaultDeptId,
      supportGroups,
      skills,
      jobTitle,
      agentLevel,
      workloadLimit,
    } = req.body;

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email is required' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await prismaClient.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({ error: 'USER_EXISTS: An account with this email already exists' });
    }

    const requestedRole = role || Role.AGENT_L1;
    // Prevent non-SUPER_ADMIN from creating a SUPER_ADMIN
    if (requestedRole === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
      auditDenial(actor, Resource.USER, Action.CREATE, req, null, 'Only SUPER_ADMIN can create a SUPER_ADMIN');
      return res.status(403).json({ error: 'FORBIDDEN: Only Super Admin can provision SUPER_ADMIN accounts' });
    }

    if (password !== undefined && (typeof password !== 'string' || password.length < 6)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Password must be at least 6 characters' });
    }
    const rawPassword = password || crypto.randomBytes(18).toString('base64url');
    const hash = bcrypt.hashSync(rawPassword, 10);
    const dept = departmentId || defaultDeptId || null;
    const derivedLevel =
      agentLevel ||
      (requestedRole === Role.AGENT_L3 ? 3 : requestedRole === Role.AGENT_L2 ? 2 : requestedRole === Role.AGENT_L1 ? 1 : undefined);

    const newUser = await prismaClient.user.create({
      data: {
        email: normalizedEmail,
        passwordHash: hash,
        fullName: fullName || normalizedEmail.split('@')[0],
        role: requestedRole,
        phone: phone || '',
        organizationId: organizationId || null,
        departmentId: dept,
        defaultDeptId: dept,
        jobTitle: jobTitle || 'Support Specialist',
        supportGroups: Array.isArray(supportGroups) ? supportGroups : ['Helpdesk L1'],
        skills: Array.isArray(skills) ? skills : ['Support Operations'],
        availability: 'ONLINE',
        agentLevel: derivedLevel,
        workloadLimit: workloadLimit ? Number(workloadLimit) : 10,
        isActive: true,
        isBlocked: false,
      },
    });

    await prismaClient.auditLog.create({
      data: {
        ticketId: 0,
        action: 'USER_CREATED',
        oldValue: null,
        newValue: JSON.stringify({ email: normalizedEmail, role: requestedRole, dept, createdBy: actor.email }),
        performedBy: actor.id,
      },
    });

    const { passwordHash, ...rest } = newUser;
    res.status(201).json(rest);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create user: ' + err.message });
  }
});

// Update User (strict allowlist preventing privilege escalation & mass assignment)
router.put('/:id', authorize(Resource.USER, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = req.user;
    const { id } = req.params;
    const target = await prismaClient.user.findUnique({ where: { id } });
    if (!target) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isAdmin = actor.role === Role.ADMIN || actor.role === Role.SUPER_ADMIN;
    const isDeptMgr = actor.role === Role.DEPT_MANAGER;
    const isClientAdmin = actor.role === Role.CLIENT_ADMIN;

    // Scope enforcement for DEPT_MANAGER and CLIENT_ADMIN
    if (isDeptMgr) {
      const actorDept = actor.departmentId || actor.defaultDeptId;
      const targetDept = target.departmentId || target.defaultDeptId;
      if (actorDept && targetDept !== actorDept) {
        auditDenial(actor, Resource.USER, Action.UPDATE, req, id, 'Dept Manager cannot modify users outside own department');
        return res.status(403).json({ error: 'OUT_OF_SCOPE: Can only update users in your department' });
      }
    } else if (isClientAdmin) {
      if (!actor.organizationId || target.organizationId !== actor.organizationId) {
        auditDenial(actor, Resource.USER, Action.UPDATE, req, id, 'Client Admin cannot modify users outside own organization');
        return res.status(403).json({ error: 'OUT_OF_SCOPE: Can only update users in your organization' });
      }
    } else if (!isAdmin) {
      auditDenial(actor, Resource.USER, Action.UPDATE, req, id, 'Unauthorized user update attempt');
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Strict allowlist against mass assignment
    const safeUpdate: Record<string, any> = {};
    const {
      fullName,
      phone,
      jobTitle,
      availability,
      skills,
      supportGroups,
      workloadLimit,
      isBlocked,
      isActive,
      role,
      defaultDeptId,
      departmentId,
      organizationId,
    } = req.body || {};

    if (fullName !== undefined) safeUpdate.fullName = String(fullName).trim();
    if (phone !== undefined) safeUpdate.phone = String(phone).trim();
    if (jobTitle !== undefined) safeUpdate.jobTitle = String(jobTitle).trim();
    if (availability !== undefined && ['ONLINE', 'BUSY', 'AWAY', 'OFFLINE'].includes(availability)) {
      safeUpdate.availability = availability;
    }
    if (Array.isArray(skills)) safeUpdate.skills = skills;
    if (Array.isArray(supportGroups)) safeUpdate.supportGroups = supportGroups;
    if (workloadLimit !== undefined && (isAdmin || isDeptMgr)) {
      const limit = Math.max(1, Math.min(50, Number(workloadLimit)));
      if (!Number.isNaN(limit)) safeUpdate.workloadLimit = limit;
    }
    if (isBlocked !== undefined) {
      safeUpdate.isBlocked = Boolean(isBlocked);
      safeUpdate.isActive = !Boolean(isBlocked);
    }
    if (isActive !== undefined) {
      safeUpdate.isActive = Boolean(isActive);
      safeUpdate.isBlocked = !Boolean(isActive);
    }

    // Privileged fields restricted strictly to ADMIN / SUPER_ADMIN
    if (role !== undefined || defaultDeptId !== undefined || departmentId !== undefined || organizationId !== undefined) {
      if (!isAdmin) {
        auditDenial(actor, Resource.USER, Action.UPDATE, req, id, 'Attempted privilege/scope escalation on user update');
        return res.status(403).json({ error: 'FORBIDDEN: Only administrators may change roles, departments, or organizations' });
      }
      if (role !== undefined) {
        if (role === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
          return res.status(403).json({ error: 'FORBIDDEN: Only Super Admin can assign SUPER_ADMIN role' });
        }
        safeUpdate.role = role;
      }
      if (defaultDeptId !== undefined || departmentId !== undefined) {
        const d = departmentId ?? defaultDeptId ?? null;
        safeUpdate.defaultDeptId = d;
        safeUpdate.departmentId = d;
      }
      if (organizationId !== undefined) {
        safeUpdate.organizationId = organizationId || null;
      }
    }

    const updated = await prismaClient.user.update({
      where: { id },
      data: safeUpdate,
    });

    await prismaClient.auditLog.create({
      data: {
        ticketId: 0,
        action: 'USER_UPDATED',
        oldValue: JSON.stringify({ role: target.role, isBlocked: target.isBlocked, workloadLimit: target.workloadLimit }),
        newValue: JSON.stringify(safeUpdate),
        performedBy: actor.id,
      },
    });

    auditSuccess(actor, Resource.USER, Action.UPDATE, req, id);
    const { passwordHash, ...rest } = updated;
    res.json(rest);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update user: ' + err.message });
  }
});

// Update Agent Level (L1, L2, L3)
router.patch('/:id/agent-level', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (user.role !== Role.ADMIN && user.role !== Role.SUPER_ADMIN) {
      auditDenial(user, Resource.USER, Action.UPDATE, req, req.params.id, 'Only administrators can modify agent levels');
      return res.status(403).json({ error: 'ADMIN_ONLY: Only administrators can modify agent levels' });
    }

    const { id } = req.params;
    const { level, workloadLimit } = req.body;
    const numLevel = Number(level);
    if (![1, 2, 3].includes(numLevel)) {
      return res.status(400).json({ error: 'INVALID_LEVEL: Level must be 1, 2, or 3' });
    }

    const roleMap: Record<number, string> = {
      1: Role.AGENT_L1,
      2: Role.AGENT_L2,
      3: Role.AGENT_L3,
    };

    const targetUser = await prismaClient.user.findUnique({ where: { id } });
    if (!targetUser) return res.status(404).json({ error: 'User not found' });

    const newRole = roleMap[numLevel];
    const updatePayload: any = {
      agentLevel: numLevel,
      role: newRole,
    };
    if (workloadLimit !== undefined) {
      updatePayload.workloadLimit = Math.max(1, Math.min(50, Number(workloadLimit)));
    }

    const updated = await prismaClient.user.update({
      where: { id },
      data: updatePayload,
    });

    await prismaClient.auditLog.create({
      data: {
        ticketId: 0,
        action: 'AGENT_LEVEL_UPDATED',
        oldValue: JSON.stringify({ role: targetUser.role, level: targetUser.agentLevel }),
        newValue: JSON.stringify({ role: newRole, level: numLevel, promotedBy: user.email }),
        performedBy: user.id,
      },
    });

    auditSuccess(user, Resource.USER, Action.UPDATE, req, id);
    const { passwordHash, ...rest } = updated;
    res.json({
      ok: true,
      success: true,
      message: `Agent level updated to Level ${numLevel} (${newRole})`,
      user: rest,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update agent level: ' + err.message });
  }
});

// Update Client Fidelity Status ("Agent Client Fidélité")
router.patch('/:id/client-fidelity', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (user.role !== Role.ADMIN && user.role !== Role.SUPER_ADMIN) {
      auditDenial(user, Resource.USER, Action.UPDATE, req, req.params.id, 'Only administrators can manage client fidelity');
      return res.status(403).json({ error: 'ADMIN_ONLY: Only administrators can manage client fidelity agents' });
    }

    const { id } = req.params;
    const { isClientFidelity, organizationId, csatScore } = req.body;

    const targetUser = await prismaClient.user.findUnique({ where: { id } });
    if (!targetUser) return res.status(404).json({ error: 'User not found' });

    const updated = await prismaClient.user.update({
      where: { id },
      data: {
        isClientFidelity: Boolean(isClientFidelity),
        fidelityOrgId: organizationId || null,
        fidelityRating: csatScore ? Number(csatScore) : 98,
      },
    });

    if (isClientFidelity && organizationId) {
      await prismaClient.clientAgentLink.deleteMany({
        where: { organizationId, agentId: id },
      });
      await prismaClient.clientAgentLink.create({
        data: {
          organizationId,
          agentId: id,
          assignedById: user.id,
          notes: `Dedicated Client Fidelity Agent (CSAT ${csatScore || 98}%)`,
          isPrimary: true,
        },
      });
    }

    await prismaClient.auditLog.create({
      data: {
        ticketId: 0,
        action: 'CLIENT_FIDELITY_UPDATED',
        oldValue: JSON.stringify({ isClientFidelity: targetUser.isClientFidelity }),
        newValue: JSON.stringify({ isClientFidelity, organizationId, csatScore: csatScore || 98, grantedBy: user.email }),
        performedBy: user.id,
      },
    });

    auditSuccess(user, Resource.USER, Action.UPDATE, req, id);
    const { passwordHash, ...rest } = updated;
    res.json({
      ok: true,
      success: true,
      message: isClientFidelity
        ? 'Agent promoted to Client Fidelity Lead status'
        : 'Client Fidelity Lead status revoked',
      user: rest,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update client fidelity: ' + err.message });
  }
});

export default router;
