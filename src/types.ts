export { Role, Resource, Action, PERMISSIONS, ALL_ROLES, ALL_RESOURCES, ALL_ACTIONS } from '../shared/rbac';
export { SLA_HOURS_BY_PRIORITY, TERMINAL_TICKET_STATUSES, isTicketResolvedStatus, getSlaHoursForPriority } from '../shared/sla';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'FINANCE'
  | 'DEPT_MANAGER'
  | 'AGENT_L3'
  | 'AGENT_L2'
  | 'AGENT_L1'
  | 'FIELD_TECH'
  | 'CLIENT_ADMIN'
  | 'CLIENT_USER'
  | 'TELEPHONY_OPERATOR'
  | 'AUDITOR'
  | 'API_SERVICE'
  | 'COMPANY_ADMIN'
  | 'SUPPORT_MANAGER'
  | 'AGENT'
  | 'CUSTOMER_ADMIN'
  | 'CUSTOMER_USER'
  | 'USER'
  | 'NETWORK_ENG'
  | 'CYBER_ENG';



export interface Assignment {
  id: string;
  ticketId: number | string;
  assignedToUserId: string;
  assignedByUserId: string;
  previousAssignedToUserId?: string | null;
  departmentId?: string | null;
  assignedAt: string;
  reason?: string;
}

export interface ClientAgentLink {
  id: string;
  organizationId: string;
  agentId: string;
  assignedAt: string;
  assignedById: string;
  notes?: string;
}

export interface AccessLog {
  id: string;
  userId?: string | null;
  userEmail?: string | null;
  userRole?: string | null;
  resource: string;
  action: string;
  status: 'ALLOWED' | 'DENIED';
  ipAddress?: string;
  targetId?: string | number | null;
  reason?: string;
  timestamp: string;
}

export type TicketStatus =
  | 'NEW'
  | 'OPEN'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'PENDING_CUSTOMER'
  | 'PENDING_VENDOR'
  | 'ESCALATED'
  | 'RESOLVED'
  | 'COMPLETED'
  | 'CLOSED'
  | 'REOPENED';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type SlaStatus =
  | 'WITHIN_SLA'
  | 'APPROACHING_DEADLINE'
  | 'BREACHED'
  | 'PAUSED'
  | 'NOT_APPLICABLE';

export type AgentAvailability = 'ONLINE' | 'BUSY' | 'AWAY' | 'OFFLINE';

export interface TicketFilterPreset {
  status?: string;
  priority?: string;
  slaStatus?: string;
  unassignedOnly?: boolean;
  assignedToUserId?: string;
  organizationId?: string;
}

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  phone?: string;
  avatarUrl?: string;
  jobTitle?: string;
  departmentId?: string | null;
  defaultDeptId?: string | null;
  departmentName?: string;
  supportGroupIds?: string[];
  supportGroups?: string[];
  skills?: string[];
  organizationId?: string | null;
  organizationName?: string;
  isBlocked?: boolean;
  availability?: AgentAvailability;
  workSchedule?: string;
  timeZone?: string;
  workloadPercentage?: number;
  workloadLimit?: number;
  assignedTicketsCount?: number;
  assignedOpenCount?: number;
  criticalCount?: number;
  resolvedTodayCount?: number;
  avgResolutionTimeHours?: number;
  managerId?: string | null;
  agentLevel?: 1 | 2 | 3;
  isClientFidelity?: boolean;
  fidelityOrgId?: string | null;
  fidelityRating?: number | null;
  isActive?: boolean;
  lastLoginAt?: string | null;
  lastActive?: string;
  permissions?: Partial<Record<import('../shared/rbac').Resource, import('../shared/rbac').Action[]>>;
}

export interface Department {
  id: string;
  name: string;
  type?: 'IT' | 'OT' | 'SECURITY' | 'TELECOM' | 'CLOUD';
  managerId?: string;
  managerName?: string;
  description?: string;
  slaHours: number;
  associatedGroups?: string[];
  supportedServices?: string[];
  isActive?: boolean;
}

export interface SupportGroup {
  id: string;
  name: string;
  code?: string;
  leaderId?: string;
  leaderName?: string;
  leadAgent?: string;
  departmentId?: string;
  departmentName?: string;
  description?: string;
  color?: string;
  tier?: 'L1' | 'L2' | 'L3' | 'SPECIALIST' | 'MANAGEMENT' | 'TIER_1' | 'TIER_2' | 'TIER_3' | 'ESCALATION';
  slaHours?: number;
  slaTargetHours?: number;
  agentIds?: string[];
  members?: string[];
  agentCount?: number;
  supportedCategories?: string[];
  activeTicketCount?: number;
  resolvedTicketCount?: number;
  coverage?: string;
  isActive?: boolean;
  active?: boolean;
}

export interface TicketCategory {
  id: string;
  name: string;
  code?: string;
  domain?: 'IT' | 'OT' | 'HYBRID';
  departmentId?: string;
  departmentName?: string;
  parentCategoryId?: string;
  parentCategoryName?: string;
  defaultGroupId?: string;
  defaultGroupName?: string;
  defaultSupportGroupId?: string;
  defaultPriority?: TicketPriority;
  slaHours?: number;
  slaRecoveryHours?: number;
  description?: string;
  isActive?: boolean;
  active?: boolean;
}

export interface CustomerOrganization {
  id: string;
  name: string;
  customerRef: string;
  industry: string;
  address: string;
  city: string;
  country: string;
  primaryContact: string;
  email: string;
  phone: string;
  whatsapp?: string;
  billingCurrency: 'DZD' | 'USD' | 'EUR';
  status: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
  slaTier: 'STANDARD' | 'SILVER' | 'GOLD' | 'PLATINUM';
  notes?: string;
  createdAt: string;
}

export interface ITAsset {
  id: string;
  assetTag: string; // e.g. ITB-FW-001
  name: string;
  type: 'SERVER' | 'WORKSTATION' | 'LAPTOP' | 'FIREWALL' | 'SWITCH' | 'ROUTER' | 'PRINTER' | 'CCTV' | 'IP_PHONE' | 'PLC' | 'LICENSE' | 'OTHER';
  manufacturer: string;
  model: string;
  serialNumber: string;
  hostname?: string;
  ipAddress?: string;
  macAddress?: string;
  organizationId: string;
  organizationName?: string;
  location: string;
  assignedUser?: string;
  status: 'OPERATIONAL' | 'DEGRADED' | 'MAINTENANCE' | 'OFFLINE' | 'RETIRED';
  healthScore: number; // 0 - 100
  warrantyExpiry?: string;
  purchaseDate?: string;
  notes?: string;
}

export interface ServerInfrastructure {
  id: string;
  hostname: string;
  assetTag?: string;
  environment: 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT' | 'DISASTER_RECOVERY';
  operatingSystem?: string;
  os?: string;
  role?: string;
  ipAddress: string;
  owner?: string;
  locationId?: string;
  locationName?: string;
  location?: string;
  serviceDependencies?: string[];
  status: 'ONLINE' | 'MAINTENANCE' | 'DEGRADED' | 'OFFLINE' | 'CRITICAL';
  cpuCores?: number;
  cpuUsage?: number;
  ramGb?: number;
  memoryUsage?: number;
  diskTb?: number;
  maintenanceWindow?: string;
  relatedIncidentCount?: number;
}

export interface ApplicationService {
  id: string;
  name: string;
  description?: string;
  businessOwner?: string;
  technicalOwner?: string;
  environment?: 'PRODUCTION' | 'STAGING' | 'INTERNAL';
  criticality?: 'TIER_1_CRITICAL' | 'TIER_2_HIGH' | 'TIER_3_MEDIUM' | 'TIER_4_LOW';
  tier?: 'P0' | 'P1' | 'P2';
  category?: string;
  ownerGroup?: string;
  supportGroupId?: string;
  supportGroupName?: string;
  availabilityTarget?: number;
  slaTarget?: string;
  currentUptime?: number;
  status: 'OPERATIONAL' | 'DEGRADED' | 'OUTAGE' | 'MAINTENANCE' | 'HEALTHY' | 'DOWN';
  dependencies?: string[];
  relatedIncidentCount?: number;
}

export interface LocationSite {
  id: string;
  name: string;
  code?: string;
  type?: 'HEADQUARTERS' | 'BRANCH_OFFICE' | 'DATACENTER' | 'LOGISTICS_HUB' | 'CLINIC' | 'PLANT' | 'OFFICE' | 'WAREHOUSE';
  organizationId?: string;
  organizationName?: string;
  address?: string;
  city?: string;
  country?: string;
  siteContact?: string;
  contactPerson?: string;
  sitePhone?: string;
  assignedTechnicians?: string[];
  serverCount?: number;
  workstationCount?: number;
  activeIncidents?: number;
}

export interface ProblemRecord {
  id: string;
  problemKey: string;
  title: string;
  severity: 'CRITICAL' | 'MAJOR' | 'MINOR';
  status: 'UNDER_INVESTIGATION' | 'KNOWN_ERROR' | 'RESOLVED' | 'CLOSED';
  rootCause?: string;
  workaround?: string;
  linkedIncidentIds?: string[];
  createdAt?: string;
}

export interface ChangeRequest {
  id: string;
  rfcKey: string;
  title: string;
  changeType: 'NORMAL' | 'EMERGENCY' | 'STANDARD';
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  cabApprovalStatus: 'PENDING_CAB' | 'APPROVED' | 'REJECTED' | 'DRAFT';
  scheduledStart?: string;
  implementationPlan?: string;
  backoutPlan?: string;
}

export interface ProblemChange {
  id: string;
  recordNumber: string;
  type: 'PROBLEM' | 'CHANGE';
  title: string;
  description: string;
  status: 'DRAFT' | 'ASSESSMENT' | 'CAB_APPROVAL' | 'SCHEDULED' | 'IMPLEMENTING' | 'VERIFIED' | 'CLOSED' | 'CANCELLED';
  priority: TicketPriority;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  plannedStartDate: string;
  plannedEndDate: string;
  affectedService: string;
  changeWindow: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  linkedIncidentIds: string[];
  ownerName: string;
  createdAt: string;
}

export interface WorkLog {
  id: string;
  ticketId: number | string;
  loggedBy: string;
  loggedByName: string;
  hours: number;
  note: string;
  loggedAt: string;
}

export interface WorkOrder {
  id: string;
  orderNumber: string;
  ticketId?: number | string;
  ticketKey?: string;
  ticketTitle?: string;
  organizationId: string;
  organizationName: string;
  siteAddress: string;
  contactName: string;
  contactPhone: string;
  technicianId?: string;
  technicianName?: string;
  scheduledDate: string;
  timeWindow: string;
  status: 'SCHEDULED' | 'EN_ROUTE' | 'ON_SITE' | 'COMPLETED' | 'CANCELLED';
  purpose: string;
  workPerformed?: string;
  partsUsed?: string;
  checkInAt?: string;
  checkOutAt?: string;
  billableHours?: number;
  customerSignature?: boolean;
}

export interface CallRecord {
  id: string;
  callDate: string;
  direction: 'INBOUND' | 'OUTBOUND';
  contactName: string;
  phoneNumber: string;
  organizationId?: string;
  organizationName?: string;
  ticketId?: number | string;
  ticketKey?: string;
  durationSeconds: number;
  outcome: 'RESOLVED' | 'FOLLOW_UP_REQUIRED' | 'NO_ANSWER' | 'ESCALATED' | 'VOICEMAIL';
  notes: string;
  agentId: string;
  agentName: string;
  followUpDate?: string;
}

export interface ServiceContract {
  id: string;
  contractNumber: string;
  organizationId: string;
  organizationName: string;
  planName: string;
  slaTier: 'STANDARD' | 'SILVER' | 'GOLD' | 'PLATINUM';
  monthlyHours: number;
  usedHoursThisMonth: number;
  monthlyFee: number;
  currency: 'DZD' | 'USD' | 'EUR';
  startDate: string;
  renewalDate: string;
  status: 'ACTIVE' | 'EXPIRED' | 'RENEWAL_DUE';
  features: string[];
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: 'TICKET_CREATED' | 'TICKET_UPDATED' | 'SLA_WARNING' | 'STATUS_CHANGED';
  conditionSummary: string;
  actionSummary: string;
  isActive: boolean;
  executionCount: number;
}

export interface AuditLog {
  id: number | string;
  ticketId: number | string;
  action: string;
  oldValue?: string;
  newValue?: string;
  performedBy?: string;
  timestamp: string;
  user?: {
    id?: string;
    fullName?: string;
    email?: string;
    role?: string;
  };
}

export interface Attachment {
  id: number | string;
  fileName: string;
  storagePath: string;
  s3Path?: string;
}

export interface Ticket {
  id: number | string;
  ticketKey: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  slaStatus: SlaStatus;
  organizationId?: string;
  organizationName?: string;
  requesterName?: string;
  requesterEmail?: string;
  requesterPhone?: string;
  category?: string;
  subcategory?: string;
  assetId?: string;
  otAssetTag?: string;
  serverId?: string;
  serviceId?: string;
  affectedService?: string;
  createdAt: string;
  updatedAt?: string;
  dueDate?: string;
  slaDeadline?: string;
  timeOpenHours?: number;
  firstResponseTimeMinutes?: number;
  resolutionTimeHours?: number;
  assignedDeptId?: string | null;
  assignedDept?: Department | null;
  supportGroupId?: string | null;
  supportGroupName?: string | null;
  assignedToUserId?: string | null;
  assignedAgentId?: string | null;
  assignedAgent?: User | null;
  authorId?: string;
  createdBy?: any;
  departmentId?: string | null;
  assignedById?: string | null;
  assignedAt?: string | null;
  claimedAt?: string | null;
  releasedAt?: string | null;
  releaseReason?: string | null;
  isFidelityTicket?: boolean;
  fidelityAgentId?: string | null;
  visibility?: 'INTERNAL' | 'CLIENT';
  csatRating?: number | null;
  csatComment?: string | null;
  csatSubmittedAt?: string | null;
  attachments?: Attachment[];
  auditLogs?: AuditLog[];
  workLogs?: WorkLog[];
}

export interface CsatFeedback {
  id: string;
  ticketId: number;
  ticketKey: string;
  organizationId?: string | null;
  departmentId?: string | null;
  agentId?: string | null;
  submittedById: string;
  submittedByName: string;
  rating: number;
  comment: string;
  tags: string[];
  reopened?: boolean;
  reopenReason?: string | null;
  createdAt: string;
}

export interface CsatSummary {
  totalResponses: number;
  averageScore: number;
  satisfiedPercentage: number;
  reopenCount: number;
  distribution: Record<number, number>;
  byDepartment: Array<{ departmentId: string; departmentName: string; count: number; averageScore: number }>;
  byAgent: Array<{ agentId: string; agentName: string; count: number; averageScore: number }>;
  dissatisfiedCases: CsatFeedback[];
}

export interface DepartmentHealth {
  departmentId: string;
  departmentName: string;
  type: string;
  slaHours: number;
  totalTickets: number;
  openTickets: number;
  unassignedTickets: number;
  inProgressTickets: number;
  resolvedTickets: number;
  criticalTickets: number;
  overdueTickets: number;
  slaComplianceRate: number;
  avgResolutionHours: number;
  activeAgentsCount: number;
  healthStatus: 'HEALTHY' | 'WARNING' | 'CRITICAL';
}

export interface KpiMetric {
  title: string;
  current: number | string;
  previous: number | string;
  delta: number | string;
  percentChange: number;
  trend: 'up' | 'down' | 'neutral';
  isGoodTrend: boolean;
  definition: string;
  filterKey?: string;
  filterValue?: string;
  suffix?: string;
}

export interface DashboardAnalytics {
  kpis: {
    openTickets: KpiMetric;
    criticalOpen: KpiMetric;
    slaComplianceRate: KpiMetric;
    slaBreached: KpiMetric;
    unassignedTickets: KpiMetric;
    resolvedToday: KpiMetric;
    avgFirstResponseTime: KpiMetric;
    avgResolutionTime: KpiMetric;
    createdToday: KpiMetric;
    waitingCustomer: KpiMetric;
    activeAgents: KpiMetric;
    overdueTickets: KpiMetric;
  };
  statusDistribution: Array<{
    status: TicketStatus;
    label: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  volumeOverTime: Array<{
    period: string;
    created: number;
    resolved: number;
    open: number;
  }>;
  slaPerformance: {
    withinSlaCount: number;
    approachingDeadlineCount: number;
    breachedCount: number;
    complianceRate: number;
    trends: Array<{ period: string; compliance: number; breached: number }>;
  };
  technicianWorkload: Array<{
    id: string;
    name: string;
    avatarUrl?: string;
    role: string;
    supportGroup: string;
    openTickets: number;
    criticalTickets: number;
    resolvedTickets: number;
    overdueTickets: number;
    avgResolutionHours: number;
    slaCompliance: number;
    availability: AgentAvailability;
    workloadPercentage: number;
    workloadLimit?: number;
  }>;
  categoriesByDepartment: Array<{
    department: string;
    categories: Array<{ category: string; count: number; percentage: number }>;
  }>;
  priorityByDepartment: Array<{
    department: string;
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
  }>;
  recentActivityFeed: Array<{
    id: string;
    type: 'TICKET_UPDATE' | 'STATUS_CHANGE' | 'ASSIGNMENT' | 'ESCALATION' | 'RESOLVED' | 'NEW_TICKET';
    message: string;
    ticketKey: string;
    ticketId: number | string;
    user: string;
    timestamp: string;
    priority?: TicketPriority;
    status?: TicketStatus;
  }>;
  agingTickets?: {
    under24h: number;
    days1to3: number;
    days3to7: number;
    over7d: number;
  };
  escalationRate?: number;
  escalatedCount?: number;
  csatSummary?: {
    avgScore: number;
    totalResponses: number;
    satisfactionRate: number;
  };
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  amount: number;
  currency?: 'DZD' | 'USD' | 'EUR';
  status: 'PENDING' | 'PAID' | 'OVERDUE';
  dueDate: string;
  clientId: string;
  client?: {
    id: string;
    email: string;
    fullName?: string;
    phone?: string;
  };
  organizationName?: string;
  payments?: Payment[];
  createdAt: string;
}

export interface Payment {
  id: string;
  invoiceId: string;
  amount: number;
  method: 'CASH' | 'BANK_TRANSFER' | 'CCP' | 'BARIDIMOB' | 'CHECK';
  proofImage?: string | null;
  paidAt?: string | null;
  createdAt: string;
}
