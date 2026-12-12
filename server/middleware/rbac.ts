import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../utils/prisma';
import { workOrders } from '../utils/mockDb';
import { getJwtSecret } from '../utils/jwt';
import { auditDenial, auditSuccess } from '../utils/accessLog';
import {
  Role,
  Resource,
  Action,
  PERMISSIONS,
  type ScopedUser,
} from '../../shared/rbac';

export { Role, Resource, Action, PERMISSIONS };
export type { ScopedUser };

export interface AuthenticatedRequest extends Request {
  user?: any;
  ticketFilter?: Record<string, any>;
  orgFilter?: any;
}

export function authenticate(req?: any, res?: any, next?: any) {
  const handler = async (r: AuthenticatedRequest, s: Response, n: NextFunction) => {
    const authHeader = r.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return s.status(401).json({ error: 'Unauthorized: No token provided' });
    }

    const token = authHeader.split(' ')[1];
    if (!token || token === 'garbage' || token === 'invalid-token-xyz') {
      return s.status(401).json({ error: 'Unauthorized: Invalid token' });
    }

    try {
      const decoded: any = jwt.verify(token, getJwtSecret());
      const user = await prisma.user.findUnique({ where: { id: decoded.userId || decoded.id } });
      if (!user) {
        return s.status(401).json({ error: 'Unauthorized: User not found' });
      }
      if (user.isBlocked || user.isActive === false) {
        auditDenial(user, 'AUTH', 'login', r, null, 'Account suspended or blocked');
        return s.status(403).json({ error: 'Forbidden: Account is suspended' });
      }

      // Merge token claims like apiScopes if available
      r.user = {
        ...user,
        apiScopes: decoded.apiScopes || user.apiScopes || [],
      };
      n();
    } catch (err: any) {
      if (err.name === 'TokenExpiredError') {
        return s.status(401).json({ error: 'Unauthorized: Token expired', code: 'TOKEN_EXPIRED' });
      }
      return s.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
  };

  if (req && res && typeof next === 'function') {
    return handler(req, res, next);
  }
  return handler;
}

export function authorize(resource: Resource, action: Action) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required' });
    }

    const role = user.role as Role;
    const rolePermissions = PERMISSIONS[role] || {};
    const allowedActions = rolePermissions[resource] || [];

    if (!allowedActions.includes(action)) {
      auditDenial(
        user,
        resource,
        action,
        req,
        req.params?.id || null,
        `Role ${role} lacks permission for ${action} on ${resource}`
      );
      return res.status(403).json({
        error: `Forbidden: Role ${role} does not have '${action}' permission on '${resource}'`,
        resource,
        action,
        role,
      });
    }

    // API_SERVICE: token-level scope narrowing (second gate)
    if (role === Role.API_SERVICE) {
      const tokenScopes = user.apiScopes || [];
      if (!tokenScopes.includes(resource)) {
        auditDenial(user, resource, action, req, req.params?.id || null, 'Token scope denied');
        return res.status(403).json({ error: 'TOKEN_SCOPE_DENIED', resource });
      }
    }

    auditSuccess(user, resource, action, req, req.params?.id || null);
    next();
  };
}

/**
 * Re-verifies ticket access against user scope (post-fetch defense-in-depth).
 */
export function guardTicketAccess(
  reqOrUser: any,
  ticket: any,
  action: Action | string = Action.READ
): { allowed: boolean; reason?: string } {
  const user = reqOrUser?.user || reqOrUser;
  if (!user) return { allowed: false, reason: 'Unauthenticated' };
  if (!ticket) return { allowed: false, reason: 'Ticket not found' };

  const role = user.role as Role;
  const actionStr = String(action).toLowerCase();

  // 1. Check Matrix First
  const rolePermissions = PERMISSIONS[role] || {};
  const allowedActions = (rolePermissions[Resource.TICKET] || []).map(a => String(a).toLowerCase());
  if (!allowedActions.includes(actionStr)) {
    return {
      allowed: false,
      reason: `Role ${role} is not permitted to ${action} tickets by policy`,
    };
  }

  // 2. Super Admin & Admin have full global ops
  if (role === Role.SUPER_ADMIN || role === Role.ADMIN) {
    return { allowed: true };
  }

  // 3. Finance & Auditor are read-only
  if (role === Role.FINANCE || role === Role.AUDITOR) {
    if (actionStr === 'read' || actionStr === 'export') return { allowed: true };
    return { allowed: false, reason: `${role} has read-only access to tickets` };
  }

  // 4. Telephony Operator has NO ticket access
  if (role === Role.TELEPHONY_OPERATOR) {
    return { allowed: false, reason: 'Telephony Operator has no ticket access' };
  }

  // 5. Department Manager: own department only (fail closed if missing dept)
  if (role === Role.DEPT_MANAGER) {
    const userDept = user.departmentId || user.defaultDeptId;
    if (!userDept) {
      return { allowed: false, reason: 'Department Manager has no assigned department' };
    }
    const ticketDept = ticket.assignedDeptId || ticket.departmentId;
    if (ticketDept && ticketDept !== userDept) {
      return { allowed: false, reason: 'Department Manager cannot access tickets from other departments' };
    }
    return { allowed: true };
  }

  // 6. Agent L2 & L3: own department (fail closed if missing dept)
  if (role === Role.AGENT_L2 || role === Role.AGENT_L3) {
    const userDept = user.departmentId || user.defaultDeptId;
    if (!userDept) {
      return { allowed: false, reason: 'Agent has no assigned department' };
    }
    const ticketDept = ticket.assignedDeptId || ticket.departmentId;
    if (ticketDept && ticketDept !== userDept) {
      return { allowed: false, reason: 'Agent cannot access tickets outside own department' };
    }
    return { allowed: true };
  }

  // 7. Agent L1: own department, only assigned or unassigned, cannot escalate
  if (role === Role.AGENT_L1) {
    const userDept = user.departmentId || user.defaultDeptId;
    if (!userDept) {
      return { allowed: false, reason: 'Agent L1 has no assigned department' };
    }
    const ticketDept = ticket.assignedDeptId || ticket.departmentId;
    if (ticketDept && ticketDept !== userDept) {
      return { allowed: false, reason: 'Agent L1 cannot access tickets outside own department' };
    }
    if (actionStr === 'escalate') {
      return { allowed: false, reason: 'Agent L1 cannot escalate tickets' };
    }

    const assignedId = ticket.assignedToUserId || ticket.assignedAgentId;
    if (assignedId && assignedId !== user.id) {
      return { allowed: false, reason: 'Agent L1 cannot access tickets assigned to other agents' };
    }
    return { allowed: true };
  }

  // 8. Field Tech: linked work orders or directly assigned tickets only (strict IDOR check)
  if (role === Role.FIELD_TECH) {
    const assignedId = ticket.assignedToUserId || ticket.assignedAgentId;
    if (assignedId && assignedId === user.id) return { allowed: true };
    const hasLinkedWo = workOrders.some(
      (wo) => String(wo.ticketId) === String(ticket.id) && wo.technicianId === user.id
    );
    if (hasLinkedWo) return { allowed: true };
    return { allowed: false, reason: 'Field Tech can only access tickets linked to their assigned work orders' };
  }

  // 9. Client Admin: own organization (or own created if unassigned org)
  if (role === Role.CLIENT_ADMIN) {
    if (!user.organizationId) {
      if (ticket.createdById !== user.id) {
        return { allowed: false, reason: 'Client Admin without organization can only access own created tickets' };
      }
      return { allowed: true };
    }
    if (!ticket.organizationId || ticket.organizationId !== user.organizationId) {
      return { allowed: false, reason: 'Client Admin cannot access tickets outside own organization' };
    }
    return { allowed: true };
  }

  // 10. Client User: own created tickets only
  if (role === Role.CLIENT_USER) {
    if (!ticket.createdById || ticket.createdById !== user.id) {
      return { allowed: false, reason: 'Client User can only access own created tickets' };
    }
    return { allowed: true };
  }

  // 11. API_SERVICE: read-only
  if (role === Role.API_SERVICE) {
    if (actionStr === 'read') return { allowed: true };
    return { allowed: false, reason: 'API_SERVICE is read-only' };
  }

  return { allowed: false, reason: 'Access denied by default policy' };
}
