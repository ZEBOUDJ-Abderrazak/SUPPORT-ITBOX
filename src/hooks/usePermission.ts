import { useAuth } from '../contexts/AuthContext';
import { Resource, Action, Role, Ticket } from '../types';
import { PERMISSIONS, resolveTicketScope, matchesScope } from '../../shared/rbac';

export function usePermission() {
  const { user } = useAuth();
  const role = (user?.role || 'CLIENT_USER') as Role;

  const can = (resource: Resource, action: Action): boolean => {
    if (!user) return false;
    if (role === Role.SUPER_ADMIN) return true;
    const livePerms = (user as any)?.permissions;
    const rolePerms = livePerms && typeof livePerms === 'object' ? livePerms : (PERMISSIONS[role] || {});
    const allowedActions = rolePerms[resource] || [];
    return allowedActions.includes(action);
  };

  const canReadTicket = (ticket: Ticket | any): boolean => {
    if (!user || !ticket) return false;
    if (!can(Resource.TICKET, Action.READ)) return false;
    if (role === Role.SUPER_ADMIN || role === Role.ADMIN || role === Role.FINANCE || role === Role.AUDITOR) {
      return true;
    }
    const scope = resolveTicketScope({ user: user as any });
    return matchesScope(ticket, scope);
  };

  const canEditTicket = (ticket: Ticket | any): boolean => {
    if (!can(Resource.TICKET, Action.UPDATE)) return false;
    if (role === Role.AUDITOR || role === Role.FINANCE || role === Role.TELEPHONY_OPERATOR) return false;
    return canReadTicket(ticket);
  };

  const canClaimTicket = (ticket?: Ticket | any): boolean => {
    if (!can(Resource.TICKET, Action.UPDATE)) return false;
    if (![Role.SUPER_ADMIN, Role.ADMIN, Role.DEPT_MANAGER, Role.AGENT_L3, Role.AGENT_L2, Role.AGENT_L1].includes(role)) {
      return false;
    }
    if (!ticket) return true;
    const assignee = ticket.assignedToUserId || ticket.assignedAgentId;
    if (assignee && assignee !== user?.id && role !== Role.SUPER_ADMIN && role !== Role.ADMIN && role !== Role.DEPT_MANAGER) {
      return false;
    }
    return canReadTicket(ticket);
  };

  const canReleaseTicket = (ticket?: Ticket | any): boolean => {
    if (!can(Resource.TICKET, Action.UPDATE)) return false;
    if (!ticket) return false;
    const assignee = ticket.assignedToUserId || ticket.assignedAgentId;
    if (!assignee) return false;
    if (role === Role.SUPER_ADMIN || role === Role.ADMIN) return true;
    if (role === Role.DEPT_MANAGER) {
      const userDept = user?.departmentId || user?.defaultDeptId;
      const ticketDept = ticket.assignedDeptId || ticket.departmentId;
      return Boolean(userDept && ticketDept === userDept);
    }
    return assignee === user?.id;
  };

  const canAssignTicket = (ticket?: Ticket | any): boolean => {
    if (!can(Resource.TICKET, Action.ASSIGN)) return false;
    if (role === Role.SUPER_ADMIN || role === Role.ADMIN) return true;
    if (role === Role.DEPT_MANAGER || role === Role.AGENT_L3) {
      if (!ticket) return true;
      const userDept = user?.departmentId || user?.defaultDeptId;
      const ticketDept = ticket.assignedDeptId || ticket.departmentId;
      return !ticketDept || ticketDept === userDept;
    }
    return false;
  };

  const canEscalateTicket = (ticket?: Ticket | any): boolean => {
    if (!can(Resource.TICKET, Action.ESCALATE)) return false;
    if (role === Role.AGENT_L1) return false;
    if (ticket && !canReadTicket(ticket)) return false;
    return true;
  };

  const canDeleteTicket = (_ticket?: Ticket | any): boolean => {
    if (!can(Resource.TICKET, Action.DELETE)) return false;
    return role === Role.SUPER_ADMIN || role === Role.ADMIN;
  };

  return {
    user,
    role,
    can,
    canReadTicket,
    canEditTicket,
    canClaimTicket,
    canReleaseTicket,
    canAssignTicket,
    canEscalateTicket,
    canDeleteTicket,
  };
}
