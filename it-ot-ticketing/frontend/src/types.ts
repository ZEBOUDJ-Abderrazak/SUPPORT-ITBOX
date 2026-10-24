export interface User {
  id: number | string;
  fullName?: string;
  email: string;
  role: 'CLIENT' | 'AGENT' | 'ADMIN';
  isBlocked?: boolean;
}

export interface Department {
  id: number | string;
  name: string;
  slaHours: number;
}

export interface AuditLog {
  id: number | string;
  action: string;
  oldValue?: string;
  newValue?: string;
  timestamp: string;
  user?: User;
}

export interface Attachment {
  id: number | string;
  fileName: string;
  s3Path: string;
}

export interface Ticket {
  id: number;
  ticketKey: string;
  title: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CLOSED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  otAssetTag?: string;
  createdAt: string;
  assignedDeptId?: number;
  assignedDept?: Department;
  assignedAgentId?: number;
  assignedAgent?: User;
  authorId?: number;
  author?: User;
  attachments?: Attachment[];
  auditLogs?: AuditLog[];
}
