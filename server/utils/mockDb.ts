import bcrypt from 'bcryptjs';

// In-Memory Database Store for ITBOX Support Pro
export interface MockDepartment {
  id: string;
  name: string;
  type: string;
  slaHours: number;
  isActive: boolean;
}

export interface MockUser {
  id: string;
  email: string;
  passwordHash: string;
  role: string;
  fullName: string | null;
  phone?: string;
  organizationId?: string | null;
  departmentId?: string | null;
  defaultDeptId?: string | null;
  managerId?: string | null;
  jobTitle?: string;
  supportGroups?: string[];
  skills?: string[];
  availability?: 'ONLINE' | 'BUSY' | 'AWAY' | 'OFFLINE';
  workloadPercentage?: number;
  assignedOpenCount?: number;
  resolvedTodayCount?: number;
  avgResolutionTimeHours?: number;
  slaCompliance?: number;
  agentLevel?: 1 | 2 | 3;
  workloadLimit?: number;
  allowedActions?: string[];
  isClientFidelity?: boolean;
  fidelityOrgId?: string | null;
  fidelityRating?: number | null;
  isActive: boolean;
  isBlocked: boolean;
  lastLoginAt?: string | null;
}

export interface MockAccessLog {
  id: string;
  correlationId?: string;
  userId?: string;
  userEmail?: string;
  userRole?: string;
  resource: string;
  action: string;
  status: 'ALLOWED' | 'DENIED';
  ipAddress?: string;
  targetId?: string;
  reason?: string;
  timestamp: string;
}

export interface MockAssignment {
  id: string;
  ticketId: number | string;
  assignedToUserId: string;
  assignedByUserId: string;
  previousAssignedToUserId?: string | null;
  departmentId?: string | null;
  assignedAt: string;
  reason?: string;
}

export interface MockClientAgentLink {
  id: string;
  organizationId: string;
  agentId: string;
  assignedAt: string;
  assignedById: string;
  notes?: string;
  isPrimary?: boolean;
}


export interface MockOrganization {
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
  createdAt: Date;
}

export interface MockAsset {
  id: string;
  assetTag: string;
  name: string;
  type: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  hostname?: string;
  ipAddress?: string;
  macAddress?: string;
  organizationId: string;
  location: string;
  assignedUser?: string;
  status: 'OPERATIONAL' | 'DEGRADED' | 'MAINTENANCE' | 'OFFLINE' | 'RETIRED';
  healthScore: number;
  warrantyExpiry?: string;
  purchaseDate?: string;
  notes?: string;
}

export interface MockWorkOrder {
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

export interface MockCallRecord {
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

export interface MockContract {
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

export interface MockAutomationRule {
  id: string;
  name: string;
  trigger: 'TICKET_CREATED' | 'TICKET_UPDATED' | 'SLA_WARNING' | 'STATUS_CHANGED';
  conditionSummary: string;
  actionSummary: string;
  isActive: boolean;
  executionCount: number;
}

export interface MockTicket {
  id: number;
  ticketKey: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  createdById: string;
  organizationId?: string;
  organizationName?: string;
  assetId?: string;
  category?: string;
  departmentId?: string | null;
  assignedDeptId: string | null;
  assignedToUserId: string | null;
  assignedAgentId?: string | null;
  assignedById?: string | null;
  assignedAt?: string | null;
  claimedAt?: string | null;
  releasedAt?: string | null;
  releaseReason?: string | null;
  isFidelityTicket?: boolean;
  fidelityAgentId?: string | null;
  visibility?: 'INTERNAL' | 'CLIENT';
  departmentChosenByUser: string | null;
  createdAt: Date;
  completedAt: Date | null;
  otAssetTag: string | null;
  slaStatus?: string;
  slaDeadline?: string;
  dueDate?: string;
  workLogs?: any[];
  csatRating?: number | null;
  csatComment?: string | null;
  csatSubmittedAt?: string | null;
}

export interface MockCsatFeedback {
  id: string;
  ticketId: number;
  ticketKey: string;
  organizationId: string | null;
  departmentId: string | null;
  agentId: string | null;
  submittedById: string;
  submittedByName: string;
  rating: number; // 1 to 5
  comment: string;
  tags: string[];
  reopened: boolean;
  reopenReason?: string | null;
  createdAt: string;
}

export interface MockTicketMessage {
  id: string;
  ticketId: number;
  senderId: string;
  body: string;
  attachments: string | null;
  isInternal: boolean;
  createdAt: Date;
}

export interface MockAttachment {
  id: string;
  ticketId: number;
  fileName: string;
  storagePath: string;
  uploadedBy: string;
  createdAt: Date;
}

export interface MockAuditLog {
  id: number;
  correlationId?: string;
  ticketId: number;
  action: string;
  oldValue: string | null;
  newValue: string | null;
  performedBy: string;
  timestamp: Date;
}

export interface MockInvoice {
  id: string;
  invoiceNumber: string;
  amount: number;
  currency: 'DZD' | 'USD' | 'EUR';
  status: string;
  dueDate: Date;
  clientId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockPayment {
  id: string;
  invoiceId: string;
  amount: number;
  method: string;
  proofImage: string | null;
  paidAt: Date | null;
  createdAt: Date;
}

// Passwords
const defaultPasswordHash = bcrypt.hashSync('admin123', 10);
const clientPasswordHash = bcrypt.hashSync('client123', 10);
const superAdminPasswordHash = bcrypt.hashSync('super_admin123', 10);
const financePasswordHash = bcrypt.hashSync('finance123', 10);
const deptManagerPasswordHash = bcrypt.hashSync('dept_manager123', 10);
const agentL3PasswordHash = bcrypt.hashSync('agent_l3123', 10);
const agentL2PasswordHash = bcrypt.hashSync('agent_l2123', 10);
const agentL1PasswordHash = bcrypt.hashSync('agent_l1123', 10);
const fieldTechPasswordHash = bcrypt.hashSync('field_tech123', 10);
const clientAdminPasswordHash = bcrypt.hashSync('client_admin123', 10);
const clientUserPasswordHash = bcrypt.hashSync('client_user123', 10);
const telephonyPasswordHash = bcrypt.hashSync('telephony_operator123', 10);
const auditorPasswordHash = bcrypt.hashSync('auditor123', 10);
const apiServicePasswordHash = bcrypt.hashSync('api_service123', 10);

export const accessLogs: MockAccessLog[] = [];
export const assignments: MockAssignment[] = [];
export const csatFeedbacks: MockCsatFeedback[] = [
  {
    id: 'csat-1',
    ticketId: 3,
    ticketKey: 'TKT-2026-0003',
    organizationId: 'org-3',
    departmentId: 'dept-network',
    agentId: 'user-agent-l2',
    submittedById: 'user-client-1',
    submittedByName: 'Tarek Benali',
    rating: 5,
    comment: 'Exceptional turnaround isolating the Catalyst switch CRC fault without downtime.',
    tags: ['Fast Response', 'Clear Communication', 'Root Cause Fixed'],
    reopened: false,
    createdAt: new Date(Date.now() - 3600000 * 1.5).toISOString(),
  },
  {
    id: 'csat-2',
    ticketId: 6,
    ticketKey: 'TKT-2026-0006',
    organizationId: 'org-1',
    departmentId: 'dept-network',
    agentId: 'user-agent-l3',
    submittedById: 'user-client-1',
    submittedByName: 'Karim Bouzid',
    rating: 5,
    comment: 'Veeam immutable backup integrity verification report was detailed and thorough.',
    tags: ['Thorough Verification', 'Proactive'],
    reopened: false,
    createdAt: new Date(Date.now() - 86400000 * 0.9).toISOString(),
  },
  {
    id: 'csat-3',
    ticketId: 2,
    ticketKey: 'TKT-2026-0002',
    organizationId: 'org-2',
    departmentId: 'dept-network',
    agentId: 'user-agent-l2',
    submittedById: 'user-client-2',
    submittedByName: 'Dr. Amina Mansouri',
    rating: 4,
    comment: 'PACS workstation VLAN routing restored quickly after site check.',
    tags: ['Field Support', 'Helpful'],
    reopened: false,
    createdAt: new Date(Date.now() - 86400000 * 1.8).toISOString(),
  },
];
export const clientAgentLinks: MockClientAgentLink[] = [
  {
    id: 'cal-1',
    organizationId: 'org-1',
    agentId: 'user-agent-l2',
    assignedAt: new Date().toISOString(),
    assignedById: 'user-admin-1',
    notes: 'Primary assigned technical lead for Atlas Logistics',
  },
];

// Organizations Data
export const organizations: MockOrganization[] = [
  {
    id: 'org-1',
    name: 'SARL Atlas Logistics & Cold Chain',
    customerRef: 'CUST-ALG-0101',
    industry: 'Logistics & Supply Chain',
    address: 'Zone Industrielle Oued Smar, Lot 14',
    city: 'Algiers',
    country: 'Algeria',
    primaryContact: 'Karim Bouzid',
    email: 'k.bouzid@atlas-logistics.dz',
    phone: '+213 23 85 41 20',
    whatsapp: '+213 550 12 34 56',
    billingCurrency: 'DZD',
    status: 'ACTIVE',
    slaTier: 'PLATINUM',
    notes: '24/7 mission critical cold chain monitoring and redundant firewall cluster.',
    createdAt: new Date('2025-01-15'),
  },
  {
    id: 'org-2',
    name: 'Clinique Internationale El Chifa',
    customerRef: 'CUST-ALG-0204',
    industry: 'Healthcare & Medical Devices',
    address: '12 Boulevard des Martyrs',
    city: 'Oran',
    country: 'Algeria',
    primaryContact: 'Dr. Amina Mansouri',
    email: 'a.mansouri@elchifa-clinic.dz',
    phone: '+213 41 33 22 11',
    whatsapp: '+213 661 78 90 12',
    billingCurrency: 'DZD',
    status: 'ACTIVE',
    slaTier: 'GOLD',
    notes: 'PACS medical imaging network & patient data security compliance.',
    createdAt: new Date('2025-03-10'),
  },
  {
    id: 'org-3',
    name: 'Numidia Digital Banking Corp',
    customerRef: 'CUST-ALG-0319',
    industry: 'Financial Services & Fintech',
    address: 'Tour ABC Bab Ezzouar, 8ème étage',
    city: 'Algiers',
    country: 'Algeria',
    primaryContact: 'Youcef Benali',
    email: 'y.benali@numidia-fintech.dz',
    phone: '+213 21 24 55 60',
    whatsapp: '+213 770 99 88 77',
    billingCurrency: 'DZD',
    status: 'ACTIVE',
    slaTier: 'PLATINUM',
    notes: 'Strict PCI-DSS compliance, IPSEC VPN tunnels, real-time intrusion prevention.',
    createdAt: new Date('2025-05-01'),
  },
];

// IT & OT Assets (CMDB)
export const assets: MockAsset[] = [
  {
    id: 'asset-1',
    assetTag: 'ITB-FW-001',
    name: 'Primary Perimeter Firewall Cluster',
    type: 'FIREWALL',
    manufacturer: 'Fortinet',
    model: 'FortiGate 100F HA',
    serialNumber: 'FG100FTK23004812',
    hostname: 'fw-core-01.atlas.dz',
    ipAddress: '192.168.1.1',
    macAddress: '70:4C:A5:11:22:33',
    organizationId: 'org-1',
    location: 'Server Room Rack A1',
    assignedUser: 'Network Team',
    status: 'OPERATIONAL',
    healthScore: 98,
    warrantyExpiry: '2028-06-30',
    purchaseDate: '2024-06-01',
    notes: 'Configured with dual WAN failover (Algerie Telecom + Ooredoo Business)',
  },
  {
    id: 'asset-2',
    assetTag: 'ITB-SRV-002',
    name: 'Virtualization & Database Host',
    type: 'SERVER',
    manufacturer: 'Dell Technologies',
    model: 'PowerEdge R750 (2x Xeon Gold, 128GB RAM)',
    serialNumber: 'DELL-PE-8849201',
    hostname: 'srv-pacs-esxi01.elchifa.dz',
    ipAddress: '10.10.20.15',
    macAddress: 'F8:BC:12:44:89:AB',
    organizationId: 'org-2',
    location: 'Main Medical Center Datacenter',
    assignedUser: 'IT Operations',
    status: 'OPERATIONAL',
    healthScore: 92,
    warrantyExpiry: '2027-12-31',
    purchaseDate: '2023-12-15',
    notes: 'RAID 10 SSD configuration with ProSupport Plus',
  },
  {
    id: 'asset-3',
    assetTag: 'ITB-SW-003',
    name: 'Core Distribution Industrial Switch',
    type: 'SWITCH',
    manufacturer: 'Cisco Systems',
    model: 'Catalyst 9300 48-Port PoE+',
    serialNumber: 'FOC2438L07P',
    hostname: 'sw-core-floor2.numidia.dz',
    ipAddress: '172.16.0.2',
    macAddress: '00:A3:D1:55:66:77',
    organizationId: 'org-3',
    location: 'Building B Telecom Closet',
    assignedUser: 'Infra Lead',
    status: 'DEGRADED',
    healthScore: 68,
    warrantyExpiry: '2026-11-20',
    purchaseDate: '2023-11-01',
    notes: 'Port 14 packet drop alerts detected in last diagnostic sweep',
  },
  {
    id: 'asset-4',
    assetTag: 'ITB-CCTV-004',
    name: 'Warehouse Security NVR & CCTV Hub',
    type: 'CCTV',
    manufacturer: 'Hikvision',
    model: 'DS-9664NI-I8 64-Channel 4K NVR',
    serialNumber: 'HK-NVR-2024-9912',
    hostname: 'nvr-storage-bay.atlas.dz',
    ipAddress: '192.168.30.10',
    macAddress: 'BC:54:51:77:88:99',
    organizationId: 'org-1',
    location: 'Security Control Room',
    assignedUser: 'Security Supervisor',
    status: 'OPERATIONAL',
    healthScore: 100,
    warrantyExpiry: '2026-09-15',
    purchaseDate: '2024-02-10',
    notes: '64TB WD Purple storage array in RAID 6',
  },
];

// Field Service Work Orders
export const workOrders: MockWorkOrder[] = [
  {
    id: 'wo-1',
    orderNumber: 'WO-2026-0041',
    ticketId: 1,
    ticketKey: 'TKT-2026-0001',
    ticketTitle: 'SCADA PLC Communication Register Timeout on Assembly Line 2',
    organizationId: 'org-1',
    organizationName: 'SARL Atlas Logistics & Cold Chain',
    siteAddress: 'Zone Industrielle Oued Smar, Lot 14, Algiers',
    contactName: 'Karim Bouzid',
    contactPhone: '+213 550 12 34 56',
    technicianId: 'user-tech-1',
    technicianName: 'Farid Mansouri (Senior Field Tech)',
    scheduledDate: '2026-10-25',
    timeWindow: '09:00 - 12:00',
    status: 'SCHEDULED',
    purpose: 'On-site diagnostic of Siemens S7-1500 controller Profinet optical bus termination.',
    workPerformed: '',
    partsUsed: 'Spare industrial transceiver SFP+ 1G MM',
    billableHours: 3.5,
  },
  {
    id: 'wo-2',
    orderNumber: 'WO-2026-0038',
    ticketId: 2,
    ticketKey: 'TKT-2026-0002',
    ticketTitle: 'Factory Workstation VLAN Switch Isolation Failure',
    organizationId: 'org-2',
    organizationName: 'Clinique Internationale El Chifa',
    siteAddress: '12 Boulevard des Martyrs, Oran',
    contactName: 'Dr. Amina Mansouri',
    contactPhone: '+213 661 78 90 12',
    technicianId: 'user-tech-1',
    technicianName: 'Farid Mansouri (Senior Field Tech)',
    scheduledDate: '2026-10-23',
    timeWindow: '14:00 - 17:00',
    status: 'COMPLETED',
    purpose: 'Re-cabling shielded Cat6A drop and re-configuring trunk port on medical imaging subnet.',
    workPerformed: 'Replaced damaged RJ45 keystone jack, verified 1000Mbps link with Fluke network tester, successfully re-joined domain.',
    partsUsed: '1x Cat6A Keystone Shielded, 2x Patch Cords 2m',
    checkInAt: '2026-10-23T14:15:00Z',
    checkOutAt: '2026-10-23T16:45:00Z',
    billableHours: 2.5,
    customerSignature: true,
  },
];

// Telephony Call Records
export const callRecords: MockCallRecord[] = [
  {
    id: 'call-1',
    callDate: new Date(Date.now() - 3600000 * 2).toISOString(),
    direction: 'INBOUND',
    contactName: 'Karim Bouzid',
    phoneNumber: '+213 550 12 34 56',
    organizationId: 'org-1',
    organizationName: 'SARL Atlas Logistics',
    ticketId: 1,
    ticketKey: 'TKT-2026-0001',
    durationSeconds: 245,
    outcome: 'FOLLOW_UP_REQUIRED',
    notes: 'Customer reported cold storage PLC register alarm during morning shift. Scheduled emergency field dispatch WO-2026-0041.',
    agentId: 'user-agent-1',
    agentName: 'Sarah Connor',
    followUpDate: '2026-10-25',
  },
  {
    id: 'call-2',
    callDate: new Date(Date.now() - 3600000 * 14).toISOString(),
    direction: 'OUTBOUND',
    contactName: 'Youcef Benali',
    phoneNumber: '+213 770 99 88 77',
    organizationId: 'org-3',
    organizationName: 'Numidia Digital Banking Corp',
    durationSeconds: 180,
    outcome: 'RESOLVED',
    notes: 'Routine monthly SLA review call. Confirmed 99.98% firewall uptime and reviewed scheduled firmware patching window.',
    agentId: 'user-admin-1',
    agentName: 'System Administrator',
  },
  {
    id: 'call-3',
    callDate: new Date(Date.now() - 3600000 * 36).toISOString(),
    direction: 'INBOUND',
    contactName: 'Dr. Amina Mansouri',
    phoneNumber: '+213 661 78 90 12',
    organizationId: 'org-2',
    organizationName: 'Clinique El Chifa',
    ticketId: 2,
    ticketKey: 'TKT-2026-0002',
    durationSeconds: 310,
    outcome: 'RESOLVED',
    notes: 'Followed up after technician on-site visit. PACS imaging workstation connection tested and working reliably.',
    agentId: 'user-agent-1',
    agentName: 'Sarah Connor',
  },
];

// Service Contracts
export const contracts: MockContract[] = [
  {
    id: 'cnt-1',
    contractNumber: 'ITB-CTR-2025-01',
    organizationId: 'org-1',
    organizationName: 'SARL Atlas Logistics & Cold Chain',
    planName: 'Enterprise 24/7 Managed IT & OT Infrastructure',
    slaTier: 'PLATINUM',
    monthlyHours: 40,
    usedHoursThisMonth: 18.5,
    monthlyFee: 185000,
    currency: 'DZD',
    startDate: '2025-01-01',
    renewalDate: '2026-12-31',
    status: 'ACTIVE',
    features: ['1-Hour Critical SLA', 'On-Site Field Dispatch Included', '24/7 Remote Monitoring', 'Quarterly Cybersecurity Audit', 'Firewall HA Clustering'],
  },
  {
    id: 'cnt-2',
    contractNumber: 'ITB-CTR-2025-02',
    organizationId: 'org-2',
    organizationName: 'Clinique Internationale El Chifa',
    planName: 'Healthcare Pro IT Maintenance & PACS Security',
    slaTier: 'GOLD',
    monthlyHours: 25,
    usedHoursThisMonth: 12.0,
    monthlyFee: 120000,
    currency: 'DZD',
    startDate: '2025-03-01',
    renewalDate: '2027-02-28',
    status: 'ACTIVE',
    features: ['4-Hour SLA', 'Daily Cloud Backup Verification', 'Workstation Maintenance', 'Medical Network Segregation'],
  },
  {
    id: 'cnt-3',
    contractNumber: 'ITB-CTR-2025-03',
    organizationId: 'org-3',
    organizationName: 'Numidia Digital Banking Corp',
    planName: 'Financial High-Availability & Cyber Defense SLA',
    slaTier: 'PLATINUM',
    monthlyHours: 60,
    usedHoursThisMonth: 24.5,
    monthlyFee: 320000,
    currency: 'DZD',
    startDate: '2025-05-01',
    renewalDate: '2026-05-01',
    status: 'RENEWAL_DUE',
    features: ['15-Min Critical First Response', 'Dedicated Network Engineer', 'Zero-Trust DMZ Architecture', 'PCI-DSS Compliance Audits'],
  },
];

// Automation Rules
export const automationRules: MockAutomationRule[] = [
  {
    id: 'auto-1',
    name: 'Critical Incident Instant Escalation',
    trigger: 'TICKET_CREATED',
    conditionSummary: 'Priority == CRITICAL OR Affected Asset == Core Infrastructure',
    actionSummary: 'Assign to Tier 3 Engineers, Page Support Manager via SMS, Set SLA target to 60 minutes',
    isActive: true,
    executionCount: 42,
  },
  {
    id: 'auto-2',
    name: 'SLA Warning at 75% Elapsed Time',
    trigger: 'SLA_WARNING',
    conditionSummary: 'Elapsed Time >= 75% of Department SLA Hours AND Status is OPEN',
    actionSummary: 'Send in-app urgent notification to Assigned Agent and escalate visual indicator to Amber',
    isActive: true,
    executionCount: 118,
  },
  {
    id: 'auto-3',
    name: 'VIP Client Route to Senior Helpdesk',
    trigger: 'TICKET_CREATED',
    conditionSummary: 'Customer Organization SLA Tier == PLATINUM',
    actionSummary: 'Route ticket immediately to Senior Helpdesk queue with VIP priority flag',
    isActive: true,
    executionCount: 89,
  },
];

// Departments
const departments: MockDepartment[] = [
  { id: 'dept-network', name: 'Network Engineering & Telecom', type: 'IT', slaHours: 4, isActive: true },
  { id: 'dept-cybersec', name: 'Cybersecurity & DMZ Infrastructure', type: 'IT', slaHours: 2, isActive: true },
  { id: 'dept-fieldtech', name: 'Field Service & Hardware Maintenance', type: 'IT', slaHours: 8, isActive: true },
  { id: 'dept-ot-sec', name: 'Industrial OT & SCADA Automation', type: 'OT', slaHours: 4, isActive: true },
  { id: 'dept-general', name: 'General Helpdesk & Tier 1 Support', type: 'IT', slaHours: 12, isActive: true },
];

// Users
// Users (12 Distinct Enterprise Roles + Cross-Isolation Seed Users)
export const users: MockUser[] = [
  // 1. SUPER_ADMIN
  {
    id: 'user-super-admin',
    email: 'superadmin@itbox.pro',
    passwordHash: superAdminPasswordHash,
    role: 'SUPER_ADMIN',
    fullName: 'Alex Morgan',
    jobTitle: 'Chief Technology Officer & Super Admin',
    phone: '+213 23 85 00 00',
    defaultDeptId: 'dept-general',
    departmentId: 'dept-general',
    supportGroups: ['Executive Operations', 'Architecture Board'],
    skills: ['Architecture', 'Disaster Recovery', 'Security', 'Enterprise Governance'],
    availability: 'ONLINE',
    workloadPercentage: 50,
    assignedOpenCount: 4,
    resolvedTodayCount: 15,
    avgResolutionTimeHours: 1.5,
    slaCompliance: 100,
    isActive: true,
    isBlocked: false,
  },
  // 2. ADMIN
  {
    id: 'user-admin-1',
    email: 'admin@example.com',
    passwordHash: defaultPasswordHash,
    role: 'ADMIN',
    fullName: 'Sarah Chen',
    jobTitle: 'IT Operations Administrator',
    phone: '+213 23 85 00 01',
    defaultDeptId: 'dept-general',
    departmentId: 'dept-general',
    supportGroups: ['Helpdesk L1', 'Management / Escalation'],
    skills: ['ITSM Administration', 'User Management', 'Escalations'],
    availability: 'ONLINE',
    workloadPercentage: 78,
    assignedOpenCount: 12,
    resolvedTodayCount: 32,
    avgResolutionTimeHours: 3.2,
    slaCompliance: 98,
    isActive: true,
    isBlocked: false,
  },
  // 3. FINANCE
  {
    id: 'user-finance-1',
    email: 'finance@itbox.pro',
    passwordHash: financePasswordHash,
    role: 'FINANCE',
    fullName: 'Nadia Benali',
    jobTitle: 'Chief Financial Officer & Billing Lead',
    phone: '+213 21 24 55 90',
    defaultDeptId: null,
    departmentId: null,
    supportGroups: ['Finance & Accounting'],
    skills: ['Billing', 'Invoicing', 'Contract Analytics', 'Financial Audit'],
    availability: 'ONLINE',
    workloadPercentage: 45,
    assignedOpenCount: 0,
    resolvedTodayCount: 10,
    avgResolutionTimeHours: 2.0,
    slaCompliance: 99,
    isActive: true,
    isBlocked: false,
  },
  // 4. DEPT_MANAGER (Network Engineering)
  {
    id: 'user-mgr-network',
    email: 'manager@itbox.pro',
    passwordHash: deptManagerPasswordHash,
    role: 'DEPT_MANAGER',
    fullName: 'Tarek Meziane',
    jobTitle: 'Network Engineering Department Manager',
    phone: '+213 550 11 22 33',
    defaultDeptId: 'dept-network',
    departmentId: 'dept-network',
    supportGroups: ['Network Operations (NOC)'],
    skills: ['Network Architecture', 'Team Leadership', 'SLA Management'],
    availability: 'ONLINE',
    workloadPercentage: 65,
    assignedOpenCount: 7,
    resolvedTodayCount: 16,
    avgResolutionTimeHours: 3.0,
    slaCompliance: 97,
    isActive: true,
    isBlocked: false,
  },
  // Department Manager for Cybersecurity (to test cross-dept isolation)
  {
    id: 'user-mgr-cyber',
    email: 'manager-cyber@itbox.pro',
    passwordHash: deptManagerPasswordHash,
    role: 'DEPT_MANAGER',
    fullName: 'Rachid Hadj',
    jobTitle: 'Cybersecurity SOC Manager',
    phone: '+213 550 11 22 44',
    defaultDeptId: 'dept-cybersec',
    departmentId: 'dept-cybersec',
    supportGroups: ['Cybersecurity / SOC'],
    skills: ['SOC Leadership', 'Incident Response', 'Threat Hunting'],
    availability: 'ONLINE',
    workloadPercentage: 60,
    assignedOpenCount: 5,
    resolvedTodayCount: 14,
    avgResolutionTimeHours: 2.8,
    slaCompliance: 98,
    isActive: true,
    isBlocked: false,
  },
  // 5. AGENT_L3 (Network Dept - Tier 3 Architect)
  {
    id: 'user-agent-l3',
    email: 'agent-l3@itbox.pro',
    passwordHash: agentL3PasswordHash,
    role: 'AGENT_L3',
    agentLevel: 3,
    fullName: 'Karim Ziani',
    jobTitle: 'Principal Systems & Escalation Architect (Tier 3)',
    phone: '+213 550 77 88 99',
    defaultDeptId: 'dept-network',
    departmentId: 'dept-network',
    supportGroups: ['Architecture & Tier 3 Escalation', 'Network Operations (NOC)'],
    skills: ['BGP Core', 'Disaster Recovery', 'Root Cause Analysis', 'HA Failover'],
    availability: 'ONLINE',
    workloadPercentage: 55,
    assignedOpenCount: 2,
    resolvedTodayCount: 18,
    avgResolutionTimeHours: 2.1,
    slaCompliance: 100,
    isActive: true,
    isBlocked: false,
  },
  // 5b. AGENT_L2 (Network Dept - Dedicated Client Fidelity Lead)
  {
    id: 'user-agent-l2',
    email: 'agent-l2@itbox.pro',
    passwordHash: agentL2PasswordHash,
    role: 'AGENT_L2',
    agentLevel: 2,
    isClientFidelity: true,
    fidelityOrgId: 'org-1',
    fidelityRating: 98,
    fullName: 'James Wilson',
    jobTitle: 'Lead Senior Network Engineer (Tier 2)',
    phone: '+213 550 55 55 66',
    defaultDeptId: 'dept-network',
    departmentId: 'dept-network',
    supportGroups: ['Network Operations (NOC)'],
    skills: ['Cisco Catalyst', 'BGP/OSPF', 'FortiGate', 'Wi-Fi 6'],
    availability: 'ONLINE',
    workloadPercentage: 70,
    assignedOpenCount: 6,
    resolvedTodayCount: 21,
    avgResolutionTimeHours: 3.5,
    slaCompliance: 99,
    isActive: true,
    isBlocked: false,
  },
  // 5c. CYBERSECURITY AGENT L2 (Cybersecurity Dept - Senior SOC)
  {
    id: 'user-cyber-l2',
    email: 'cyber-l2@itbox.pro',
    passwordHash: agentL2PasswordHash,
    role: 'AGENT_L2',
    agentLevel: 2,
    fullName: 'Amine Zerrouki',
    jobTitle: 'Senior Cybersecurity & SOC Engineer (Tier 2)',
    phone: '+213 550 44 33 22',
    defaultDeptId: 'dept-cybersec',
    departmentId: 'dept-cybersec',
    supportGroups: ['Cybersecurity / SOC'],
    skills: ['SIEM / SOAR', 'Incident Response', 'Threat Hunting', 'Firewall IPS'],
    availability: 'ONLINE',
    workloadPercentage: 65,
    assignedOpenCount: 4,
    resolvedTodayCount: 19,
    avgResolutionTimeHours: 2.9,
    slaCompliance: 99,
    isActive: true,
    isBlocked: false,
  },
  // 5d. CYBERSECURITY AGENT L1 (Cybersecurity Dept - Junior SOC Analyst)
  {
    id: 'user-cyber-l1',
    email: 'cyber-l1@itbox.pro',
    passwordHash: agentL1PasswordHash,
    role: 'AGENT_L1',
    agentLevel: 1,
    fullName: 'Yassine Brahimi',
    jobTitle: 'Junior SOC Threat Analyst (Tier 1)',
    phone: '+213 550 33 22 11',
    defaultDeptId: 'dept-cybersec',
    departmentId: 'dept-cybersec',
    supportGroups: ['Cybersecurity / SOC'],
    skills: ['Alert Triage', 'Log Inspection', 'Phishing Analysis'],
    availability: 'ONLINE',
    workloadPercentage: 40,
    assignedOpenCount: 2,
    resolvedTodayCount: 12,
    avgResolutionTimeHours: 4.8,
    slaCompliance: 95,
    isActive: true,
    isBlocked: false,
  },
  // Legacy alias: agent@example.com (mapped to AGENT_L2)
  {
    id: 'user-agent-1',
    email: 'agent@example.com',
    passwordHash: defaultPasswordHash,
    role: 'AGENT_L2',
    agentLevel: 2,
    fullName: 'Sarah Connor',
    jobTitle: 'Senior Support Engineer (L2 Lead)',
    phone: '+213 550 99 11 22',
    defaultDeptId: 'dept-ot-sec',
    departmentId: 'dept-ot-sec',
    supportGroups: ['Technical Support L2', 'Infrastructure & Virtualization'],
    skills: ['Linux', 'Windows Server', 'VPN', 'Active Directory'],
    availability: 'ONLINE',
    workloadPercentage: 62,
    assignedOpenCount: 8,
    resolvedTodayCount: 24,
    avgResolutionTimeHours: 4.1,
    slaCompliance: 96,
    isActive: true,
    isBlocked: false,
  },
  // 6. AGENT_L1 (Network Dept)
  {
    id: 'user-agent-l1',
    email: 'agent-l1@itbox.pro',
    passwordHash: agentL1PasswordHash,
    role: 'AGENT_L1',
    agentLevel: 1,
    fullName: 'David Kim',
    jobTitle: 'Junior Network Analyst (Tier 1)',
    phone: '+213 550 66 44 55',
    defaultDeptId: 'dept-network',
    departmentId: 'dept-network',
    supportGroups: ['Helpdesk L1'],
    skills: ['Helpdesk Triage', 'Basic Routing', 'Cable Testing'],
    availability: 'ONLINE',
    workloadPercentage: 35,
    assignedOpenCount: 3,
    resolvedTodayCount: 14,
    avgResolutionTimeHours: 6.3,
    slaCompliance: 92,
    isActive: true,
    isBlocked: false,
  },
  // 7. FIELD_TECH
  {
    id: 'user-tech-1',
    email: 'tech@example.com',
    passwordHash: fieldTechPasswordHash,
    role: 'FIELD_TECH',
    fullName: 'Farid Mansouri',
    jobTitle: 'Lead Field Service Technician',
    phone: '+213 661 22 33 44',
    defaultDeptId: 'dept-fieldtech',
    departmentId: 'dept-fieldtech',
    supportGroups: ['Field Service & Hardware'],
    skills: ['Fiber Splicing', 'Rack Installation', 'Electrical / UPS'],
    availability: 'BUSY',
    workloadPercentage: 80,
    assignedOpenCount: 5,
    resolvedTodayCount: 12,
    avgResolutionTimeHours: 4.8,
    slaCompliance: 93,
    isActive: true,
    isBlocked: false,
  },
  // 8. CLIENT_ADMIN (Org 1: Atlas Logistics)
  {
    id: 'user-client-1',
    email: 'client@example.com',
    passwordHash: clientAdminPasswordHash,
    role: 'CLIENT_ADMIN',
    fullName: 'Karim Bouzid',
    jobTitle: 'Logistics Director & IT Coordinator',
    phone: '+213 550 12 34 56',
    organizationId: 'org-1',
    defaultDeptId: null,
    departmentId: null,
    isActive: true,
    isBlocked: false,
  },
  // 9. CLIENT_USER (Org 1: Atlas Logistics employee)
  {
    id: 'user-client-user-1',
    email: 'client-user@itbox.pro',
    passwordHash: clientUserPasswordHash,
    role: 'CLIENT_USER',
    fullName: 'Amine Slimani',
    jobTitle: 'Warehouse Supervisor',
    phone: '+213 550 12 34 88',
    organizationId: 'org-1',
    defaultDeptId: null,
    departmentId: null,
    isActive: true,
    isBlocked: false,
  },
  // Cross-tenant Client User in Org 2 (Clinique El Chifa)
  {
    id: 'user-client-2',
    email: 'client2@example.com',
    passwordHash: clientPasswordHash,
    role: 'CLIENT_ADMIN',
    fullName: 'Dr. Amina Mansouri',
    jobTitle: 'Medical Director',
    phone: '+213 41 33 22 11',
    organizationId: 'org-2',
    defaultDeptId: null,
    departmentId: null,
    isActive: true,
    isBlocked: false,
  },
  // 10. TELEPHONY_OPERATOR
  {
    id: 'user-telephony-1',
    email: 'telephony@itbox.pro',
    passwordHash: telephonyPasswordHash,
    role: 'TELEPHONY_OPERATOR',
    fullName: 'Yasmine Larbi',
    jobTitle: 'Call Center & Dispatch Operator',
    phone: '+213 21 00 11 22',
    defaultDeptId: 'dept-general',
    departmentId: 'dept-general',
    supportGroups: ['Telephony / Helpdesk Dispatch'],
    skills: ['Call Routing', 'Incident Intake', 'Priority Triaging'],
    availability: 'ONLINE',
    workloadPercentage: 50,
    assignedOpenCount: 2,
    resolvedTodayCount: 28,
    avgResolutionTimeHours: 1.2,
    slaCompliance: 99,
    isActive: true,
    isBlocked: false,
  },
  // 11. AUDITOR
  {
    id: 'user-auditor-1',
    email: 'auditor@itbox.pro',
    passwordHash: auditorPasswordHash,
    role: 'AUDITOR',
    fullName: 'Brahim Khelif',
    jobTitle: 'Independent Compliance Auditor (ISO 27001)',
    phone: '+213 21 99 88 77',
    defaultDeptId: null,
    departmentId: null,
    supportGroups: ['Compliance & Audit'],
    skills: ['Compliance Auditing', 'Log Inspection', 'Forensics'],
    availability: 'ONLINE',
    workloadPercentage: 20,
    assignedOpenCount: 0,
    resolvedTodayCount: 0,
    avgResolutionTimeHours: 0,
    slaCompliance: 100,
    isActive: true,
    isBlocked: false,
  },
  // 12. API_SERVICE
  {
    id: 'user-api-service',
    email: 'api-service@itbox.pro',
    passwordHash: apiServicePasswordHash,
    role: 'API_SERVICE',
    fullName: 'Machine Service Token (Prometheus/Zabbix Gateway)',
    phone: '+213 00 00 00 00',
    defaultDeptId: null,
    departmentId: null,
    skills: ['Telemetry', 'Webhook Integration'],
    isActive: true,
    isBlocked: false,
  },
];

let nextTicketId = 100;
const tickets: any[] = [
  {
    id: 1,
    ticketKey: 'TKT-2026-0001',
    title: 'SCADA PLC Communication Register Timeout on Assembly Line 2',
    description: '<p>Intermittent Modbus TCP/IP register polling dropouts occurring between primary PLC node and SCADA terminal. Asset tag: ITB-FW-001. Requires on-site verification.</p>',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    slaStatus: 'APPROACHING_DEADLINE',
    createdById: 'user-client-1',
    requesterName: 'Karim Bouzid',
    requesterEmail: 'k.bouzid@atlas-logistics.dz',
    organizationId: 'org-1',
    organizationName: 'SARL Atlas Logistics & Cold Chain',
    assetId: 'asset-1',
    category: 'Industrial OT & SCADA',
    assignedDeptId: 'dept-ot-sec',
    supportGroupId: 'grp-3',
    supportGroupName: 'Infrastructure & Virtualization',
    assignedToUserId: 'user-agent-1',
    createdAt: new Date(Date.now() - 3600000 * 3),
    slaDeadline: new Date(Date.now() + 3600000 * 1).toISOString(),
    dueDate: new Date(Date.now() + 3600000 * 2).toISOString(),
    completedAt: null,
    firstResponseTimeMinutes: 14,
    otAssetTag: 'ITB-FW-001',
    workLogs: [
      { id: 'wl-1', ticketId: 1, loggedBy: 'user-agent-1', loggedByName: 'Sarah Connor', hours: 2.0, note: 'Inspected network capture on port 502; scheduled field tech inspection.', loggedAt: new Date(Date.now() - 3600000 * 1).toISOString() }
    ],
  },
  {
    id: 2,
    ticketKey: 'TKT-2026-0002',
    title: 'Medical Imaging PACS Workstation VLAN Switch Isolation Failure',
    description: '<p>Engineering workstation cannot ping gateway switch after industrial perimeter maintenance. Required for patient imaging deployment.</p>',
    status: 'OPEN',
    priority: 'CRITICAL',
    slaStatus: 'WITHIN_SLA',
    createdById: 'user-client-1',
    requesterName: 'Dr. Amina Mansouri',
    requesterEmail: 'a.mansouri@elchifa-clinic.dz',
    organizationId: 'org-2',
    organizationName: 'Clinique Internationale El Chifa',
    assetId: 'asset-2',
    category: 'Network & Connectivity',
    assignedDeptId: 'dept-network',
    supportGroupId: 'grp-4',
    supportGroupName: 'Network Operations (NOC)',
    assignedToUserId: 'user-agent-wilson',
    createdAt: new Date(Date.now() - 3600000 * 1),
    slaDeadline: new Date(Date.now() + 3600000 * 3).toISOString(),
    dueDate: new Date(Date.now() + 3600000 * 4).toISOString(),
    completedAt: null,
    firstResponseTimeMinutes: 18,
    otAssetTag: 'ITB-SRV-002',
  },
  {
    id: 3,
    ticketKey: 'TKT-2026-0003',
    title: 'Core Switch Port CRC Error & Packet Dropping',
    description: '<p>Catalyst 9300 switch shows over 25,000 CRC frame errors on GigabitEthernet 1/0/14. High latency observed across financial transactions.</p>',
    status: 'RESOLVED',
    priority: 'HIGH',
    slaStatus: 'WITHIN_SLA',
    createdById: 'user-client-1',
    requesterName: 'Tarek Benali',
    requesterEmail: 't.benali@numidia.dz',
    organizationId: 'org-3',
    organizationName: 'Numidia Digital Banking Corp',
    assetId: 'asset-3',
    category: 'Network & Connectivity',
    assignedDeptId: 'dept-network',
    supportGroupId: 'grp-4',
    supportGroupName: 'Network Operations (NOC)',
    assignedToUserId: 'user-agent-wilson',
    createdAt: new Date(Date.now() - 3600000 * 24),
    completedAt: new Date(Date.now() - 3600000 * 2),
    slaDeadline: new Date(Date.now() - 3600000 * 20).toISOString(),
    firstResponseTimeMinutes: 12,
    resolutionTimeHours: 3.2,
    otAssetTag: 'ITB-SW-003',
  },
  {
    id: 4,
    ticketKey: 'TKT-2026-0004',
    title: 'GlobalProtect Multi-Factor VPN Tunnel Authentication Timeout',
    description: '<p>Remote physicians and radiologists receiving RADIUS authorization timeout when attempting to review critical emergency scans.</p>',
    status: 'ESCALATED',
    priority: 'CRITICAL',
    slaStatus: 'APPROACHING_DEADLINE',
    createdById: 'user-client-1',
    requesterName: 'Dr. Amina Mansouri',
    requesterEmail: 'a.mansouri@elchifa-clinic.dz',
    organizationId: 'org-2',
    organizationName: 'Clinique Internationale El Chifa',
    category: 'Cybersecurity & Access',
    assignedDeptId: 'dept-cybersec',
    supportGroupId: 'grp-5',
    supportGroupName: 'Cybersecurity & SOC',
    assignedToUserId: 'user-admin-1',
    createdAt: new Date(Date.now() - 3600000 * 2),
    slaDeadline: new Date(Date.now() + 3600000 * 1).toISOString(),
    firstResponseTimeMinutes: 8,
  },
  {
    id: 5,
    ticketKey: 'TKT-2026-0005',
    title: 'BaridiMob Payment Webhook API Signature Verification Drop',
    description: '<p>Customer billing module unable to finalize instant payment receipts due to HMAC signature mismatch on baridimob endpoint.</p>',
    status: 'ASSIGNED',
    priority: 'MEDIUM',
    slaStatus: 'WITHIN_SLA',
    createdById: 'user-client-1',
    requesterName: 'Tarek Benali',
    requesterEmail: 't.benali@numidia.dz',
    organizationId: 'org-3',
    organizationName: 'Numidia Digital Banking Corp',
    category: 'Applications & ERP',
    assignedDeptId: 'dept-general',
    supportGroupId: 'grp-6',
    supportGroupName: 'Applications & Enterprise ERP',
    assignedToUserId: 'user-agent-patel',
    createdAt: new Date(Date.now() - 3600000 * 5),
    slaDeadline: new Date(Date.now() + 3600000 * 7).toISOString(),
    firstResponseTimeMinutes: 22,
  },
  {
    id: 6,
    ticketKey: 'TKT-2026-0006',
    title: 'Offsite Veeam Immutable SAN Storage Replication Check',
    description: '<p>Automated backup job verification succeeded with 100% block integrity on secondary storage repository.</p>',
    status: 'CLOSED',
    priority: 'LOW',
    slaStatus: 'WITHIN_SLA',
    createdById: 'user-admin-1',
    requesterName: 'Alex Morgan',
    organizationId: 'org-1',
    organizationName: 'SARL Atlas Logistics & Cold Chain',
    category: 'Servers & Virtualization',
    assignedDeptId: 'dept-network',
    supportGroupId: 'grp-3',
    supportGroupName: 'Infrastructure & Virtualization',
    assignedToUserId: 'user-agent-kim',
    createdAt: new Date(Date.now() - 86400000 * 2),
    completedAt: new Date(Date.now() - 86400000 * 1),
    firstResponseTimeMinutes: 30,
    resolutionTimeHours: 1.5,
  },
  {
    id: 7,
    ticketKey: 'TKT-2026-0007',
    title: 'Cold Storage Temperature Sensor Polling Alarm in Bay 4',
    description: '<p>Refrigeration chiller temperature climbed above threshold 4.5°C. Immediate calibration of sensor node required.</p>',
    status: 'OPEN',
    priority: 'CRITICAL',
    slaStatus: 'BREACHED',
    createdById: 'user-client-1',
    requesterName: 'Karim Bouzid',
    requesterEmail: 'k.bouzid@atlas-logistics.dz',
    organizationId: 'org-1',
    organizationName: 'SARL Atlas Logistics & Cold Chain',
    category: 'Industrial OT & SCADA',
    assignedDeptId: 'dept-ot-sec',
    supportGroupId: 'grp-7',
    supportGroupName: 'Field Service & Hardware',
    assignedToUserId: 'user-tech-1',
    createdAt: new Date(Date.now() - 3600000 * 10),
    slaDeadline: new Date(Date.now() - 3600000 * 2).toISOString(),
    firstResponseTimeMinutes: 45,
  },
  {
    id: 8,
    ticketKey: 'TKT-2026-0008',
    title: 'Laptop Blue Screen (BSOD) on Windows 11 Accounting Workstation',
    description: '<p>Finance workstation crashed with error DPC_WATCHDOG_VIOLATION during monthly closing spreadsheet processing.</p>',
    status: 'PENDING_CUSTOMER',
    priority: 'MEDIUM',
    slaStatus: 'WITHIN_SLA',
    createdById: 'user-client-1',
    requesterName: 'Karim Bouzid',
    organizationId: 'org-1',
    organizationName: 'SARL Atlas Logistics & Cold Chain',
    category: 'Workstations & Devices',
    assignedDeptId: 'dept-general',
    supportGroupId: 'grp-1',
    supportGroupName: 'Helpdesk L1 (First Response)',
    assignedToUserId: 'user-agent-garcia',
    createdAt: new Date(Date.now() - 3600000 * 8),
    slaDeadline: new Date(Date.now() + 3600000 * 16).toISOString(),
    firstResponseTimeMinutes: 15,
  },
  {
    id: 9,
    ticketKey: 'TKT-2026-0009',
    title: 'SIP Trunk Registration Dropped on PBX Extension 402',
    description: '<p>Customer call center inbound phone line giving fast busy signal. SIP trunk authentication re-registration required.</p>',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    slaStatus: 'WITHIN_SLA',
    createdById: 'user-client-1',
    requesterName: 'Dr. Amina Mansouri',
    organizationId: 'org-2',
    organizationName: 'Clinique Internationale El Chifa',
    category: 'Telephony & VoIP',
    assignedDeptId: 'dept-network',
    supportGroupId: 'grp-4',
    supportGroupName: 'Network Operations (NOC)',
    assignedToUserId: 'user-agent-wilson',
    createdAt: new Date(Date.now() - 3600000 * 4),
    slaDeadline: new Date(Date.now() + 3600000 * 4).toISOString(),
    firstResponseTimeMinutes: 20,
  },
  {
    id: 10,
    ticketKey: 'TKT-2026-0010',
    title: 'New Laboratory Technician Active Directory & VPN Provisioning',
    description: '<p>Onboarding request for new lab technician. Requires PACS imaging read access and badge credentials.</p>',
    status: 'NEW',
    priority: 'LOW',
    slaStatus: 'WITHIN_SLA',
    createdById: 'user-client-1',
    requesterName: 'Dr. Amina Mansouri',
    organizationId: 'org-2',
    organizationName: 'Clinique Internationale El Chifa',
    category: 'Workstations & Devices',
    assignedDeptId: 'dept-general',
    supportGroupId: 'grp-1',
    supportGroupName: 'Helpdesk L1 (First Response)',
    assignedToUserId: null,
    createdAt: new Date(Date.now() - 3600000 * 1),
    slaDeadline: new Date(Date.now() + 3600000 * 23).toISOString(),
  },
  {
    id: 11,
    ticketKey: 'TKT-2026-0011',
    title: 'Office Printer Queue Jammed on 2nd Floor Floorplan Plotter',
    description: '<p>Plotter is offline with paper jam indicator. Technicians on-site needed to clear roller obstruction.</p>',
    status: 'NEW',
    priority: 'LOW',
    slaStatus: 'WITHIN_SLA',
    createdById: 'user-client-1',
    requesterName: 'Karim Bouzid',
    organizationId: 'org-1',
    organizationName: 'SARL Atlas Logistics & Cold Chain',
    category: 'Field Hardware & On-Site',
    assignedDeptId: 'dept-fieldtech',
    supportGroupId: 'grp-7',
    supportGroupName: 'Field Service & Hardware',
    assignedToUserId: null,
    createdAt: new Date(Date.now() - 3600000 * 2),
    slaDeadline: new Date(Date.now() + 3600000 * 10).toISOString(),
  },
  {
    id: 12,
    ticketKey: 'TKT-2026-0012',
    title: 'Cisco Catalyst Switch STP Topology Change Loop on Port 24',
    description: '<p>Spanning tree protocol detected redundant loop causing broadcast frame storm across VLAN 10.</p>',
    status: 'REOPENED',
    priority: 'HIGH',
    slaStatus: 'APPROACHING_DEADLINE',
    createdById: 'user-client-1',
    requesterName: 'Tarek Benali',
    organizationId: 'org-3',
    organizationName: 'Numidia Digital Banking Corp',
    category: 'Network & Connectivity',
    assignedDeptId: 'dept-network',
    supportGroupId: 'grp-4',
    supportGroupName: 'Network Operations (NOC)',
    assignedToUserId: 'user-agent-l2',
    createdAt: new Date(Date.now() - 3600000 * 6),
    slaDeadline: new Date(Date.now() + 3600000 * 2).toISOString(),
    firstResponseTimeMinutes: 10,
  },
  {
    id: 13,
    ticketKey: 'TKT-2026-0013',
    title: 'DDoS Volumetric UDP Flood Alert on DMZ Gateway',
    description: '<p>SOC alert: 4.2 Gbps UDP flood targeting perimeter DNS resolver. Mitigation scrubbing rules required.</p>',
    status: 'OPEN',
    priority: 'HIGH',
    slaStatus: 'APPROACHING_DEADLINE',
    createdById: 'user-client-1',
    requesterName: 'Karim Bouzid',
    requesterEmail: 'k.bouzid@atlas-logistics.dz',
    organizationId: 'org-1',
    organizationName: 'SARL Atlas Logistics & Cold Chain',
    category: 'Cybersecurity & DMZ',
    assignedDeptId: 'dept-cybersec',
    supportGroupId: 'grp-2',
    supportGroupName: 'Cybersecurity / SOC',
    assignedToUserId: null,
    assignedAgentId: null,
    createdAt: new Date(Date.now() - 3600000 * 1),
    slaDeadline: new Date(Date.now() + 3600000 * 3).toISOString(),
    firstResponseTimeMinutes: 8,
  },
  {
    id: 14,
    ticketKey: 'TKT-2026-0014',
    title: 'SOC Alert: Critical Ransomware Canary Tripwire Triggered on File Server',
    description: '<p>Immediate containment: Suspicious file renaming activity detected on NAS share. Machine quarantined from VLAN.</p>',
    status: 'IN_PROGRESS',
    priority: 'CRITICAL',
    slaStatus: 'WITHIN_SLA',
    createdById: 'user-client-1',
    requesterName: 'Youcef Benali',
    requesterEmail: 'y.benali@numidia-fintech.dz',
    organizationId: 'org-3',
    organizationName: 'Numidia Digital Banking Corp',
    category: 'Cybersecurity & DMZ',
    assignedDeptId: 'dept-cybersec',
    supportGroupId: 'grp-2',
    supportGroupName: 'Cybersecurity / SOC',
    assignedToUserId: 'user-cyber-l2',
    assignedAgentId: 'user-cyber-l2',
    claimedAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    createdAt: new Date(Date.now() - 3600000 * 2),
    slaDeadline: new Date(Date.now() + 3600000 * 1).toISOString(),
    firstResponseTimeMinutes: 5,
  },
];

const ticketMessages: MockTicketMessage[] = [
  {
    id: 'msg-1',
    ticketId: 1,
    senderId: 'user-client-1',
    body: 'Line 2 production has been paused pending diagnostic verification. Please send technician as soon as possible.',
    attachments: null,
    isInternal: false,
    createdAt: new Date(Date.now() - 3600000 * 3),
  },
  {
    id: 'msg-2',
    ticketId: 1,
    senderId: 'user-agent-1',
    body: 'Investigating communication logs now. We have scheduled Field Work Order WO-2026-0041 for technician Farid Mansouri tomorrow at 09:00.',
    attachments: null,
    isInternal: false,
    createdAt: new Date(Date.now() - 3600000 * 2),
  },
  {
    id: 'msg-3',
    ticketId: 1,
    senderId: 'user-agent-1',
    body: 'INTERNAL NOTE: Spare SFP transceivers requested from central warehouse. Customer has Platinum SLA contract.',
    attachments: null,
    isInternal: true,
    createdAt: new Date(Date.now() - 3600000 * 1),
  },
];

const attachments: MockAttachment[] = [];
let nextAuditId = 1;
const auditLogs: MockAuditLog[] = [
  {
    id: nextAuditId++,
    ticketId: 1,
    action: 'STATUS_CHANGE',
    oldValue: JSON.stringify({ status: 'OPEN' }),
    newValue: JSON.stringify({ status: 'IN_PROGRESS' }),
    performedBy: 'user-agent-1',
    timestamp: new Date(Date.now() - 3600000 * 2),
  },
  {
    id: nextAuditId++,
    ticketId: 3,
    action: 'STATUS_CHANGE',
    oldValue: JSON.stringify({ status: 'IN_PROGRESS' }),
    newValue: JSON.stringify({ status: 'COMPLETED' }),
    performedBy: 'user-agent-1',
    timestamp: new Date(Date.now() - 3600000 * 20),
  },
];

const invoices: MockInvoice[] = [
  {
    id: 'inv-1',
    invoiceNumber: 'INV-202610-001',
    amount: 185000.00,
    currency: 'DZD',
    status: 'PENDING',
    dueDate: new Date(Date.now() + 86400000 * 14),
    clientId: 'user-client-1',
    createdAt: new Date(Date.now() - 86400000 * 5),
    updatedAt: new Date(Date.now() - 86400000 * 5),
  },
  {
    id: 'inv-2',
    invoiceNumber: 'INV-202609-089',
    amount: 320000.00,
    currency: 'DZD',
    status: 'PAID',
    dueDate: new Date(Date.now() - 86400000 * 10),
    clientId: 'user-client-1',
    createdAt: new Date(Date.now() - 86400000 * 40),
    updatedAt: new Date(Date.now() - 86400000 * 12),
  },
  {
    id: 'inv-3',
    invoiceNumber: 'INV-202608-042',
    amount: 120000.00,
    currency: 'DZD',
    status: 'PAID',
    dueDate: new Date(Date.now() - 86400000 * 70),
    clientId: 'user-client-1',
    createdAt: new Date(Date.now() - 86400000 * 70),
    updatedAt: new Date(Date.now() - 86400000 * 45),
  },
];

const payments: MockPayment[] = [
  {
    id: 'pay-1',
    invoiceId: 'inv-2',
    amount: 320000.00,
    method: 'BANK_TRANSFER',
    proofImage: null,
    paidAt: new Date(Date.now() - 86400000 * 12),
    createdAt: new Date(Date.now() - 86400000 * 12),
  },
  {
    id: 'pay-2',
    invoiceId: 'inv-3',
    amount: 120000.00,
    method: 'BARIDIMOB',
    proofImage: null,
    paidAt: new Date(Date.now() - 86400000 * 45),
    createdAt: new Date(Date.now() - 86400000 * 45),
  },
];

function enrichTicket(t: any) {
  const dept = departments.find(d => d.id === t.assignedDeptId) || null;
  const userLogs = auditLogs
    .filter(l => l.ticketId === t.id)
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .map(l => {
      const u = users.find(usr => usr.id === l.performedBy);
      return {
        ...l,
        user: u ? { fullName: u.fullName, email: u.email, role: u.role } : { fullName: 'User', email: 'user@itbox.dz', role: 'USER' }
      };
    });
  const tAttachments = attachments.filter(a => a.ticketId === t.id);
  const createdBy = users.find(u => u.id === t.createdById);
  const assignedAgent = users.find(u => u.id === t.assignedToUserId);
  const org = organizations.find(o => o.id === t.organizationId);

  // Real SLA Calculation based on deadlines
  let calculatedSlaStatus = t.slaStatus || 'WITHIN_SLA';
  const now = Date.now();
  if (t.slaDeadline) {
    const deadlineTime = new Date(t.slaDeadline).getTime();
    const isCompleted = ['COMPLETED', 'RESOLVED', 'CLOSED'].includes(t.status);
    if (isCompleted) {
      const compTime = t.completedAt ? new Date(t.completedAt).getTime() : now;
      calculatedSlaStatus = compTime <= deadlineTime ? 'WITHIN_SLA' : 'BREACHED';
    } else {
      if (now > deadlineTime) {
        calculatedSlaStatus = 'BREACHED';
      } else if (deadlineTime - now <= 2 * 3600000) {
        calculatedSlaStatus = 'APPROACHING_DEADLINE';
      } else {
        calculatedSlaStatus = 'WITHIN_SLA';
      }
    }
  }

  // Time open hours calculation
  const createdTime = new Date(t.createdAt).getTime();
  const endTime = t.completedAt ? new Date(t.completedAt).getTime() : now;
  const timeOpenHours = Number(((endTime - createdTime) / 3600000).toFixed(1));

  const csat = csatFeedbacks.find(c => Number(c.ticketId) === Number(t.id)) || null;

  return {
    ...t,
    assignedDept: dept,
    assignedAgent: assignedAgent ? { id: assignedAgent.id, fullName: assignedAgent.fullName, email: assignedAgent.email, role: assignedAgent.role, jobTitle: assignedAgent.jobTitle, agentLevel: assignedAgent.agentLevel } : null,
    attachments: tAttachments,
    auditLogs: userLogs,
    createdBy: createdBy ? { email: createdBy.email, fullName: createdBy.fullName, role: createdBy.role } : null,
    organizationName: org ? org.name : (t.organizationName || 'Enterprise Client'),
    requesterName: t.requesterName || createdBy?.fullName || 'Requester',
    requesterEmail: t.requesterEmail || createdBy?.email || 'client@itbox.dz',
    slaStatus: calculatedSlaStatus,
    timeOpenHours,
    workLogs: t.workLogs || [],
    csatRating: csat ? csat.rating : (t.csatRating ?? null),
    csatComment: csat ? csat.comment : (t.csatComment ?? null),
    csatSubmittedAt: csat ? csat.createdAt : (t.csatSubmittedAt ?? null),
  };
}

export const mockPrisma = {
  organization: {
    findMany: async () => [...organizations],
    findUnique: async ({ where }: any) => organizations.find(o => o.id === where.id) || null,
    create: async ({ data }: any) => {
      const org: MockOrganization = {
        id: `org-${Date.now()}`,
        name: data.name,
        customerRef: data.customerRef || `CUST-ALG-${Math.floor(1000 + Math.random() * 9000)}`,
        industry: data.industry || 'Technology & Services',
        address: data.address || '',
        city: data.city || 'Algiers',
        country: data.country || 'Algeria',
        primaryContact: data.primaryContact || '',
        email: data.email || '',
        phone: data.phone || '',
        whatsapp: data.whatsapp || '',
        billingCurrency: data.billingCurrency || 'DZD',
        status: data.status || 'ACTIVE',
        slaTier: data.slaTier || 'GOLD',
        notes: data.notes || '',
        createdAt: new Date(),
      };
      organizations.push(org);
      return org;
    },
    update: async ({ where, data }: any) => {
      const idx = organizations.findIndex(o => o.id === where.id);
      if (idx === -1) throw new Error('Organization not found');
      organizations[idx] = { ...organizations[idx], ...data };
      return organizations[idx];
    },
    delete: async ({ where }: any) => {
      const idx = organizations.findIndex(o => o.id === where.id);
      if (idx !== -1) organizations.splice(idx, 1);
      return { success: true };
    },
  },

  asset: {
    findMany: async ({ where }: any = {}) => {
      return assets.filter(a => {
        if (where?.organizationId && a.organizationId !== where.organizationId) return false;
        return true;
      });
    },
    findUnique: async ({ where }: any) => assets.find(a => a.id === where.id) || null,
    create: async ({ data }: any) => {
      const org = organizations.find(o => o.id === data.organizationId);
      const asset: MockAsset = {
        id: `asset-${Date.now()}`,
        assetTag: data.assetTag || `ITB-${data.type?.substring(0, 3) || 'EQ'}-${Math.floor(100 + Math.random() * 900)}`,
        name: data.name,
        type: data.type || 'WORKSTATION',
        manufacturer: data.manufacturer || 'General',
        model: data.model || '',
        serialNumber: data.serialNumber || `SN-${Date.now()}`,
        hostname: data.hostname || '',
        ipAddress: data.ipAddress || '',
        macAddress: data.macAddress || '',
        organizationId: data.organizationId || (org?.id || 'org-1'),
        location: data.location || 'Headquarters',
        assignedUser: data.assignedUser || '',
        status: data.status || 'OPERATIONAL',
        healthScore: data.healthScore !== undefined ? Number(data.healthScore) : 100,
        warrantyExpiry: data.warrantyExpiry || '2027-12-31',
        purchaseDate: data.purchaseDate || new Date().toISOString().slice(0, 10),
        notes: data.notes || '',
      };
      assets.unshift(asset);
      return asset;
    },
    update: async ({ where, data }: any) => {
      const idx = assets.findIndex(a => a.id === where.id);
      if (idx === -1) throw new Error('Asset not found');
      assets[idx] = { ...assets[idx], ...data };
      return assets[idx];
    },
    delete: async ({ where }: any) => {
      const idx = assets.findIndex(a => a.id === where.id);
      if (idx !== -1) assets.splice(idx, 1);
      return { success: true };
    },
  },

  workOrder: {
    findMany: async ({ where }: any = {}) => {
      return workOrders.filter(wo => {
        if (where?.organizationId && wo.organizationId !== where.organizationId) return false;
        if (where?.technicianId && wo.technicianId !== where.technicianId) return false;
        return true;
      });
    },
    create: async ({ data }: any) => {
      const org = organizations.find(o => o.id === data.organizationId);
      const wo: MockWorkOrder = {
        id: `wo-${Date.now()}`,
        orderNumber: `WO-${new Date().getFullYear()}-${String(workOrders.length + 1).padStart(4, '0')}`,
        ticketId: data.ticketId,
        ticketKey: data.ticketKey,
        ticketTitle: data.ticketTitle,
        organizationId: data.organizationId || (org?.id || 'org-1'),
        organizationName: org?.name || 'Client Site',
        siteAddress: data.siteAddress || org?.address || 'Site Address',
        contactName: data.contactName || org?.primaryContact || 'Contact',
        contactPhone: data.contactPhone || org?.phone || '+213 00 00 00',
        technicianId: data.technicianId || 'user-tech-1',
        technicianName: data.technicianName || 'Farid Mansouri (Lead Field Technician)',
        scheduledDate: data.scheduledDate || new Date().toISOString().slice(0, 10),
        timeWindow: data.timeWindow || '09:00 - 12:00',
        status: data.status || 'SCHEDULED',
        purpose: data.purpose || 'On-site technical support and hardware maintenance',
        workPerformed: data.workPerformed || '',
        partsUsed: data.partsUsed || '',
        billableHours: data.billableHours || 2.0,
      };
      workOrders.unshift(wo);
      return wo;
    },
    update: async ({ where, data }: any) => {
      const idx = workOrders.findIndex(w => w.id === where.id);
      if (idx === -1) throw new Error('Work order not found');
      workOrders[idx] = { ...workOrders[idx], ...data };
      return workOrders[idx];
    },
  },

  callRecord: {
    findMany: async () => [...callRecords],
    create: async ({ data }: any) => {
      const org = organizations.find(o => o.id === data.organizationId);
      const call: MockCallRecord = {
        id: `call-${Date.now()}`,
        callDate: new Date().toISOString(),
        direction: data.direction || 'OUTBOUND',
        contactName: data.contactName,
        phoneNumber: data.phoneNumber,
        organizationId: data.organizationId,
        organizationName: org?.name || data.organizationName || 'Client',
        ticketId: data.ticketId,
        ticketKey: data.ticketKey,
        durationSeconds: Number(data.durationSeconds) || 60,
        outcome: data.outcome || 'RESOLVED',
        notes: data.notes || '',
        agentId: data.agentId || 'user-admin-1',
        agentName: data.agentName || 'Support Agent',
        followUpDate: data.followUpDate,
      };
      callRecords.unshift(call);
      return call;
    },
  },

  contract: {
    findMany: async () => [...contracts],
    create: async ({ data }: any) => {
      const org = organizations.find(o => o.id === data.organizationId);
      const cnt: MockContract = {
        id: `cnt-${Date.now()}`,
        contractNumber: `ITB-CTR-${new Date().getFullYear()}-${String(contracts.length + 1).padStart(2, '0')}`,
        organizationId: data.organizationId,
        organizationName: org?.name || 'Customer Organization',
        planName: data.planName || 'Managed IT Pro',
        slaTier: data.slaTier || 'GOLD',
        monthlyHours: Number(data.monthlyHours) || 20,
        usedHoursThisMonth: 0,
        monthlyFee: Number(data.monthlyFee) || 100000,
        currency: data.currency || 'DZD',
        startDate: data.startDate || new Date().toISOString().slice(0, 10),
        renewalDate: data.renewalDate || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
        status: 'ACTIVE',
        features: data.features || ['SLA Guarantee', 'Dedicated Support Line', 'Monthly Preventive Maintenance'],
      };
      contracts.push(cnt);
      return cnt;
    },
    update: async ({ where, data }: any) => {
      const idx = contracts.findIndex(c => c.id === where.id);
      if (idx === -1) throw new Error('Contract not found');
      contracts[idx] = { ...contracts[idx], ...data };
      return contracts[idx];
    },
  },

  automationRule: {
    findMany: async () => [...automationRules],
    update: async ({ where, data }: any) => {
      const idx = automationRules.findIndex(r => r.id === where.id);
      if (idx !== -1) automationRules[idx] = { ...automationRules[idx], ...data };
      return automationRules[idx];
    },
  },

  department: {
    findMany: async () => [...departments],
    findUnique: async ({ where }: any) => {
      if (where?.id) {
        const found = departments.find(d => d.id === where.id);
        return found ? { ...found } : null;
      }
      if (where?.name) {
        const found = departments.find(d => d.name === where.name);
        return found ? { ...found } : null;
      }
      return null;
    },
    count: async () => departments.length,
    create: async ({ data }: any) => {
      const dept: MockDepartment = {
        id: `dept-${Date.now()}`,
        name: data.name,
        type: data.type || 'IT',
        slaHours: parseInt(data.slaHours) || 24,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
      };
      departments.push(dept);
      return dept;
    },
    update: async ({ where, data }: any) => {
      const idx = departments.findIndex(d => d.id === where.id);
      if (idx === -1) throw new Error('Department not found');
      departments[idx] = { ...departments[idx], ...data };
      return departments[idx];
    },
    delete: async ({ where }: any) => {
      const idx = departments.findIndex(d => d.id === where.id);
      if (idx !== -1) departments.splice(idx, 1);
      return { success: true };
    },
    upsert: async ({ where, update, create }: any) => {
      const existing = departments.find(d => d.name === where.name);
      if (existing) {
        Object.assign(existing, update);
        return existing;
      }
      const dept: MockDepartment = {
        id: `dept-${Date.now()}`,
        name: create.name,
        type: create.type || 'IT',
        slaHours: create.slaHours || 24,
        isActive: true,
      };
      departments.push(dept);
      return dept;
    },
  },

  user: {
    findUnique: async ({ where }: any) => {
      let u: MockUser | undefined;
      if (where.email) u = users.find(usr => usr.email.toLowerCase() === where.email.toLowerCase());
      if (where.id) u = users.find(usr => usr.id === where.id);
      return u ? { ...u } : null;
    },
    findMany: async ({ include }: any = {}) => {
      return users.map(u => ({
        ...u,
        defaultDept: include?.defaultDept ? departments.find(d => d.id === u.defaultDeptId) || null : undefined,
      }));
    },
    count: async () => users.length,
    create: async ({ data }: any) => {
      const newUser: MockUser = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        email: data.email,
        passwordHash: data.passwordHash,
        role: data.role || 'CLIENT_USER',
        fullName: data.fullName || null,
        phone: data.phone || '',
        organizationId: data.organizationId || null,
        departmentId: data.departmentId || data.defaultDeptId || null,
        defaultDeptId: data.defaultDeptId || data.departmentId || null,
        jobTitle: data.jobTitle || 'Support Specialist',
        supportGroups: data.supportGroups || [],
        skills: data.skills || [],
        availability: data.availability || 'ONLINE',
        agentLevel: data.agentLevel,
        workloadLimit: data.workloadLimit ?? 10,
        isClientFidelity: Boolean(data.isClientFidelity),
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
        isBlocked: Boolean(data.isBlocked),
      };
      users.push(newUser);
      return newUser;
    },
    update: async ({ where, data }: any) => {
      const idx = users.findIndex(u => (where.id && u.id === where.id) || (where.email && u.email === where.email));
      if (idx === -1) throw new Error('User not found');
      users[idx] = { ...users[idx], ...data };
      return users[idx];
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      users.forEach((u, i) => {
        if (where?.NOT?.email && u.email === where.NOT.email) return;
        users[i] = { ...users[i], ...data };
        count++;
      });
      return { count };
    },
    delete: async ({ where }: any) => {
      const idx = users.findIndex(u => u.id === where.id);
      if (idx !== -1) users.splice(idx, 1);
      return { success: true };
    },
    upsert: async ({ where, update, create }: any) => {
      const existing = users.find(u => u.email === where.email);
      if (existing) {
        Object.assign(existing, update);
        return existing;
      }
      const newUser: MockUser = {
        id: `user-${Date.now()}`,
        email: create.email,
        passwordHash: create.passwordHash,
        role: create.role || 'USER',
        fullName: create.fullName || null,
        defaultDeptId: create.defaultDeptId || null,
        isBlocked: Boolean(create.isBlocked),
      };
      users.push(newUser);
      return newUser;
    },
  },

  ticket: {
    findMany: async ({ where = {}, orderBy, take }: any = {}) => {
      let results = tickets.filter(t => {
        if (where.id !== undefined && t.id !== Number(where.id)) return false;
        if (where.status && t.status !== where.status) return false;
        if (where.priority && t.priority !== where.priority) return false;
        if (where.createdById && t.createdById !== where.createdById) return false;
        if (where.assignedDeptId && t.assignedDeptId !== where.assignedDeptId) return false;
        if (where.departmentId && (t.departmentId || t.assignedDeptId) !== where.departmentId) return false;
        if (where.organizationId && t.organizationId !== where.organizationId) return false;
        if (where.assignedToUserId && t.assignedToUserId !== where.assignedToUserId && t.assignedAgentId !== where.assignedToUserId) return false;
        if (where.assignedAgentId && t.assignedAgentId !== where.assignedAgentId && t.assignedToUserId !== where.assignedAgentId) return false;
        if (where.agentL1Scope) {
          const uId = where.agentL1Scope.userId;
          const isAssigned = t.assignedToUserId === uId || t.assignedAgentId === uId;
          const isUnassigned = !t.assignedToUserId && !t.assignedAgentId;
          if (!isAssigned && !isUnassigned) return false;
        }
        if (where.fieldTechScope) {
          const uId = where.fieldTechScope.userId;
          const isAssigned = t.assignedToUserId === uId || t.assignedAgentId === uId;
          const hasWorkOrder = workOrders.some(wo => String(wo.ticketId) === String(t.id) && wo.technicianId === uId);
          if (!isAssigned && !hasWorkOrder) return false;
        }
        return true;
      });

      if (orderBy?.createdAt === 'desc') {
        results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      }
      if (take && take > 0) {
        results = results.slice(0, take);
      }
      return results.map(enrichTicket);
    },
    findUnique: async ({ where }: any) => {
      const t = tickets.find(t => t.id === Number(where.id));
      return t ? enrichTicket(t) : null;
    },
    findFirst: async ({ where }: any) => {
      const t = tickets.find(t => {
        if (where.id && t.id !== Number(where.id)) return false;
        if (where.createdById && t.createdById !== where.createdById) return false;
        if (where.assignedDeptId && t.assignedDeptId !== where.assignedDeptId) return false;
        if (where.organizationId && t.organizationId !== where.organizationId) return false;
        return true;
      });
      return t ? enrichTicket(t) : null;
    },
    create: async ({ data }: any) => {
      const id = ++nextTicketId;
      const key = `ITB-${new Date().getFullYear()}-${String(id).padStart(4, '0')}`;
      const newTicket: MockTicket = {
        id,
        ticketKey: key,
        title: data.title,
        description: data.description,
        status: data.status || 'OPEN',
        priority: data.priority || 'MEDIUM',
        createdById: data.createdById,
        organizationId: data.organizationId ?? null,
        assetId: data.assetId || null,
        category: data.category || 'General IT',
        departmentId: data.departmentId || data.assignedDeptId || null,
        assignedDeptId: data.assignedDeptId || data.departmentId || null,
        assignedToUserId: data.assignedToUserId || data.assignedAgentId || null,
        assignedAgentId: data.assignedAgentId || data.assignedToUserId || null,
        assignedById: data.assignedById || null,
        assignedAt: data.assignedAt || null,
        isFidelityTicket: Boolean(data.isFidelityTicket),
        fidelityAgentId: data.fidelityAgentId || null,
        slaDeadline: data.slaDeadline || undefined,
        slaStatus: data.slaStatus || 'WITHIN_SLA',
        dueDate: data.dueDate || undefined,
        visibility: data.visibility || 'CLIENT',
        departmentChosenByUser: data.departmentChosenByUser || null,
        createdAt: new Date(),
        completedAt: null,
        otAssetTag: data.otAssetTag || null,
      };
      tickets.unshift(newTicket);
      return enrichTicket(newTicket);
    },
    update: async ({ where, data }: any) => {
      const idx = tickets.findIndex(t => t.id === Number(where.id));
      if (idx === -1) throw new Error('Ticket not found');
      tickets[idx] = { ...tickets[idx], ...data };
      return enrichTicket(tickets[idx]);
    },
    delete: async ({ where }: any) => {
      const idx = tickets.findIndex(t => t.id === Number(where.id));
      if (idx !== -1) tickets.splice(idx, 1);
      return { success: true };
    },
    deleteMany: async ({ where }: any) => {
      const initial = tickets.length;
      const remaining = tickets.filter(t => {
        if (where.createdById && t.createdById === where.createdById) return false;
        return true;
      });
      tickets.length = 0;
      tickets.push(...remaining);
      return { count: initial - tickets.length };
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      tickets.forEach((t, i) => {
        if (where.assignedDeptId && t.assignedDeptId === where.assignedDeptId) {
          tickets[i] = { ...tickets[i], ...data };
          count++;
        }
        if (where.assignedToUserId && t.assignedToUserId === where.assignedToUserId) {
          tickets[i] = { ...tickets[i], ...data };
          count++;
        }
      });
      return { count };
    },
    count: async ({ where = {} }: any = {}) => {
      return tickets.filter(t => {
        if (where.id !== undefined && t.id !== Number(where.id)) return false;
        if (where.status && t.status !== where.status) return false;
        if (where.priority && t.priority !== where.priority) return false;
        if (where.createdById && t.createdById !== where.createdById) return false;
        if (where.assignedDeptId && t.assignedDeptId !== where.assignedDeptId) return false;
        if (where.organizationId && t.organizationId !== where.organizationId) return false;
        if (where.assignedToUserId && t.assignedToUserId !== where.assignedToUserId) return false;
        if (where.agentL1Scope) {
          const uId = where.agentL1Scope.userId;
          const isAssigned = t.assignedToUserId === uId || t.assignedAgentId === uId;
          const isUnassigned = !t.assignedToUserId && !t.assignedAgentId;
          if (!isAssigned && !isUnassigned) return false;
        }
        if (where.fieldTechScope) {
          const uId = where.fieldTechScope.userId;
          const isAssigned = t.assignedToUserId === uId || t.assignedAgentId === uId;
          const hasWorkOrder = workOrders.some(wo => String(wo.ticketId) === String(t.id) && wo.technicianId === uId);
          if (!isAssigned && !hasWorkOrder) return false;
        }
        return true;
      }).length;
    },
    groupBy: async ({ by, _count }: any) => {
      const counts: Record<string, number> = {};
      tickets.forEach(t => {
        const key = t.assignedDeptId || 'unassigned';
        counts[key] = (counts[key] || 0) + 1;
      });
      return Object.entries(counts).map(([assignedDeptId, count]) => ({
        assignedDeptId: assignedDeptId === 'unassigned' ? null : assignedDeptId,
        _count: count,
      }));
    },
  },

  ticketMessage: {
    findMany: async ({ where, orderBy }: any = {}) => {
      let msgs = ticketMessages.filter(m => {
        if (m.ticketId !== where.ticketId) return false;
        if (where.isInternal === false && m.isInternal) return false;
        return true;
      });
      if (orderBy?.createdAt === 'asc') {
        msgs.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      }
      return msgs.map(m => {
        const sender = users.find(u => u.id === m.senderId);
        return {
          ...m,
          sender: sender ? { id: sender.id, email: sender.email, fullName: sender.fullName, role: sender.role } : null,
        };
      });
    },
    create: async ({ data }: any) => {
      const msg: MockTicketMessage = {
        id: `msg-${Date.now()}`,
        ticketId: data.ticketId,
        senderId: data.senderId,
        body: data.body,
        attachments: data.attachments || null,
        isInternal: Boolean(data.isInternal),
        createdAt: new Date(),
      };
      ticketMessages.push(msg);
      const sender = users.find(u => u.id === msg.senderId);
      return {
        ...msg,
        sender: sender ? { id: sender.id, email: sender.email, fullName: sender.fullName, role: sender.role } : null,
      };
    },
    deleteMany: async ({ where }: any) => {
      const remaining = ticketMessages.filter(m => {
        if (where.ticketId && m.ticketId === where.ticketId) return false;
        if (where.senderId && m.senderId === where.senderId) return false;
        return true;
      });
      ticketMessages.length = 0;
      ticketMessages.push(...remaining);
      return { success: true };
    },
  },

  attachment: {
    findMany: async ({ where = {} }: any = {}) => {
      return attachments.filter(a => {
        if (where.ticketId !== undefined && Number(a.ticketId) !== Number(where.ticketId)) return false;
        return true;
      });
    },
    create: async ({ data }: any) => {
      const att: MockAttachment = {
        id: `att-${Date.now()}`,
        ticketId: data.ticketId,
        fileName: data.fileName,
        storagePath: data.storagePath || data.s3Path,
        uploadedBy: data.uploadedBy,
        createdAt: new Date(),
      };
      attachments.push(att);
      return att;
    },
    deleteMany: async ({ where }: any) => {
      const remaining = attachments.filter(a => {
        if (where.ticketId && a.ticketId === where.ticketId) return false;
        return true;
      });
      attachments.length = 0;
      attachments.push(...remaining);
      return { success: true };
    },
  },

  auditLog: {
    findMany: async ({ where = {}, take }: any = {}) => {
      const filtered = auditLogs.filter(l => {
        if (where.ticketId !== undefined && Number(l.ticketId) !== Number(where.ticketId)) return false;
        if (where.performedBy && l.performedBy !== where.performedBy) return false;
        return true;
      });
      const sorted = [...filtered].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      return take && take > 0 ? sorted.slice(0, take) : sorted;
    },
    count: async () => auditLogs.length,
    create: async ({ data }: any) => {
      const log: MockAuditLog = {
        id: nextAuditId++,
        correlationId: data.correlationId || `cor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ticketId: data.ticketId,
        action: data.action,
        oldValue: data.oldValue || null,
        newValue: data.newValue || null,
        performedBy: data.performedBy,
        timestamp: new Date(),
      };
      auditLogs.push(log);
      return log;
    },
    deleteMany: async ({ where }: any) => {
      const remaining = auditLogs.filter(l => {
        if (where.ticketId && l.ticketId === where.ticketId) return false;
        if (where.performedBy && l.performedBy === where.performedBy) return false;
        return true;
      });
      auditLogs.length = 0;
      auditLogs.push(...remaining);
      return { success: true };
    },
  },

  csatFeedback: {
    findMany: async ({ where = {} }: any = {}) => {
      return csatFeedbacks
        .filter(c => {
          if (where.ticketId !== undefined && Number(c.ticketId) !== Number(where.ticketId)) return false;
          if (where.organizationId && c.organizationId !== where.organizationId) return false;
          if (where.departmentId && c.departmentId !== where.departmentId) return false;
          if (where.agentId && c.agentId !== where.agentId) return false;
          if (where.submittedById && c.submittedById !== where.submittedById) return false;
          return true;
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    },
    findFirst: async ({ where = {} }: any = {}) => {
      return csatFeedbacks.find(c => {
        if (where.ticketId !== undefined && Number(c.ticketId) !== Number(where.ticketId)) return false;
        if (where.id && c.id !== where.id) return false;
        return true;
      }) || null;
    },
    findUnique: async ({ where }: any) => csatFeedbacks.find(c => c.id === where.id) || null,
    create: async ({ data }: any) => {
      const entry: MockCsatFeedback = {
        id: `csat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ticketId: Number(data.ticketId),
        ticketKey: data.ticketKey || `TKT-2026-${String(data.ticketId).padStart(4, '0')}`,
        organizationId: data.organizationId || null,
        departmentId: data.departmentId || null,
        agentId: data.agentId || null,
        submittedById: data.submittedById,
        submittedByName: data.submittedByName || 'Client',
        rating: Number(data.rating),
        comment: data.comment || '',
        tags: Array.isArray(data.tags) ? data.tags : [],
        reopened: Boolean(data.reopened),
        reopenReason: data.reopenReason || null,
        createdAt: new Date().toISOString(),
      };
      csatFeedbacks.unshift(entry);
      return entry;
    },
    update: async ({ where, data }: any) => {
      const idx = csatFeedbacks.findIndex(c => c.id === where.id);
      if (idx === -1) throw new Error('CSAT feedback not found');
      csatFeedbacks[idx] = { ...csatFeedbacks[idx], ...data };
      return csatFeedbacks[idx];
    },
  },

  invoice: {
    findMany: async ({ where = {}, orderBy }: any = {}) => {
      let invs = invoices.filter(inv => {
        if (where.clientId && inv.clientId !== where.clientId) return false;
        return true;
      });
      if (orderBy?.createdAt === 'desc') {
        invs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      }
      return invs.map(inv => {
        const client = users.find(u => u.id === inv.clientId);
        const invPayments = payments.filter(p => p.invoiceId === inv.id);
        const org = organizations.find(o => o.id === client?.organizationId);
        return {
          ...inv,
          client: client ? { id: client.id, email: client.email, fullName: client.fullName, phone: client.phone } : null,
          organizationName: org ? org.name : 'Enterprise Client',
          payments: invPayments,
        };
      });
    },
    findUnique: async ({ where }: any) => {
      const inv = invoices.find(i => i.id === where.id);
      if (!inv) return null;
      const client = users.find(u => u.id === inv.clientId);
      const invPayments = payments.filter(p => p.invoiceId === inv.id);
      return {
        ...inv,
        client: client ? { id: client.id, email: client.email, fullName: client.fullName, phone: client.phone } : null,
        payments: invPayments,
      };
    },
    create: async ({ data }: any) => {
      const inv: MockInvoice = {
        id: `inv-${Date.now()}`,
        invoiceNumber: data.invoiceNumber,
        amount: data.amount,
        currency: data.currency || 'DZD',
        status: data.status || 'PENDING',
        dueDate: data.dueDate,
        clientId: data.clientId,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      invoices.unshift(inv);
      const client = users.find(u => u.id === inv.clientId);
      return {
        ...inv,
        client: client ? { id: client.id, email: client.email, fullName: client.fullName } : null,
        payments: [],
      };
    },
    update: async ({ where, data }: any) => {
      const idx = invoices.findIndex(i => i.id === where.id);
      if (idx === -1) throw new Error('Invoice not found');
      invoices[idx] = { ...invoices[idx], ...data, updatedAt: new Date() };
      const client = users.find(u => u.id === invoices[idx].clientId);
      const invPayments = payments.filter(p => p.invoiceId === invoices[idx].id);
      return {
        ...invoices[idx],
        client: client ? { id: client.id, email: client.email, fullName: client.fullName } : null,
        payments: invPayments,
      };
    },
  },

  payment: {
    findMany: async ({ where = {} }: any = {}) => {
      return payments.filter(p => {
        if (where.invoiceId && p.invoiceId !== where.invoiceId) return false;
        return true;
      });
    },
    create: async ({ data }: any) => {
      const pay: MockPayment = {
        id: `pay-${Date.now()}`,
        invoiceId: data.invoiceId,
        amount: data.amount,
        method: data.method,
        proofImage: data.proofImage || null,
        paidAt: data.paidAt || new Date(),
        createdAt: new Date(),
      };
      payments.push(pay);
      return pay;
    },
  },

  accessLog: {
    findMany: async ({ where = {}, orderBy, take }: any = {}) => {
      let results = [...accessLogs];
      if (where.userId) results = results.filter(l => l.userId === where.userId);
      if (where.userRole) results = results.filter(l => l.userRole === where.userRole);
      if (where.status) results = results.filter(l => l.status === where.status);
      if (take && take > 0) results = results.slice(0, take);
      return results;
    },
    create: async ({ data }: any) => {
      const log: MockAccessLog = {
        id: `acl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        correlationId: data.correlationId || `cor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId: data.userId,
        userEmail: data.userEmail,
        userRole: data.userRole,
        resource: data.resource,
        action: data.action,
        status: data.status || 'ALLOWED',
        ipAddress: data.ipAddress || '127.0.0.1',
        targetId: data.targetId,
        reason: data.reason,
        timestamp: new Date().toISOString(),
      };
      accessLogs.unshift(log);
      return log;
    },
  },

  assignment: {
    findMany: async ({ where = {} }: any = {}) => {
      return assignments.filter(a => {
        if (where.ticketId && String(a.ticketId) !== String(where.ticketId)) return false;
        if (where.assignedToUserId && a.assignedToUserId !== where.assignedToUserId) return false;
        return true;
      });
    },
    create: async ({ data }: any) => {
      const assign: MockAssignment = {
        id: `asg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        ticketId: data.ticketId,
        assignedToUserId: data.assignedToUserId,
        assignedByUserId: data.assignedByUserId,
        previousAssignedToUserId: data.previousAssignedToUserId || null,
        departmentId: data.departmentId || null,
        assignedAt: new Date().toISOString(),
        reason: data.reason || '',
      };
      assignments.unshift(assign);
      return assign;
    },
  },

  clientAgentLink: {
    findMany: async ({ where = {} }: any = {}) => {
      return clientAgentLinks.filter(l => {
        if (where.organizationId && l.organizationId !== where.organizationId) return false;
        if (where.agentId && l.agentId !== where.agentId) return false;
        return true;
      });
    },
    create: async ({ data }: any) => {
      const link: MockClientAgentLink = {
        id: `cal-${Date.now()}`,
        organizationId: data.organizationId,
        agentId: data.agentId,
        assignedAt: new Date().toISOString(),
        assignedById: data.assignedById,
        notes: data.notes || '',
      };
      clientAgentLinks.unshift(link);
      return link;
    },
    deleteMany: async ({ where = {} }: any = {}) => {
      const initial = clientAgentLinks.length;
      const remaining = clientAgentLinks.filter(l => {
        const matchOrg = where.organizationId ? l.organizationId === where.organizationId : true;
        const matchAgent = where.agentId ? l.agentId === where.agentId : true;
        return !(matchOrg && matchAgent);
      });
      clientAgentLinks.length = 0;
      clientAgentLinks.push(...remaining);
      return { success: true, count: initial - clientAgentLinks.length };
    },
  },

  $queryRawUnsafe: async () => [],
  $executeRawUnsafe: async () => 0,
};
