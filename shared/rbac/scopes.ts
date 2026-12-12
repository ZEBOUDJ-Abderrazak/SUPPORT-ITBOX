import { Role } from './roles';

export interface ScopedUser {
  id: string;
  role: Role;
  email?: string;
  departmentId?: string | null;
  organizationId?: string | null;
  apiScopes?: string[];          // API_SERVICE only
}

export interface TicketScopeContext {
  user: ScopedUser;
  linkedWorkOrderTicketIds?: (string | number)[];   // resolved by controller for FIELD_TECH
}

/** Returns an ORM/Prisma/MockDB-compatible where-clause. Empty = no filter (global). */
export function resolveTicketScope(ctx: TicketScopeContext): Record<string, any> {
  const { user } = ctx;

  switch (user.role) {
    case Role.SUPER_ADMIN:
    case Role.ADMIN:
    case Role.AUDITOR:
    case Role.FINANCE:
      return {};                                    // global READ (writes gated by matrix)

    case Role.DEPT_MANAGER:
    case Role.AGENT_L3:
    case Role.AGENT_L2:
      return user.departmentId ? { departmentId: user.departmentId } : {};

    case Role.AGENT_L1:
      return {
        ...(user.departmentId ? { departmentId: user.departmentId } : {}),
        OR: [
          { assignedAgentId: user.id },
          { assignedToUserId: user.id },
          { assignedAgentId: null, assignedToUserId: null }, // unassigned in own dept
        ],
      };

    case Role.FIELD_TECH:
      return { id: { in: ctx.linkedWorkOrderTicketIds ?? [] } };

    case Role.CLIENT_ADMIN:
      return user.organizationId ? { organizationId: user.organizationId } : {};

    case Role.CLIENT_USER:
      return { createdById: user.id };

    case Role.TELEPHONY_OPERATOR:
      return { id: '__never__' };                  // matrix already denies TICKET

    case Role.API_SERVICE:
      return {};                                    // token scopes narrow; matrix read-only

    default:
      return { id: '__never__' };                  // FAIL CLOSED
  }
}

/** Organization-scoped resources: ASSET, INVOICE, CONTRACT, CUSTOMER, USER. */
export function resolveOrgScope(user: ScopedUser): Record<string, any> {
  switch (user.role) {
    case Role.SUPER_ADMIN:
    case Role.ADMIN:
    case Role.AUDITOR:
    case Role.FINANCE:            // FINANCE sees ALL orgs' invoices/payments/contracts
      return {};
    case Role.DEPT_MANAGER:
    case Role.AGENT_L1:
    case Role.AGENT_L2:
    case Role.AGENT_L3:
      return user.departmentId ? { departmentId: user.departmentId } : {};

    case Role.CLIENT_ADMIN:
    case Role.CLIENT_USER:
      return user.organizationId ? { organizationId: user.organizationId } : {};
    case Role.FIELD_TECH:
      return { assignedTechId: user.id };
    default:
      return { id: '__never__' };
  }
}

/**
 * Defense-in-depth predicate: re-evaluates a scope against a fetched row.
 * Used by guardTicketAccess() to catch IDOR even if the query filter was bypassed.
 */
export function matchesScope(row: Record<string, any>, scope: Record<string, any>): boolean {
  if (!scope || Object.keys(scope).length === 0) return true;
  if (!row) return false;

  for (const [key, val] of Object.entries(scope)) {
    if (key === 'OR') {
      const orClauses = val as any[];
      if (!orClauses.some(s => matchesScope(row, s))) return false;
      continue;
    }

    if (val && typeof val === 'object' && 'in' in val) {
      const list = val.in as any[];
      if (!list.map(String).includes(String(row[key]))) return false;
    } else if (val === null) {
      if (row[key] !== null && row[key] !== undefined && row[key] !== '') return false;
    } else {
      // Normalize departmentId / assignedDeptId check
      if (key === 'departmentId' && (row['departmentId'] || row['assignedDeptId'])) {
        const rowDept = row['departmentId'] || row['assignedDeptId'];
        if (rowDept !== val) return false;
      } else if (key === 'assignedAgentId' && (row['assignedAgentId'] || row['assignedToUserId'])) {
        const rowAgent = row['assignedAgentId'] || row['assignedToUserId'];
        if (rowAgent !== val) return false;
      } else if (row[key] !== val) {
        return false;
      }
    }
  }
  return true;
}
