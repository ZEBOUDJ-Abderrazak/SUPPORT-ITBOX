import { Role } from './roles';
import { Resource, Action, ALL_ACTIONS, ALL_RESOURCES } from './resources';

const ALL = ALL_ACTIONS;
const RO = [Action.READ];
const RO_EXPORT = [Action.READ, Action.EXPORT];

/** PERMISSIONS[role][resource] = allowed actions. Absent entry = DENIED. */
export const PERMISSIONS: Record<Role, Partial<Record<Resource, Action[]>>> = {
  [Role.SUPER_ADMIN]: Object.fromEntries(ALL_RESOURCES.map(r => [r, ALL])) as Record<Resource, Action[]>,

  [Role.ADMIN]: Object.fromEntries(ALL_RESOURCES.map(r => [r, ALL])) as Record<Resource, Action[]>,

  [Role.FINANCE]: {
    TICKET: RO,                       // read-only; update/assign/escalate DENIED
    MESSAGE: RO,                      // no reply (no CREATE)
    ATTACHMENT: RO,
    CUSTOMER: [Action.READ],
    INVOICE: ALL,
    PAYMENT: ALL,
    CONTRACT: ALL,
    REPORT: [Action.READ, Action.EXPORT],
    AUDIT_LOG: RO,
  },

  [Role.DEPT_MANAGER]: {
    TICKET: [Action.CREATE, Action.READ, Action.UPDATE, Action.ASSIGN, Action.ESCALATE, Action.EXPORT],
    MESSAGE: [Action.CREATE, Action.READ, Action.UPDATE],
    ATTACHMENT: [Action.CREATE, Action.READ],
    USER: [Action.READ, Action.UPDATE],              // own-dept agents only
    DEPARTMENT: RO,
    CUSTOMER: [Action.READ, Action.UPDATE],
    ASSET: [Action.CREATE, Action.READ, Action.UPDATE, Action.DELETE],
    WORK_ORDER: [Action.CREATE, Action.READ, Action.UPDATE, Action.ASSIGN],
    REPORT: [Action.READ, Action.EXPORT],
    AUDIT_LOG: RO,
  },

  [Role.AGENT_L3]: {
    TICKET: [Action.CREATE, Action.READ, Action.UPDATE, Action.ASSIGN, Action.ESCALATE, Action.EXPORT],
    MESSAGE: [Action.CREATE, Action.READ, Action.UPDATE],
    ATTACHMENT: [Action.CREATE, Action.READ],
    CUSTOMER: RO,
    ASSET: [Action.CREATE, Action.READ, Action.UPDATE],
    WORK_ORDER: [Action.READ, Action.UPDATE],
    REPORT: [Action.READ, Action.EXPORT],
    AUDIT_LOG: RO,
  },

  [Role.AGENT_L2]: {
    TICKET: [Action.CREATE, Action.READ, Action.UPDATE, Action.ESCALATE],

    MESSAGE: [Action.CREATE, Action.READ],
    ATTACHMENT: [Action.CREATE, Action.READ],
    CUSTOMER: RO,
    ASSET: RO,
    WORK_ORDER: RO,
    REPORT: RO,
  },

  [Role.AGENT_L1]: {
    TICKET: [Action.CREATE, Action.READ, Action.UPDATE],   // no ESCALATE (L2 only)
    MESSAGE: [Action.CREATE, Action.READ],
    ATTACHMENT: [Action.CREATE, Action.READ],
    CUSTOMER: RO,
    ASSET: RO,
    WORK_ORDER: RO,
  },

  [Role.FIELD_TECH]: {
    TICKET: RO,                       // linked tickets only
    MESSAGE: [Action.CREATE, Action.READ],
    WORK_ORDER: [Action.READ, Action.UPDATE],
    ASSET: RO,
  },

  [Role.CLIENT_ADMIN]: {
    TICKET: [Action.CREATE, Action.READ, Action.UPDATE],
    MESSAGE: [Action.CREATE, Action.READ],
    ATTACHMENT: [Action.CREATE, Action.READ],
    USER: [Action.READ, Action.UPDATE],   // org users only
    ASSET: RO,
    INVOICE: RO,
    CUSTOMER: RO,
  },

  [Role.CLIENT_USER]: {
    TICKET: [Action.CREATE, Action.READ, Action.UPDATE],   // own only
    MESSAGE: [Action.CREATE, Action.READ],
    ATTACHMENT: [Action.CREATE, Action.READ],
    ASSET: RO,                                              // org assets
    INVOICE: RO,                                            // own org
  },

  [Role.TELEPHONY_OPERATOR]: {
    CALL_LOG: [Action.CREATE, Action.READ, Action.UPDATE],
    CUSTOMER: RO,
    USER: RO,
    // TICKET: NO ENTRY -> authorize(TICKET, any) returns 403
  },

  [Role.AUDITOR]: {
    ...Object.fromEntries(ALL_RESOURCES.map(r => [r, RO_EXPORT])),  // read-only GLOBAL across ALL 16 resources
  },

  [Role.API_SERVICE]: {
    TICKET: RO,
    ASSET: RO,
    USER: RO,
    CUSTOMER: RO,
    WORK_ORDER: RO,
    REPORT: RO,
    CONTRACT: RO,
    // JWT narrows further via apiScopes
  },
};

function cloneMatrix(
  src: Record<Role, Partial<Record<Resource, Action[]>>>
): Record<Role, Partial<Record<Resource, Action[]>>> {
  const out: any = {};
  for (const role of Object.keys(src) as Role[]) {
    out[role] = {};
    const roleMap = src[role] || {};
    for (const res of Object.keys(roleMap) as Resource[]) {
      const actions = roleMap[res];
      if (Array.isArray(actions)) {
        out[role][res] = [...actions];
      }
    }
  }
  return out;
}

export const DEFAULT_PERMISSIONS = cloneMatrix(PERMISSIONS);

export function getPermissionsSnapshot(): Record<Role, Partial<Record<Resource, Action[]>>> {
  return cloneMatrix(PERMISSIONS);
}

export function getRolePermissions(role: Role): Partial<Record<Resource, Action[]>> {
  const roleMap = PERMISSIONS[role] || {};
  const copy: Partial<Record<Resource, Action[]>> = {};
  for (const res of Object.keys(roleMap) as Resource[]) {
    const actions = roleMap[res];
    if (Array.isArray(actions)) copy[res] = [...actions];
  }
  return copy;
}

export function updateRolePermissions(
  role: Role,
  updates: Partial<Record<Resource, Action[]>>
): Partial<Record<Resource, Action[]>> {
  const sanitized: Partial<Record<Resource, Action[]>> = {};
  const validResources = new Set<string>(ALL_RESOURCES);
  const validActions = new Set<string>(ALL_ACTIONS);

  for (const [resKey, actionsVal] of Object.entries(updates || {})) {
    if (!validResources.has(resKey) || !Array.isArray(actionsVal)) continue;
    const filtered = Array.from(new Set(actionsVal.filter((a) => validActions.has(String(a))))) as Action[];
    if (filtered.length > 0) {
      sanitized[resKey as Resource] = filtered;
    }
  }

  // Lockout guard: SUPER_ADMIN always retains full administrative control over core governance resources
  if (role === Role.SUPER_ADMIN) {
    sanitized[Resource.USER] = [...ALL_ACTIONS];
    sanitized[Resource.SETTINGS] = [...ALL_ACTIONS];
    sanitized[Resource.AUDIT_LOG] = [...ALL_ACTIONS];
  }

  PERMISSIONS[role] = sanitized;
  return getRolePermissions(role);
}

export function resetRolePermissions(role?: Role): Record<Role, Partial<Record<Resource, Action[]>>> {
  if (role && DEFAULT_PERMISSIONS[role]) {
    PERMISSIONS[role] = cloneMatrix(DEFAULT_PERMISSIONS)[role];
  } else {
    const resetAll = cloneMatrix(DEFAULT_PERMISSIONS);
    for (const r of Object.keys(resetAll) as Role[]) {
      PERMISSIONS[r] = resetAll[r];
    }
  }
  return getPermissionsSnapshot();
}

