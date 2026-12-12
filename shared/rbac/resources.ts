export enum Resource {
  TICKET = 'TICKET',
  MESSAGE = 'MESSAGE',
  ATTACHMENT = 'ATTACHMENT',
  USER = 'USER',
  DEPARTMENT = 'DEPARTMENT',
  CUSTOMER = 'CUSTOMER',
  ASSET = 'ASSET',
  WORK_ORDER = 'WORK_ORDER',
  CALL_LOG = 'CALL_LOG',
  CONTRACT = 'CONTRACT',
  INVOICE = 'INVOICE',
  PAYMENT = 'PAYMENT',
  AUTOMATION_RULE = 'AUTOMATION_RULE',
  AUDIT_LOG = 'AUDIT_LOG',
  REPORT = 'REPORT',
  SETTINGS = 'SETTINGS',
}

export enum Action {
  CREATE = 'create',
  READ = 'read',
  UPDATE = 'update',
  DELETE = 'delete',
  ASSIGN = 'assign',
  ESCALATE = 'escalate',
  EXPORT = 'export',
  APPROVE = 'approve',
}

export const ALL_ACTIONS = Object.values(Action);
export const ALL_RESOURCES = Object.values(Resource);
