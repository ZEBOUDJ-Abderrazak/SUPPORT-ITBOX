import { accessLogs, MockAccessLog } from './mockDb';

export function auditDenial(
  userOrId: any,
  roleOrResource?: string,
  resourceOrAction?: string,
  actionOrReq?: any,
  ipOrTargetId?: any,
  reason?: string,
  targetId?: string | number | null,
  email?: string | null
): MockAccessLog {
  let userId: string | undefined;
  let userEmail: string | undefined;
  let userRole: string | undefined;
  let resource: string;
  let action: string;
  let ip = '127.0.0.1';
  let tId: string | undefined;
  let resReason = reason || 'Access denied by RBAC policy';

  if (typeof userOrId === 'object' && userOrId !== null) {
    // Called as: auditDenial(user, resource, action, req, targetId, reason)
    const user = userOrId;
    userId = user.id;
    userEmail = user.email || user.username;
    userRole = user.role;
    resource = String(roleOrResource);
    action = String(resourceOrAction);
    const req = actionOrReq;
    if (req && typeof req === 'object' && req.ip) {
      ip = req.ip || req.headers?.['x-forwarded-for'] || '127.0.0.1';
    }
    if (ipOrTargetId !== undefined && ipOrTargetId !== null) {
      tId = String(ipOrTargetId);
    }
  } else {
    // Positional call: auditDenial(userId, role, resource, action, ip, reason, targetId, email)
    userId = userOrId || undefined;
    userRole = roleOrResource || undefined;
    resource = String(resourceOrAction);
    action = String(actionOrReq);
    ip = ipOrTargetId || '127.0.0.1';
    resReason = reason || 'Access denied by RBAC policy';
    if (targetId !== undefined && targetId !== null) {
      tId = String(targetId);
    }
    userEmail = email || undefined;
  }

  const reqObj = typeof userOrId === 'object' && userOrId !== null ? actionOrReq : null;
  const correlationId = reqObj?.correlationId || `cor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const log: MockAccessLog = {
    id: `acl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    correlationId,
    userId,
    userEmail,
    userRole,
    resource,
    action,
    status: 'DENIED',
    ipAddress: ip,
    targetId: tId,
    reason: resReason,
    timestamp: new Date().toISOString(),
  };

  accessLogs.unshift(log);
  if (accessLogs.length > 1000) {
    accessLogs.pop();
  }
  return log;
}

export function auditSuccess(
  userOrId: any,
  roleOrResource?: string,
  resourceOrAction?: string,
  actionOrReq?: any,
  ipOrTargetId?: any,
  targetId?: string | number | null,
  email?: string | null
): MockAccessLog {
  let userId: string | undefined;
  let userEmail: string | undefined;
  let userRole: string | undefined;
  let resource: string;
  let action: string;
  let ip = '127.0.0.1';
  let tId: string | undefined;

  if (typeof userOrId === 'object' && userOrId !== null) {
    // Called as: auditSuccess(user, resource, action, req, targetId)
    const user = userOrId;
    userId = user.id;
    userEmail = user.email || user.username;
    userRole = user.role;
    resource = String(roleOrResource);
    action = String(resourceOrAction);
    const req = actionOrReq;
    if (req && typeof req === 'object' && req.ip) {
      ip = req.ip || req.headers?.['x-forwarded-for'] || '127.0.0.1';
    }
    if (ipOrTargetId !== undefined && ipOrTargetId !== null) {
      tId = String(ipOrTargetId);
    }
  } else {
    // Positional call: auditSuccess(userId, role, resource, action, ip, targetId, email)
    userId = userOrId;
    userRole = roleOrResource;
    resource = String(resourceOrAction);
    action = String(actionOrReq);
    ip = ipOrTargetId || '127.0.0.1';
    if (targetId !== undefined && targetId !== null) {
      tId = String(targetId);
    }
    userEmail = email || undefined;
  }

  const reqObj = typeof userOrId === 'object' && userOrId !== null ? actionOrReq : null;
  const correlationId = reqObj?.correlationId || `cor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const log: MockAccessLog = {
    id: `acl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    correlationId,
    userId,
    userEmail,
    userRole,
    resource,
    action,
    status: 'ALLOWED',
    ipAddress: ip,
    targetId: tId,
    timestamp: new Date().toISOString(),
  };

  accessLogs.unshift(log);
  if (accessLogs.length > 1000) {
    accessLogs.pop();
  }
  return log;
}
