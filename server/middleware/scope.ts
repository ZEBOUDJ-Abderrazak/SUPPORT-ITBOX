import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './rbac';
import {
  Role,
  resolveOrgScope,
} from '../../shared/rbac';
import { ForbiddenError } from '../utils/errors';
import { auditDenial } from '../utils/accessLog';
import { workOrders } from '../utils/mockDb';

export function scopeTicket(req?: any, res?: any, next?: any) {
  const handler = (r: AuthenticatedRequest, s: Response, n: NextFunction) => {
    if (!r.user) return n();
    const user = r.user;
    const role = user.role;

    let filter: any = {};
    if (role === Role.SUPER_ADMIN || role === Role.ADMIN || role === Role.FINANCE || role === Role.AUDITOR || role === Role.API_SERVICE) {
      filter = {};
    } else if (role === Role.DEPT_MANAGER || role === Role.AGENT_L2 || role === Role.AGENT_L3) {
      const deptId = user.departmentId || user.defaultDeptId;
      if (deptId) {
        filter.assignedDeptId = deptId;
      } else {
        filter.id = -999999; // Fail closed if scoped staff lacks department
      }
    } else if (role === Role.AGENT_L1) {
      const deptId = user.departmentId || user.defaultDeptId;
      if (deptId) {
        filter.assignedDeptId = deptId;
        filter.agentL1Scope = { userId: user.id };
      } else {
        filter.id = -999999;
      }
    } else if (role === Role.FIELD_TECH) {
      filter.fieldTechScope = { userId: user.id };
    } else if (role === Role.CLIENT_ADMIN) {
      if (user.organizationId) {
        filter.organizationId = user.organizationId;
      } else {
        filter.createdById = user.id;
      }
    } else if (role === Role.CLIENT_USER) {
      filter.createdById = user.id;
    } else {
      filter.id = -999999; // Fail closed
    }

    r.ticketFilter = filter;
    n();
  };

  if (req && res && typeof next === 'function') {
    return handler(req, res, next);
  }
  return handler;
}

export function scopeOrganization(req?: any, res?: any, next?: any) {
  const handler = (r: AuthenticatedRequest, s: Response, n: NextFunction) => {
    if (!r.user) return n();
    r.orgFilter = resolveOrgScope(r.user);
    n();
  };

  if (req && res && typeof next === 'function') {
    return handler(req, res, next);
  }
  return handler;
}

/**
 * Defense-in-depth: Re-verifies ticket access against user scope.
 * If out-of-scope, audits denial and throws ForbiddenError.
 */
export async function guardTicketAccess(req: AuthenticatedRequest, ticket: any): Promise<void> {
  if (!req.user) throw new ForbiddenError('UNAUTHENTICATED');
  const user = req.user;
  const role = user.role as Role;

  // Unconditional allow for SUPER_ADMIN & ADMIN
  if (role === Role.SUPER_ADMIN || role === Role.ADMIN) return;

  // Auditor and Finance are read-only
  if (role === Role.AUDITOR || role === Role.FINANCE || role === Role.API_SERVICE) return;

  // Telephony has no ticket access
  if (role === Role.TELEPHONY_OPERATOR) {
    auditDenial(user, 'TICKET', 'read', req, ticket?.id, 'Telephony Operator has no ticket access');
    throw new ForbiddenError('TICKET_ACCESS_DENIED');
  }

  // Dept Manager, Agent L2 & Agent L3
  if (role === Role.DEPT_MANAGER || role === Role.AGENT_L2 || role === Role.AGENT_L3) {
    const userDept = user.departmentId || user.defaultDeptId;
    if (!userDept) {
      auditDenial(user, 'TICKET', 'read', req, ticket?.id, 'Missing department assignment');
      throw new ForbiddenError('TICKET_ACCESS_DENIED');
    }
    const ticketDept = ticket.departmentId || ticket.assignedDeptId;
    if (ticketDept && ticketDept !== userDept) {
      auditDenial(user, 'TICKET', 'read', req, ticket.id, 'Cross-department ticket access forbidden');
      throw new ForbiddenError('TICKET_ACCESS_DENIED');
    }
    return;
  }

  // Agent L1
  if (role === Role.AGENT_L1) {
    const userDept = user.departmentId || user.defaultDeptId;
    if (!userDept) {
      auditDenial(user, 'TICKET', 'read', req, ticket?.id, 'Missing department assignment');
      throw new ForbiddenError('TICKET_ACCESS_DENIED');
    }
    const ticketDept = ticket.departmentId || ticket.assignedDeptId;
    if (ticketDept && ticketDept !== userDept) {
      auditDenial(user, 'TICKET', 'read', req, ticket.id, 'Cross-department ticket access forbidden');
      throw new ForbiddenError('TICKET_ACCESS_DENIED');
    }
    const assignedId = ticket.assignedToUserId || ticket.assignedAgentId;
    if (assignedId && assignedId !== user.id) {
      auditDenial(user, 'TICKET', 'read', req, ticket.id, 'Ticket assigned to another agent');
      throw new ForbiddenError('TICKET_ACCESS_DENIED');
    }
    return;
  }

  // Field Tech
  if (role === Role.FIELD_TECH) {
    const assignedId = ticket.assignedToUserId || ticket.assignedAgentId;
    const hasLinkedWo = workOrders.some(
      (wo) => String(wo.ticketId) === String(ticket.id) && wo.technicianId === user.id
    );
    if (assignedId !== user.id && !hasLinkedWo) {
      auditDenial(user, 'TICKET', 'read', req, ticket.id, 'Field Tech ticket not linked to work order');
      throw new ForbiddenError('TICKET_ACCESS_DENIED');
    }
    return;
  }

  // Client Admin
  if (role === Role.CLIENT_ADMIN) {
    if (!user.organizationId) {
      if (ticket.createdById !== user.id) {
        auditDenial(user, 'TICKET', 'read', req, ticket.id, 'Client Admin without org access denied');
        throw new ForbiddenError('TICKET_ACCESS_DENIED');
      }
      return;
    }
    if (!ticket.organizationId || ticket.organizationId !== user.organizationId) {
      auditDenial(user, 'TICKET', 'read', req, ticket.id, 'Cross-organization ticket access forbidden');
      throw new ForbiddenError('TICKET_ACCESS_DENIED');
    }
    return;
  }

  // Client User
  if (role === Role.CLIENT_USER) {
    if (!ticket.createdById || ticket.createdById !== user.id) {
      auditDenial(user, 'TICKET', 'read', req, ticket.id, 'Client user can only access own tickets');
      throw new ForbiddenError('TICKET_ACCESS_DENIED');
    }
    return;
  }

  auditDenial(user, 'TICKET', 'read', req, ticket?.id, 'Fail-closed ticket scope denial');
  throw new ForbiddenError('TICKET_ACCESS_DENIED');
}
