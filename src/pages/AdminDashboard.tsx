import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import {
  Layout,
  Card,
  Row,
  Col,
  Drawer,
  Typography,
  Divider,
  Badge,
  Button,
  Tabs,
  Form,
  Input,
  Select,
  message,
  notification,
  Progress,
  Menu,
  Avatar,
  Timeline,
  Spin,
  Popover,
  Tooltip,
  Modal,
  Tag,
  Space,
} from 'antd';
import {
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  FireOutlined,
  EyeOutlined,
  UserOutlined,
  TeamOutlined,
  MessageOutlined,
  BarChartOutlined,
  LogoutOutlined,
  HistoryOutlined,
  SearchOutlined,
  ControlOutlined,
  ThunderboltOutlined,
  BellOutlined,
  AppstoreOutlined,
  BookOutlined,
  PlusOutlined,
  InfoCircleOutlined,
  SettingOutlined,
  FileTextOutlined,
  SunOutlined,
  MoonOutlined,
  ToolOutlined,
  DesktopOutlined,
  PhoneOutlined,
  FileProtectOutlined,
  DashboardOutlined,
  CloudServerOutlined,
  EnvironmentOutlined,
  BugOutlined,
  ApartmentOutlined,
  TagsOutlined,
  DollarOutlined,
  HeartOutlined,
  BankOutlined,
  DownloadOutlined,
} from '@ant-design/icons';
import { Clock, CheckCircle2, AlertTriangle, Search } from 'lucide-react';
import DOMPurify from 'dompurify';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useTheme as useGlobalTheme } from '../contexts/ThemeContext';
import TicketChat from '../components/TicketChat';
import CommandPalette from '../components/CommandPalette';
import CustomerManagement from '../components/CustomerManagement';
import FieldServiceDispatch from '../components/FieldServiceDispatch';
import AssetRegister from '../components/AssetRegister';
import TelephonyCallCenter from '../components/TelephonyCallCenter';
import ContractsBilling from '../components/ContractsBilling';
import EnterpriseDashboard from '../components/EnterpriseDashboard';
import TicketManagement from '../components/TicketManagement';
import SupportGroupsManagement from '../components/SupportGroupsManagement';
import DepartmentsCategories from '../components/DepartmentsCategories';
import InfrastructureCMDB from '../components/InfrastructureCMDB';
import ProblemChangeManagement from '../components/ProblemChangeManagement';
import UsersDirectory from '../components/UsersDirectory';
import AutomationEngine from '../components/AutomationEngine';
import { FinanceDashboard } from '../components/FinanceDashboard';
import { CustomerSatisfactionCard } from '../components/ui/CustomerSatisfactionCard';
import { AuditLogViewer } from '../components/ui/AuditLogViewer';
import { RolePermissionsManager } from '../components/RolePermissionsManager';
import { SystemHealthDashboard } from '../components/SystemHealthDashboard';
import { EmptyState } from '../components/ui/EmptyState';
import { AuthenticatedPreviewModal } from '../components/ui/AuthenticatedPreviewModal';
import { downloadAuthenticatedFile } from '../utils/authenticatedFile';
import { usePermission } from '../hooks/usePermission';
import {
  Resource,
  Action,
  Ticket,
  Department,
  TicketStatus,
  TicketPriority,
  TicketFilterPreset,
  CustomerOrganization,
  ITAsset,
  AuditLog,
  SLA_HOURS_BY_PRIORITY,
  isTicketResolvedStatus,
  getSlaHoursForPriority,
} from '../types';

const { Header, Content, Sider } = Layout;
const { Title, Text, Paragraph } = Typography;

export type UUID = string | number;

interface KbArticle {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  category: string;
  tags: string[];
  author: { id: string; fullName: string };
  status: 'draft' | 'published' | 'archived';
  viewCount: number;
  helpfulCount: number;
  purdueLayers: number[];
  createdAt: string;
}

interface AdminStats {
  total: number;
  open: number;
  inProgress: number;
  waiting: number;
  completed: number;
  closed: number;
  critical: number;
  breached: number;
  byDept?: Array<{
    dept: string;
    deptId: string;
    count: number;
  }>;
}

const STATUS_LABELS: Record<string, string> = {
  NEW: 'New',
  OPEN: 'Open',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress',
  PENDING_CUSTOMER: 'Pending Customer',
  PENDING_VENDOR: 'Pending Vendor',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
  COMPLETED: 'Completed',
  CLOSED: 'Closed',
  REOPENED: 'Reopened',
};

const PRIORITY_OPTIONS: Array<{ value: TicketPriority; label: string }> = [
  { value: 'CRITICAL', label: `P1 · Critical (${SLA_HOURS_BY_PRIORITY.CRITICAL}h SLA)` },
  { value: 'HIGH', label: `P2 · High (${SLA_HOURS_BY_PRIORITY.HIGH}h SLA)` },
  { value: 'MEDIUM', label: `P3 · Medium (${SLA_HOURS_BY_PRIORITY.MEDIUM}h SLA)` },
  { value: 'LOW', label: `P4 · Low (${SLA_HOURS_BY_PRIORITY.LOW}h SLA)` },
];

export const sanitizeHtml = (html: string): string => {
  return DOMPurify.sanitize(html || '');
};

export const formatDate = (
  date: string | Date,
  options: { relative?: boolean; showTime?: boolean } = {}
): string => {
  const { relative = false, showTime = true } = options;
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '—';

  if (relative) {
    const diffMs = Date.now() - d.getTime();
    const diffMins = Math.round(diffMs / 60000);
    const diffHours = Math.round(diffMs / 3600000);
    const diffDays = Math.round(diffMs / 86400000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
  }

  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(showTime && { hour: '2-digit', minute: '2-digit' }),
  });
};

export const calculateSlaStatus = (
  ticket: Pick<Ticket, 'status' | 'createdAt' | 'slaDeadline' | 'priority'>,
  department?: Pick<Department, 'slaHours'> | null
): {
  isBreached: boolean;
  isResolved: boolean;
  timeRemaining: number;
  percentComplete: number;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  displayText: string;
} => {
  if (isTicketResolvedStatus(ticket.status)) {
    return {
      isBreached: false,
      isResolved: true,
      timeRemaining: 0,
      percentComplete: 100,
      urgency: 'low',
      displayText: 'Resolved',
    };
  }

  const slaHours = department?.slaHours ?? getSlaHoursForPriority(ticket.priority);
  const createdTime = new Date(ticket.createdAt).getTime();
  const deadline = ticket.slaDeadline
    ? new Date(ticket.slaDeadline).getTime()
    : createdTime + slaHours * 60 * 60 * 1000;

  const now = Date.now();
  const timeRemaining = deadline - now;
  const totalDuration = Math.max(1, deadline - createdTime);
  const percentComplete = Math.max(
    0,
    Math.min(100, ((totalDuration - timeRemaining) / totalDuration) * 100)
  );

  let urgency: 'low' | 'medium' | 'high' | 'critical' = 'low';
  if (timeRemaining <= 60 * 60 * 1000) {
    urgency = 'critical';
  } else if (timeRemaining <= 4 * 60 * 60 * 1000) {
    urgency = 'high';
  } else if (timeRemaining <= 12 * 60 * 60 * 1000) {
    urgency = 'medium';
  }

  let displayText: string;
  if (timeRemaining <= 0) {
    displayText = 'SLA Breached';
  } else {
    const hours = Math.floor(timeRemaining / (1000 * 60 * 60));
    const minutes = Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60));
    displayText = hours > 0 ? `${hours}h ${minutes}m remaining` : `${minutes}m remaining`;
  }

  return {
    isBreached: timeRemaining <= 0,
    isResolved: false,
    timeRemaining: Math.max(0, timeRemaining),
    percentComplete,
    urgency,
    displayText,
  };
};

export const useSlaTimer = (
  ticket: Ticket | null | undefined,
  department?: Department | null,
  options: { enabled?: boolean; interval?: number } = {}
) => {
  const { enabled = true, interval = 1000 } = options;
  const [nowTick, setNowTick] = useState(() => Date.now());

  const slaStatus = useMemo(() => {
    if (!ticket) return null;
    return calculateSlaStatus(ticket, department);
  }, [ticket, department, nowTick]);

  useEffect(() => {
    if (!enabled || !ticket || slaStatus?.isResolved) return;
    if (!slaStatus?.isBreached && !slaStatus?.isResolved) {
      const timerId = setInterval(() => setNowTick(Date.now()), interval);
      return () => clearInterval(timerId);
    }
  }, [ticket, enabled, interval, slaStatus?.isBreached, slaStatus?.isResolved]);

  const formattedTime = useMemo(() => {
    if (!slaStatus) return '';
    if (slaStatus.isResolved) return 'Resolved';
    if (slaStatus.isBreached) return 'Breached';

    const tr = slaStatus.timeRemaining;
    const hours = Math.floor(tr / (1000 * 60 * 60));
    const minutes = Math.floor((tr % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((tr % (1000 * 60)) / 1000);

    if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
    if (minutes > 0) return `${minutes}m ${seconds}s`;
    return `${seconds}s`;
  }, [slaStatus]);

  return {
    ...slaStatus,
    formattedTime,
  };
};

export const SlaCountdown: React.FC<{
  ticket: Ticket;
  department?: Department | null;
  compact?: boolean;
}> = React.memo(({ ticket, department, compact = false }) => {
  const { isBreached, isResolved, percentComplete = 0, urgency, displayText, formattedTime } =
    useSlaTimer(ticket, department, { interval: compact ? 5000 : 1000 });

  const urgencyTheme = {
    critical: { bg: '#fef2f2', border: '#fecaca', text: '#b91c1c', progress: '#dc2626' },
    high: { bg: '#fffbeb', border: '#fde68a', text: '#b45309', progress: '#d97706' },
    medium: { bg: '#eff6ff', border: '#bfdbfe', text: '#1d4ed8', progress: '#2563eb' },
    low: { bg: '#f0fdf4', border: '#bbf7d0', text: '#15803d', progress: '#16a34a' },
  }[urgency || 'low'];

  if (isResolved) {
    return (
      <div
        role="status"
        style={{
          background: '#f0fdf4',
          border: '1px solid #bbf7d0',
          borderRadius: 8,
          padding: compact ? '8px 12px' : '12px 16px',
          marginBottom: compact ? 12 : 16,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          color: '#15803d',
          fontSize: 13,
          fontWeight: 600,
        }}
      >
        <CheckCircle2 size={16} />
        <span>SLA Target Met · Ticket Resolved</span>
      </div>
    );
  }

  return (
    <Tooltip title={`SLA Elapsed: ${Math.round(percentComplete)}%`}>
      <div
        role="timer"
        aria-label={`SLA countdown: ${displayText}`}
        style={{
          background: urgencyTheme.bg,
          border: `1px solid ${urgencyTheme.border}`,
          borderRadius: 8,
          padding: compact ? '10px 12px' : '12px 16px',
          marginBottom: compact ? 12 : 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 8,
            fontSize: 12,
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontWeight: 600,
              color: urgencyTheme.text,
            }}
          >
            {isBreached ? <AlertTriangle size={14} /> : <Clock size={14} />}
            <span>{isBreached ? 'SLA Breached' : 'SLA Remaining'}</span>
          </span>
          <span
            className="tabular-nums"
            style={{
              fontWeight: 600,
              color: urgencyTheme.text,
              fontFamily: 'var(--font-mono)',
            }}
          >
            {formattedTime}
          </span>
        </div>
        <Progress
          percent={Math.round(percentComplete)}
          status={isBreached ? 'exception' : 'normal'}
          strokeColor={urgencyTheme.progress}
          showInfo={false}
          size="small"
        />
      </div>
    </Tooltip>
  );
});

SlaCountdown.displayName = 'SlaCountdown';

export const TicketTimeline: React.FC<{ auditLogs?: AuditLog[] }> = React.memo(({ auditLogs }) => {
  if (!auditLogs || auditLogs.length === 0) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
        <HistoryOutlined style={{ fontSize: 22, marginBottom: 8, display: 'block' }} />
        No timeline events recorded yet.
      </div>
    );
  }

  const items = auditLogs.map((log) => {
    let color = 'blue';
    let actionText = log.action;
    let description = `Executed by ${log.user?.fullName || log.user?.email || 'system'}`;
    let icon = <InfoCircleOutlined />;

    try {
      const oldVal = log.oldValue ? JSON.parse(log.oldValue) : {};
      const newVal = log.newValue ? JSON.parse(log.newValue) : {};

      if (log.action === 'STATUS_CHANGE' || log.action === 'TICKET_UPDATED') {
        color = isTicketResolvedStatus(newVal.status) ? 'green' : 'blue';
        actionText = newVal.status ? `Status: ${newVal.status}` : log.action;
        if (oldVal.status && newVal.status) {
          description = `Changed from ${oldVal.status} to ${newVal.status} by ${log.user?.fullName || 'system'}`;
        }
        icon = <CheckCircleOutlined />;
      } else if (log.action === 'DEPARTMENT_REASSIGNED') {
        color = 'blue';
        actionText = 'Department Reassigned';
        description = `Reassigned by ${log.user?.fullName || 'system'}`;
        icon = <TeamOutlined />;
      } else if (log.action === 'USER_REOPENED') {
        color = 'red';
        actionText = 'Ticket Reopened';
        description = 'Reopened for further investigation.';
        icon = <ExclamationCircleOutlined />;
      }
    } catch {
      // keep default description
    }

    return {
      color,
      dot: icon,
      children: (
        <div style={{ marginBottom: 10 }}>
          <Text strong style={{ fontSize: 13, display: 'block', color: '#0f172a' }}>
            {actionText}
          </Text>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', margin: '2px 0' }}>
            {description}
          </Text>
          <time
            dateTime={log.timestamp}
            className="tabular-nums"
            style={{ fontSize: 11, color: '#64748b', fontFamily: 'var(--font-mono)' }}
          >
            {new Date(log.timestamp).toLocaleString()}
          </time>
        </div>
      ),
    };
  });

  return (
    <div style={{ padding: '16px 8px' }}>
      <Timeline mode="left" items={items} aria-label="Ticket audit history" />
    </div>
  );
});

TicketTimeline.displayName = 'TicketTimeline';

const PAGE_TITLES: Record<string, string> = {
  overview: 'Executive Operations Overview',
  assets: 'Asset Register (CMDB)',
  tickets: 'Tickets & Incident Queue',
  critical_incidents: 'Critical Incidents (P1)',
  problems_changes: 'Problems & Change Management',
  chat: 'Live Support Chat',
  calls: 'Calls & Callbacks',
  agents: 'Agents & Workload',
  support_groups: 'Support Groups',
  departments: 'Departments & Catalog',
  users: 'Users & Access Directory',
  customers: 'Customer Organizations',
  field_service: 'Field Dispatch & Work Orders',
  servers: 'Server Infrastructure',
  applications: 'Enterprise Applications',
  locations: 'Site Locations',
  contracts: 'Contracts & SLA Tiers',
  finance: 'Financials & Billing Ledger',
  kb: 'Technical Knowledge Base',
  analytics: 'Reports & Service Analytics',
  administration: 'RBAC & Automation Policies',
  system_health: 'System Health & Recovery',
  audit_logs: 'Global Audit Logs',
  settings: 'System Settings',
};

export const AdminDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const { can, canEditTicket, role } = usePermission();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isAdmin = user?.role === 'ADMIN' || isSuperAdmin || user?.role === 'COMPANY_ADMIN';
  const isFinance = user?.role === 'FINANCE';
  const isAuditor = user?.role === 'AUDITOR';
  const isDeptManager = user?.role === 'DEPT_MANAGER' || user?.role === 'SUPPORT_MANAGER';
  const isTelephony = user?.role === 'TELEPHONY_OPERATOR';
  const isFieldTech = user?.role === 'FIELD_TECH';
  const queryClient = useQueryClient();

  const [activeKey, setActiveKey] = useState<string>('overview');
  const [collapsed, setCollapsed] = useState(false);

  // Scoped Dashboard Filters
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('');
  const [selectedDateRange, setSelectedDateRange] = useState<string>('7d');
  const [selectedTenant, setSelectedTenant] = useState<string>('all');
  const [ticketFilterPreset, setTicketFilterPreset] = useState<TicketFilterPreset | null>(null);
  const [deptContext, setDeptContext] = useState<string>(
    () => localStorage.getItem('adminDeptContext') ?? ''
  );

  // Modals & Drawers
  const [newTicketModalVisible, setNewTicketModalVisible] = useState(false);
  const [newTicketForm] = Form.useForm();
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [previewFile, setPreviewFile] = useState<{ path: string; name?: string } | null>(null);
  const [paletteVisible, setPaletteVisible] = useState(false);

  // Knowledge Base state
  const [kbSearchQuery, setKbSearchQuery] = useState('');
  const [kbSelectedTag, setKbSelectedTag] = useState<string | null>(null);
  const [viewingArticle, setViewingArticle] = useState<KbArticle | null>(null);
  const [newArticleModalVisible, setNewArticleModalVisible] = useState(false);
  const [articleForm] = Form.useForm();

  const [kbArticles, setKbArticles] = useState<KbArticle[]>([
    {
      id: 'kb-1',
      title: 'Siemens S7-1200 CPU Task Lockup Troubleshooting',
      slug: 'siemens-s7-1200-lockup',
      excerpt:
        'Diagnostic procedures for resolving cycle time overruns and controller bus lockups on S7-1200 units.',
      content:
        '<h3>Root Cause Analysis</h3><p>Task lockups on industrial controllers are typically caused by cycle time monitoring overruns, excessive loop iterations, or communication interrupts during diagnostic reads.</p><h3>Recommended Procedure</h3><ol><li>Verify RUN/STOP/FAULT LED status on the controller front panel.</li><li>Open <b>TIA Portal</b>, navigate to Diagnostic Buffer, and read error register entries.</li><li>Ensure hardware scan cycles remain below 150ms thresholds.</li></ol>',
      category: 'OT Automation',
      tags: ['Siemens', 'PLC', 'Industrial'],
      author: { id: 'sys', fullName: 'Sarah Jenkins' },
      status: 'published',
      viewCount: 142,
      helpfulCount: 38,
      purdueLayers: [1],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'kb-2',
      title: 'Industrial DMZ Firewall Configuration (PA-220)',
      slug: 'palo-alto-dmz-config',
      excerpt:
        'Firewall rules and port whitelists required to isolate SCADA and Modbus TCP traffic between IT and OT networks.',
      content:
        '<h3>DMZ Architecture</h3><p>Network segmentation between IT and OT interfaces requires explicit firewall allow rules.</p><h3>Port Whitelist</h3><ul><li><b>Port 502 (Modbus TCP)</b>: SCADA Host to L1 PLC IP interfaces only.</li><li><b>Port 44818 (EtherNet/IP)</b>: Restrict traffic flow to read-only register groups.</li></ul>',
      category: 'IT Networking',
      tags: ['Firewall', 'Security', 'DMZ'],
      author: { id: 'sys', fullName: 'David Chen' },
      status: 'published',
      viewCount: 98,
      helpfulCount: 29,
      purdueLayers: [3],
      createdAt: new Date().toISOString(),
    },
  ]);

  const { mode: theme, toggleTheme, isDark } = useGlobalTheme();

  // Queries
  const { data: tickets = [] } = useQuery<Ticket[]>({
    queryKey: ['tickets', deptContext, selectedTenant],
    queryFn: async () => {
      try {
        const { data } = await api.get<Ticket[]>('/tickets', {
          params: {
            departmentId: deptContext || undefined,
            organizationId: selectedTenant !== 'all' ? selectedTenant : undefined,
          },
        });
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    },
    staleTime: 15000,
    enabled: !!user,
  });

  const { data: adminStats } = useQuery<AdminStats>({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      try {
        const res = await api.get<AdminStats>('/admin/stats');
        return res.data && typeof res.data === 'object' ? res.data : ({} as AdminStats);
      } catch {
        return {} as AdminStats;
      }
    },
    enabled: isAdmin,
    refetchInterval: 30000,
  });

  const { data: departments = [] } = useQuery<Department[]>({
    queryKey: ['departments'],
    queryFn: async () => {
      try {
        const res = await api.get<Department[]>('/admin/departments');
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const { data: customers = [] } = useQuery<CustomerOrganization[]>({
    queryKey: ['customers'],
    queryFn: async () => {
      try {
        const res = await api.get<CustomerOrganization[]>('/customers');
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    enabled: isAdmin || can(Resource.CUSTOMER, Action.READ),
  });

  const { data: assets = [] } = useQuery<ITAsset[]>({
    queryKey: ['assets-overview', selectedTenant],
    queryFn: async () => {
      try {
        const res = await api.get<ITAsset[]>('/assets', {
          params: {
            organizationId: selectedTenant !== 'all' ? selectedTenant : undefined,
          },
        });
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    enabled: can(Resource.ASSET, Action.READ) && !isFinance && !isTelephony,
  });

  // Mutations
  const createTicketMutation = useMutation({
    mutationFn: async (values: Record<string, any>) => api.post('/tickets', values),
    onSuccess: () => {
      message.success('Ticket created successfully');
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets-full'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      setNewTicketModalVisible(false);
      newTicketForm.resetFields();
    },
    onError: (err: any) => {
      message.error(err?.response?.data?.error || 'Failed to create ticket');
    },
  });

  const updateTicketMutation = useMutation({
    mutationFn: async ({ ticketId, payload }: { ticketId: UUID; payload: Record<string, any> }) => {
      const { data } = await api.put<Ticket>(`/tickets/${ticketId}`, payload);
      return data;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets-full'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      if (selectedTicket && String(selectedTicket.id) === String(updated.id)) {
        setSelectedTicket(updated);
      }
      message.success('Ticket updated');
    },
    onError: (err: any) => {
      message.error(err?.response?.data?.error || 'Unable to update ticket');
    },
  });

  // Real-time Socket.IO listener
  useEffect(() => {
    if (!user) return;
    const token = localStorage.getItem('token');
    if (!token) return;
    const wsUrl = import.meta.env.VITE_WS_URL || window.location.origin;
    const socket = io(wsUrl, { auth: { token } });

    if (Array.isArray(departments) && departments.length) {
      departments.forEach((dept) => socket.emit('joinDepartment', dept.id));
      socket.emit('joinDepartment', 'unassigned');
    }

    tickets.forEach((ticket) => socket.emit('joinTicket', ticket.id));

    socket.on('ticket:new', (newTicket: Ticket) => {
      notification.info({
        message: 'New Ticket Submitted',
        description: `${newTicket.ticketKey || `#${newTicket.id}`}: ${newTicket.title}`,
        placement: 'topRight',
        duration: 5,
      });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets-full'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    });

    socket.on('message:new', (newMsg: any) => {
      if (newMsg.senderId === user.id) return;
      notification.info({
        message: 'New Ticket Message',
        description: `Ticket #${newMsg.ticketId}: "${String(newMsg.body || '').slice(0, 60)}"`,
        placement: 'topRight',
        duration: 4,
      });
      queryClient.invalidateQueries({ queryKey: ['messages', newMsg.ticketId] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    });

    return () => {
      socket.disconnect();
    };
  }, [departments, tickets, user, queryClient]);

  // Keyboard shortcut Ctrl/Cmd + K
  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteVisible((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  // Derived data
  const scopedTickets = useMemo(() => {
    if (!deptContext) return tickets;
    return tickets.filter(
      (t) => t.assignedDeptId === deptContext || t.assignedDept?.id === deptContext
    );
  }, [tickets, deptContext]);

  const ticketStats = useMemo(() => {
    const total = scopedTickets.length;
    const open = scopedTickets.filter((t) => !isTicketResolvedStatus(t.status)).length;
    const critical = scopedTickets.filter(
      (t) => t.priority === 'CRITICAL' && !isTicketResolvedStatus(t.status)
    ).length;
    const completed = scopedTickets.filter((t) => isTicketResolvedStatus(t.status)).length;
    const breached = scopedTickets.filter(
      (t) => t.slaStatus === 'BREACHED' && !isTicketResolvedStatus(t.status)
    ).length;
    return { total, open, critical, completed, breached };
  }, [scopedTickets]);

  const assetTicketMap = useMemo(() => {
    const map = new Map<string, Ticket>();
    tickets.forEach((t) => {
      if (!isTicketResolvedStatus(t.status) && t.otAssetTag) {
        map.set(t.otAssetTag, t);
      }
    });
    return map;
  }, [tickets]);

  const activeAlerts = useMemo(
    () =>
      tickets
        .filter((t) => !isTicketResolvedStatus(t.status) && t.priority === 'CRITICAL')
        .slice(0, 5),
    [tickets]
  );

  const handleCreateArticle = useCallback(
    (values: any) => {
      const newArt: KbArticle = {
        id: 'kb-' + Math.random().toString(36).substring(2, 9),
        title: values.title,
        slug: String(values.title || '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-'),
        excerpt: values.excerpt,
        content: values.content,
        category: values.category,
        tags: values.tags
          ? String(values.tags)
              .split(',')
              .map((t: string) => t.trim())
              .filter(Boolean)
          : [],
        author: { id: user?.id || 'sys', fullName: user?.fullName || 'Support Engineer' },
        status: 'published',
        viewCount: 0,
        helpfulCount: 0,
        purdueLayers: [1],
        createdAt: new Date().toISOString(),
      };
      setKbArticles((prev) => [newArt, ...prev]);
      setNewArticleModalVisible(false);
      articleForm.resetFields();
      message.success('Knowledge base article published');
    },
    [user, articleForm]
  );

  const cardBg = isDark ? '#0f172a' : '#ffffff';
  const borderCol = isDark ? '#1e293b' : '#e2e8f0';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';

  const renderAnalytics = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <CustomerSatisfactionCard />

      <Row gutter={[20, 20]}>
        <Col xs={24}>
          <Card
            title={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <ControlOutlined style={{ color: '#2563eb' }} />
                <span>Monitored IT &amp; OT Infrastructure Assets</span>
              </span>
            }
            variant="borderless"
            style={{ borderRadius: 12, background: cardBg, border: `1px solid ${borderCol}` }}
          >
            {assets.length === 0 ? (
              <EmptyState
                title="No assets registered in current scope"
                description="Register infrastructure nodes in the Asset Register to correlate incidents against live hardware."
              />
            ) : (
              <Row gutter={[16, 16]}>
                {assets.slice(0, 12).map((asset) => {
                  const activeTicket = assetTicketMap.get(asset.assetTag);
                  const isDegraded =
                    Boolean(activeTicket) ||
                    asset.status === 'DEGRADED' ||
                    asset.status === 'OFFLINE';
                  return (
                    <Col xs={24} sm={12} md={8} lg={6} key={asset.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (activeTicket) {
                            setSelectedTicket(activeTicket);
                          } else {
                            message.info(
                              `${asset.name} (${asset.assetTag}) status: ${asset.status}`
                            );
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && activeTicket) setSelectedTicket(activeTicket);
                        }}
                        style={{
                          borderRadius: 10,
                          border: isDegraded ? '1px solid #fecaca' : `1px solid ${borderCol}`,
                          background: isDegraded
                            ? isDark
                              ? 'rgba(220, 38, 38, 0.08)'
                              : '#fef2f2'
                            : isDark
                              ? '#1e293b'
                              : '#f8fafc',
                          padding: '14px 16px',
                          cursor: 'pointer',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 6,
                          }}
                        >
                          <span
                            className="tabular-nums"
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: 12,
                              fontWeight: 700,
                              color: isDegraded ? '#dc2626' : '#2563eb',
                            }}
                          >
                            {asset.assetTag}
                          </span>
                          <Tag
                            color={isDegraded ? 'red' : 'green'}
                            style={{ margin: 0, borderRadius: 6, fontSize: 11 }}
                          >
                            {activeTicket ? 'INCIDENT' : asset.status}
                          </Tag>
                        </div>
                        <div style={{ fontWeight: 600, fontSize: 13, color: textPrimary }}>
                          {asset.name}
                        </div>
                        <div style={{ fontSize: 12, color: textMuted, marginTop: 4 }}>
                          {asset.manufacturer} · {asset.ipAddress || asset.location}
                        </div>
                      </div>
                    </Col>
                  );
                })}
              </Row>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={16}>
          <Card
            title="Department Ticket Distribution"
            variant="borderless"
            style={{
              borderRadius: 12,
              height: '100%',
              background: cardBg,
              border: `1px solid ${borderCol}`,
            }}
          >
            {adminStats?.byDept && adminStats.byDept.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {adminStats.byDept.map((item) => {
                  const percentage =
                    adminStats.total > 0 ? Math.round((item.count / adminStats.total) * 100) : 0;
                  return (
                    <div key={item.dept}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          marginBottom: 6,
                        }}
                      >
                        <Text strong>{item.dept}</Text>
                        <Text type="secondary" className="tabular-nums">
                          {item.count} tickets ({percentage}%)
                        </Text>
                      </div>
                      <Progress percent={percentage} strokeColor="#2563eb" showInfo={false} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: 24, color: textMuted }}>
                No department distribution data available.
              </div>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={8}>
          <Card
            title="Scoped Queue Summary"
            variant="borderless"
            style={{
              borderRadius: 12,
              height: '100%',
              background: cardBg,
              border: `1px solid ${borderCol}`,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <div>
                  <Text strong style={{ fontSize: 14, display: 'block' }}>
                    SLA Compliance Rate
                  </Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Target threshold: 90%+
                  </Text>
                </div>
                <Progress
                  type="circle"
                  percent={
                    ticketStats.total > 0
                      ? Math.round(
                          ((ticketStats.total - ticketStats.breached) / ticketStats.total) * 100
                        )
                      : 100
                  }
                  width={54}
                  strokeColor="#16a34a"
                />
              </div>
              <Divider style={{ margin: 0 }} />
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <div>
                  <Text strong style={{ fontSize: 14, display: 'block' }}>
                    Resolved Volume
                  </Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Resolved &amp; closed cases
                  </Text>
                </div>
                <Text
                  strong
                  className="tabular-nums"
                  style={{ fontSize: 18, color: '#2563eb', fontFamily: 'var(--font-mono)' }}
                >
                  {ticketStats.completed} / {ticketStats.total}
                </Text>
              </div>
              <Divider style={{ margin: 0 }} />
              <div
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <div>
                  <Text strong style={{ fontSize: 14, display: 'block' }}>
                    Critical Incidents
                  </Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Active P1 cases
                  </Text>
                </div>
                <Badge count={ticketStats.critical} style={{ backgroundColor: '#dc2626' }} />
              </div>
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );

  const renderKnowledgeBase = () => {
    let filteredArts = kbArticles;
    if (kbSearchQuery.trim()) {
      const q = kbSearchQuery.toLowerCase();
      filteredArts = filteredArts.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.excerpt.toLowerCase().includes(q) ||
          a.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    if (kbSelectedTag) {
      filteredArts = filteredArts.filter((a) => a.tags.includes(kbSelectedTag));
    }

    return (
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 20,
            background: cardBg,
            padding: '14px 20px',
            borderRadius: 12,
            border: `1px solid ${borderCol}`,
          }}
        >
          <Space size="middle" wrap>
            <Input
              placeholder="Search knowledge base..."
              prefix={<SearchOutlined style={{ color: textMuted }} />}
              value={kbSearchQuery}
              onChange={(e) => setKbSearchQuery(e.target.value)}
              style={{ width: 280, borderRadius: 8 }}
              allowClear
            />
            {kbSelectedTag && (
              <Tag closable onClose={() => setKbSelectedTag(null)} color="blue">
                Tag: {kbSelectedTag}
              </Tag>
            )}
          </Space>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setNewArticleModalVisible(true)}
            style={{ background: '#2563eb', borderColor: '#2563eb' }}
          >
            Publish Article
          </Button>
        </div>

        <Row gutter={[20, 20]}>
          {filteredArts.map((art) => (
            <Col xs={24} md={12} key={art.id}>
              <Card
                hoverable
                style={{
                  borderRadius: 12,
                  border: `1px solid ${borderCol}`,
                  background: cardBg,
                }}
                actions={[
                  <Button
                    key="read"
                    type="link"
                    icon={<EyeOutlined />}
                    onClick={() => setViewingArticle(art)}
                  >
                    Read Full Article
                  </Button>,
                  <Space key="helpful" style={{ fontSize: 12, color: textMuted }}>
                    <CheckCircleOutlined style={{ color: '#16a34a' }} />
                    <span className="tabular-nums">{art.helpfulCount} helpful</span>
                  </Space>,
                ]}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                    fontSize: 12,
                    color: textMuted,
                  }}
                >
                  <span style={{ fontWeight: 600, color: '#2563eb' }}>{art.category}</span>
                  <span>Purdue Layer {art.purdueLayers[0]}</span>
                </div>
                <Title level={4} style={{ margin: '0 0 8px 0', fontSize: 16, color: textPrimary }}>
                  {art.title}
                </Title>
                <Paragraph style={{ color: textMuted, fontSize: 13, minHeight: 40, marginBottom: 12 }}>
                  {art.excerpt}
                </Paragraph>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
                  {art.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setKbSelectedTag(tag)}
                      style={{
                        background: isDark ? '#1e293b' : '#f8fafc',
                        border: `1px solid ${borderCol}`,
                        borderRadius: 6,
                        padding: '2px 8px',
                        fontSize: 12,
                        color: textMuted,
                        cursor: 'pointer',
                      }}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </Card>
            </Col>
          ))}
        </Row>

        <Drawer
          title={viewingArticle?.title}
          width={640}
          onClose={() => setViewingArticle(null)}
          open={!!viewingArticle}
          destroyOnHidden
        >
          {viewingArticle && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 16,
                }}
              >
                <Space>
                  <Avatar style={{ backgroundColor: '#2563eb' }} icon={<UserOutlined />} />
                  <div>
                    <Text strong style={{ display: 'block' }}>
                      {viewingArticle.author.fullName}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Published {new Date(viewingArticle.createdAt).toLocaleDateString()}
                    </Text>
                  </div>
                </Space>
                <Tag color="blue" style={{ borderRadius: 6 }}>
                  Purdue Layer {viewingArticle.purdueLayers[0]}
                </Tag>
              </div>
              <Divider style={{ margin: '12px 0' }} />
              <div
                style={{ lineHeight: 1.75, fontSize: 14, color: textPrimary }}
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(viewingArticle.content) }}
              />
              <Divider />
              <div style={{ textAlign: 'center', padding: '10px 0' }}>
                <Text style={{ display: 'block', marginBottom: 12 }}>
                  Was this article helpful to resolve your incident?
                </Text>
                <Space size="middle">
                  <Button
                    type="primary"
                    icon={<CheckCircleOutlined />}
                    style={{ background: '#16a34a', borderColor: '#16a34a' }}
                    onClick={() => {
                      message.success('Feedback recorded');
                      setKbArticles((prev) =>
                        prev.map((a) =>
                          a.id === viewingArticle.id
                            ? { ...a, helpfulCount: a.helpfulCount + 1 }
                            : a
                        )
                      );
                    }}
                  >
                    Yes, Helpful
                  </Button>
                  <Button
                    icon={<ExclamationCircleOutlined />}
                    onClick={() => message.info('Feedback recorded for engineering review.')}
                  >
                    Needs Update
                  </Button>
                </Space>
              </div>
            </div>
          )}
        </Drawer>

        <Modal
          title="Publish Technical Guide"
          open={newArticleModalVisible}
          onCancel={() => setNewArticleModalVisible(false)}
          footer={null}
          destroyOnHidden
        >
          <Form form={articleForm} layout="vertical" onFinish={handleCreateArticle}>
            <Form.Item name="title" label="Article Title" rules={[{ required: true }]}>
              <Input placeholder="e.g., Modbus Port Whitelisting" />
            </Form.Item>
            <Form.Item name="excerpt" label="Brief Summary" rules={[{ required: true }]}>
              <Input placeholder="Short overview of the guideline..." />
            </Form.Item>
            <Form.Item name="category" label="Category Domain" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="OT Automation">OT Automation</Select.Option>
                <Select.Option value="IT Networking">IT Networking</Select.Option>
                <Select.Option value="Cyber Security">Cyber Security</Select.Option>
              </Select>
            </Form.Item>
            <Form.Item name="tags" label="Metadata Tags (comma separated)" rules={[{ required: true }]}>
              <Input placeholder="Siemens, PLC, L1" />
            </Form.Item>
            <Form.Item name="content" label="HTML Content Guide" rules={[{ required: true }]}>
              <Input.TextArea rows={6} placeholder="<h3>Troubleshooting</h3><p>Procedure details...</p>" />
            </Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              block
              style={{ background: '#2563eb', borderColor: '#2563eb', height: 40 }}
            >
              Publish Guidelines
            </Button>
          </Form>
        </Modal>
      </div>
    );
  };

  const renderSettings = () => (
    <Card
      style={{
        borderRadius: 12,
        background: cardBg,
        border: `1px solid ${borderCol}`,
      }}
      title={
        <Space>
          <SettingOutlined style={{ color: '#2563eb' }} />
          <span>System Settings &amp; Operational Preferences</span>
        </Space>
      }
    >
      <Row gutter={[24, 24]}>
        <Col xs={24} md={12}>
          <Title level={5} style={{ color: textPrimary }}>
            ITSM SLA Policy Matrix
          </Title>
          <Paragraph type="secondary">
            Active response &amp; resolution thresholds enforced across ticket ingestion and escalation.
          </Paragraph>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
            <div>
              P1 Critical Target: <strong className="tabular-nums">{SLA_HOURS_BY_PRIORITY.CRITICAL} hour</strong>
            </div>
            <div>
              P2 High Target: <strong className="tabular-nums">{SLA_HOURS_BY_PRIORITY.HIGH} hours</strong>
            </div>
            <div>
              P3 Medium Target: <strong className="tabular-nums">{SLA_HOURS_BY_PRIORITY.MEDIUM} hours</strong>
            </div>
            <div>
              P4 Low Target: <strong className="tabular-nums">{SLA_HOURS_BY_PRIORITY.LOW} hours</strong>
            </div>
          </div>
        </Col>
        <Col xs={24} md={12}>
          <Title level={5} style={{ color: textPrimary }}>
            Organization Tenant Boundary
          </Title>
          <Paragraph type="secondary">
            Scope dashboards, analytics, and ticket queues to a specific client organization.
          </Paragraph>
          <Select
            value={selectedTenant}
            onChange={(val) => setSelectedTenant(val)}
            style={{ width: '100%' }}
            disabled={!isAdmin}
          >
            <Select.Option value="all">All Organizations</Select.Option>
            {customers.map((c) => (
              <Select.Option key={c.id} value={c.id}>
                {c.name}
              </Select.Option>
            ))}
          </Select>
        </Col>
      </Row>
    </Card>
  );

  const renderSiderMenu = useMemo(
    () =>
      [
        !isFinance &&
          !isAuditor &&
          !isTelephony && {
            key: 'overview',
            icon: <DashboardOutlined />,
            label: 'Overview',
          },
        can(Resource.ASSET, Action.READ) &&
          !isFinance &&
          !isTelephony && {
            key: 'assets',
            icon: <DesktopOutlined />,
            label: 'Assets',
          },
        can(Resource.TICKET, Action.READ) && {
          key: 'tickets',
          icon: <TeamOutlined />,
          label: 'Assistance / Tickets',
        },
        !isFinance &&
          !isAuditor &&
          can(Resource.TICKET, Action.READ) && {
            key: 'critical_incidents',
            icon: <FireOutlined style={{ color: '#dc2626' }} />,
            label: 'Critical Incidents',
          },
        !isFinance &&
          !isAuditor &&
          !isTelephony &&
          can(Resource.TICKET, Action.READ) && {
            key: 'problems_changes',
            icon: <BugOutlined />,
            label: 'Problems & Changes',
          },
        can(Resource.MESSAGE, Action.READ) &&
          !isFinance &&
          !isAuditor && {
            key: 'chat',
            icon: <MessageOutlined />,
            label: 'Live Chat',
          },
        can(Resource.CALL_LOG, Action.READ) && {
          key: 'calls',
          icon: <PhoneOutlined />,
          label: 'Calls & Callbacks',
        },
        (can(Resource.WORK_ORDER, Action.READ) || isFieldTech || isDeptManager || isAdmin) &&
          !isFinance &&
          !isTelephony && {
            key: 'field_service',
            icon: <ToolOutlined />,
            label: 'Field Dispatch',
          },
        can(Resource.USER, Action.READ) && {
          key: 'agents',
          icon: <UserOutlined />,
          label: 'Agents',
        },
        can(Resource.DEPARTMENT, Action.READ) && {
          key: 'support_groups',
          icon: <ApartmentOutlined />,
          label: 'Support Groups',
        },
        can(Resource.DEPARTMENT, Action.READ) && {
          key: 'departments',
          icon: <TagsOutlined />,
          label: 'Departments',
        },
        can(Resource.USER, Action.READ) && {
          key: 'users',
          icon: <TeamOutlined />,
          label: 'Users / Persons',
        },
        can(Resource.CUSTOMER, Action.READ) && {
          key: 'customers',
          icon: <BankOutlined />,
          label: 'Organizations',
        },
        can(Resource.ASSET, Action.READ) &&
          !isFinance &&
          !isTelephony && {
            key: 'servers',
            icon: <CloudServerOutlined />,
            label: 'Servers',
          },
        can(Resource.ASSET, Action.READ) &&
          !isFinance &&
          !isTelephony && {
            key: 'applications',
            icon: <AppstoreOutlined />,
            label: 'Applications',
          },
        can(Resource.ASSET, Action.READ) &&
          !isFinance &&
          !isTelephony && {
            key: 'locations',
            icon: <EnvironmentOutlined />,
            label: 'Locations',
          },
        (can(Resource.CONTRACT, Action.READ) || isFinance || isAdmin || isAuditor) && {
          key: 'contracts',
          icon: <FileProtectOutlined />,
          label: 'Contracts & SLA',
        },
        (can(Resource.INVOICE, Action.READ) ||
          can(Resource.PAYMENT, Action.READ) ||
          isFinance ||
          isAdmin ||
          isAuditor) && {
          key: 'finance',
          icon: <DollarOutlined />,
          label: 'Financials & Invoices',
        },
        {
          key: 'kb',
          icon: <BookOutlined />,
          label: 'Knowledge Base',
        },
        can(Resource.REPORT, Action.READ) && {
          key: 'analytics',
          icon: <BarChartOutlined />,
          label: 'Reports & Analytics',
        },
        (isSuperAdmin || isAdmin) && {
          key: 'administration',
          icon: <ThunderboltOutlined />,
          label: 'Administration & RBAC',
        },
        (isSuperAdmin || isAdmin || isAuditor) && {
          key: 'system_health',
          icon: <HeartOutlined />,
          label: 'System Health & DR',
        },
        (can(Resource.AUDIT_LOG, Action.READ) || isSuperAdmin || isAdmin || isAuditor) && {
          key: 'audit_logs',
          icon: <HistoryOutlined />,
          label: 'Audit Logs',
        },
        {
          key: 'settings',
          icon: <SettingOutlined />,
          label: 'Settings',
        },
        { type: 'divider' },
        {
          key: 'logout',
          icon: <LogoutOutlined style={{ color: '#dc2626' }} />,
          label: <span style={{ color: '#dc2626' }}>Sign Out</span>,
        },
      ].filter(Boolean) as any[],
    [isAdmin, isSuperAdmin, isFinance, isAuditor, isDeptManager, isTelephony, isFieldTech, can]
  );

  useEffect(() => {
    const allowedKeys = new Set(renderSiderMenu.map((m: any) => m.key).filter(Boolean));
    const defaultForRole = isFinance
      ? 'finance'
      : isAuditor
        ? 'audit_logs'
        : isTelephony
          ? 'calls'
          : isFieldTech
            ? 'field_service'
            : ['AGENT_L1', 'AGENT_L2', 'AGENT_L3', 'AGENT'].includes(role || '')
              ? 'tickets'
              : 'overview';
    if (!allowedKeys.has(activeKey)) {
      setActiveKey(
        allowedKeys.has(defaultForRole)
          ? defaultForRole
          : renderSiderMenu[0]?.key || 'tickets'
      );
    }
  }, [role, renderSiderMenu, activeKey, isFinance, isAuditor, isTelephony, isFieldTech]);

  useEffect(() => {
    if (isFinance) setActiveKey('finance');
    else if (isAuditor) setActiveKey('audit_logs');
    else if (isTelephony) setActiveKey('calls');
    else if (isFieldTech) setActiveKey('field_service');
    else if (['AGENT_L1', 'AGENT_L2', 'AGENT_L3', 'AGENT'].includes(role || ''))
      setActiveKey('tickets');
    else setActiveKey('overview');
  }, [user?.role]);

  const renderAlertsPopover = useCallback(
    () => (
      <div style={{ width: 320 }} role="region" aria-label="Critical incident alerts">
        <div
          style={{
            fontWeight: 600,
            paddingBottom: 8,
            borderBottom: `1px solid ${borderCol}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            color: textPrimary,
          }}
        >
          <span>Critical Incidents (P1)</span>
          <Badge count={activeAlerts.length} style={{ backgroundColor: '#dc2626' }} />
        </div>
        <div style={{ maxHeight: 260, overflowY: 'auto', paddingTop: 8 }} role="list">
          {activeAlerts.length > 0 ? (
            activeAlerts.map((t) => (
              <div
                key={t.id}
                role="listitem"
                style={{
                  padding: '10px 12px',
                  borderBottom: `1px solid ${borderCol}`,
                  cursor: 'pointer',
                }}
                onClick={() => setSelectedTicket(t)}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedTicket(t)}
                tabIndex={0}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 4,
                  }}
                >
                  <span
                    className="tabular-nums"
                    style={{
                      fontSize: 11,
                      color: '#dc2626',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 600,
                    }}
                  >
                    {t.ticketKey}
                  </span>
                  <Tag color="red" style={{ fontSize: 10, margin: 0 }}>
                    CRITICAL
                  </Tag>
                </div>
                <div style={{ fontWeight: 600, fontSize: 13, color: textPrimary, marginBottom: 2 }}>
                  {t.title}
                </div>
                <div style={{ fontSize: 11, color: textMuted }}>
                  {t.assignedDept?.name || 'Unassigned'} · {formatDate(t.createdAt, { relative: true })}
                </div>
              </div>
            ))
          ) : (
            <div style={{ textAlign: 'center', padding: '20px 0', color: textMuted, fontSize: 13 }}>
              <CheckCircleOutlined
                style={{ fontSize: 22, marginBottom: 8, display: 'block', color: '#16a34a' }}
              />
              No active P1 incidents
            </div>
          )}
        </div>
      </div>
    ),
    [activeAlerts, borderCol, textPrimary, textMuted]
  );

  return (
    <>
      <Layout style={{ minHeight: '100vh', background: isDark ? '#020617' : '#f8fafc' }}>
        <Sider
          collapsible
          breakpoint="lg"
          onBreakpoint={(broken) => setCollapsed(broken)}
          collapsed={collapsed}
          onCollapse={(value) => setCollapsed(value)}
          theme={isDark ? 'dark' : 'light'}
          width={248}
          collapsedWidth={76}
          style={{
            zIndex: 50,
            background: cardBg,
            borderRight: `1px solid ${borderCol}`,
          }}
          aria-label="Main navigation"
        >
          <div
            style={{
              height: 64,
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'flex-start',
              padding: `0 ${collapsed ? 0 : 18}px`,
              background: cardBg,
              borderBottom: `1px solid ${borderCol}`,
              gap: 10,
            }}
          >
            <img
              src="/logo-itbox.png"
              alt="ITBOX Support Pro"
              style={{ width: 28, height: 28, objectFit: 'contain' }}
            />
            {!collapsed && (
              <span
                className="font-display"
                style={{
                  color: textPrimary,
                  fontWeight: 800,
                  fontSize: 15,
                  letterSpacing: '-0.02em',
                  whiteSpace: 'nowrap',
                }}
              >
                ITBOX Support Pro
              </span>
            )}
          </div>

          <Menu
            theme={isDark ? 'dark' : 'light'}
            mode="inline"
            selectedKeys={[activeKey]}
            style={{ background: 'transparent', border: 'none', padding: '10px 0 56px' }}
            onClick={({ key }) => {
              if (key === 'logout') {
                Modal.confirm({
                  title: 'Sign Out',
                  content: 'Are you sure you want to end your session?',
                  okText: 'Sign Out',
                  cancelText: 'Cancel',
                  onOk: logout,
                });
              } else {
                if (key !== 'tickets') {
                  setTicketFilterPreset(null);
                }
                setActiveKey(key);
              }
            }}
            items={renderSiderMenu}
          />
        </Sider>

        <Layout style={{ background: isDark ? '#020617' : '#f8fafc' }}>
          <Header
            style={{
              background: cardBg,
              padding: '0 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 24,
              position: 'sticky',
              top: 0,
              zIndex: 40,
              height: 64,
              borderBottom: `1px solid ${borderCol}`,
            }}
            role="banner"
          >
            {/* Zone 1: Contextual Page Heading */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <span style={{ fontSize: 12, color: textMuted, whiteSpace: 'nowrap' }}>
                ITBOX
              </span>
              <span style={{ fontSize: 12, color: textMuted }}>/</span>
              <Title
                level={4}
                style={{
                  margin: 0,
                  fontSize: 16,
                  fontWeight: 700,
                  color: textPrimary,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {PAGE_TITLES[activeKey] || 'Operations'}
              </Title>
            </div>

            {/* Zone 2: Quick Search Trigger */}
            <button
              type="button"
              onClick={() => setPaletteVisible(true)}
              aria-label="Open command palette"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 12px',
                borderRadius: 8,
                border: `1px solid ${borderCol}`,
                background: isDark ? '#1e293b' : '#f8fafc',
                color: textMuted,
                fontSize: 12,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <Search size={13} />
              <span>Quick Search</span>
              <kbd
                style={{
                  padding: '1px 5px',
                  borderRadius: 4,
                  border: `1px solid ${borderCol}`,
                  background: cardBg,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                }}
              >
                Ctrl+K
              </kbd>
            </button>

            {/* Zone 3: Organization Scope, Primary CTA & Account */}
            <Space size={10} align="center" style={{ flexShrink: 0 }}>
              {isAdmin && customers.length > 0 && (
                <Select
                  value={selectedTenant}
                  onChange={setSelectedTenant}
                  style={{ width: 175 }}
                  size="middle"
                  aria-label="Organization scope"
                >
                  <Select.Option value="all">All Organizations</Select.Option>
                  {customers.map((c) => (
                    <Select.Option key={c.id} value={c.id}>
                      {c.name}
                    </Select.Option>
                  ))}
                </Select>
              )}

              {can(Resource.TICKET, Action.CREATE) && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => setNewTicketModalVisible(true)}
                  className="whitespace-nowrap shrink-0"
                  style={{
                    background: '#2563eb',
                    borderColor: '#2563eb',
                    fontWeight: 500,
                  }}
                >
                  New Ticket
                </Button>
              )}

              <Popover
                content={renderAlertsPopover()}
                trigger="click"
                placement="bottomRight"
                arrow={false}
              >
                <Badge count={activeAlerts.length} offset={[-2, 6]}>
                  <Button
                    shape="circle"
                    icon={<BellOutlined />}
                    type="text"
                    aria-label={`Critical alerts: ${activeAlerts.length}`}
                    style={{ color: textMuted }}
                  />
                </Badge>
              </Popover>

              <Tooltip title={`Switch to ${isDark ? 'light' : 'dark'} mode`}>
                <Button
                  shape="circle"
                  icon={isDark ? <SunOutlined /> : <MoonOutlined />}
                  type="text"
                  onClick={toggleTheme}
                  aria-label={`Toggle theme: currently ${theme} mode`}
                  style={{ color: isDark ? '#fbbf24' : textMuted }}
                />
              </Tooltip>

              <Space size={8} style={{ paddingLeft: 4 }}>
                <Avatar
                  size="small"
                  icon={<UserOutlined />}
                  style={{ backgroundColor: '#2563eb' }}
                />
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: textPrimary,
                    maxWidth: 130,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {user?.fullName || user?.email}
                </Text>
              </Space>
            </Space>
          </Header>

          <Content
            style={{
              padding: 24,
              minHeight: 'calc(100vh - 64px)',
              overflowY: 'auto',
              background: isDark ? '#020617' : '#f8fafc',
            }}
            role="main"
          >
            {activeKey === 'overview' && (
              <EnterpriseDashboard
                darkMode={isDark}
                selectedDept={deptContext}
                onDeptChange={(val: string) => {
                  setDeptContext(val);
                  if (val) localStorage.setItem('adminDeptContext', val);
                  else localStorage.removeItem('adminDeptContext');
                }}
                selectedGroup={selectedGroupFilter}
                onGroupChange={setSelectedGroupFilter}
                selectedTimeRange={selectedDateRange}
                onTimeRangeChange={setSelectedDateRange}
                selectedTenant={selectedTenant === 'all' ? '' : selectedTenant}
                onOpenCreateTicket={() => setNewTicketModalVisible(true)}
                onSelectTicket={(t) => {
                  const fullTicket = tickets.find((item) => item.id === t.id);
                  setSelectedTicket((fullTicket || t) as Ticket);
                }}
                onDrillDown={(preset) => {
                  setTicketFilterPreset(preset);
                  setActiveKey('tickets');
                }}
                onFilterSelect={(key, value) => {
                  if (key === 'tab') {
                    setActiveKey(value);
                  } else if (key === 'status') {
                    setTicketFilterPreset({ status: value });
                    setActiveKey('tickets');
                  } else if (key === 'view') {
                    setTicketFilterPreset(null);
                    setActiveKey('tickets');
                  }
                }}
                onNavigateToTickets={(preset) => {
                  setTicketFilterPreset(preset ? { status: preset } : null);
                  setActiveKey('tickets');
                }}
              />
            )}

            {activeKey === 'assets' && <AssetRegister darkMode={isDark} />}
            {activeKey === 'tickets' && (
              <TicketManagement
                darkMode={isDark}
                initialFilter={ticketFilterPreset}
                selectedTenant={selectedTenant === 'all' ? '' : selectedTenant}
                onOpenCreateTicket={() => setNewTicketModalVisible(true)}
                currentUser={user}
              />
            )}
            {activeKey === 'critical_incidents' && (
              <TicketManagement
                darkMode={isDark}
                initialPriority="CRITICAL"
                selectedTenant={selectedTenant === 'all' ? '' : selectedTenant}
                onOpenCreateTicket={() => setNewTicketModalVisible(true)}
                currentUser={user}
              />
            )}
            {activeKey === 'problems_changes' && <ProblemChangeManagement darkMode={isDark} />}
            {activeKey === 'chat' && (
              <Card style={{ borderRadius: 12, background: cardBg, border: `1px solid ${borderCol}` }}>
                <TicketChat ticketId={Number(tickets[0]?.id || 1)} />
              </Card>
            )}
            {activeKey === 'calls' && <TelephonyCallCenter darkMode={isDark} />}
            {activeKey === 'field_service' && <FieldServiceDispatch darkMode={isDark} />}
            {activeKey === 'agents' && <UsersDirectory darkMode={isDark} filterRole="AGENT" />}
            {activeKey === 'support_groups' && <SupportGroupsManagement darkMode={isDark} />}
            {activeKey === 'departments' && <DepartmentsCategories darkMode={isDark} />}
            {activeKey === 'users' && <UsersDirectory darkMode={isDark} filterRole="ALL" />}
            {activeKey === 'customers' && <CustomerManagement darkMode={isDark} />}
            {activeKey === 'servers' && <InfrastructureCMDB darkMode={isDark} defaultTab="servers" />}
            {activeKey === 'applications' && (
              <InfrastructureCMDB darkMode={isDark} defaultTab="applications" />
            )}
            {activeKey === 'locations' && (
              <InfrastructureCMDB darkMode={isDark} defaultTab="locations" />
            )}
            {activeKey === 'contracts' && <ContractsBilling darkMode={isDark} />}
            {activeKey === 'finance' && <FinanceDashboard />}
            {activeKey === 'kb' && renderKnowledgeBase()}
            {activeKey === 'analytics' && renderAnalytics()}
            {activeKey === 'administration' && (isSuperAdmin || isAdmin) && (
              <Tabs
                defaultActiveKey="permissions"
                items={[
                  {
                    key: 'permissions',
                    label: 'Role Permissions Policy Matrix',
                    children: <RolePermissionsManager />,
                  },
                  {
                    key: 'automation',
                    label: 'Automation & SLA Rules',
                    children: <AutomationEngine darkMode={isDark} />,
                  },
                ]}
              />
            )}
            {activeKey === 'system_health' && (isSuperAdmin || isAdmin || isAuditor) && (
              <SystemHealthDashboard darkMode={isDark} />
            )}
            {activeKey === 'audit_logs' &&
              (can(Resource.AUDIT_LOG, Action.READ) || isSuperAdmin || isAdmin || isAuditor) && (
                <AuditLogViewer />
              )}
            {activeKey === 'settings' && renderSettings()}
          </Content>
        </Layout>

        {/* QUICK CREATE TICKET MODAL */}
        <Modal
          title="Create Support Ticket"
          open={newTicketModalVisible}
          onCancel={() => {
            setNewTicketModalVisible(false);
            newTicketForm.resetFields();
          }}
          footer={null}
          destroyOnHidden
        >
          <Form
            form={newTicketForm}
            layout="vertical"
            onFinish={(values) => createTicketMutation.mutate(values)}
            style={{ marginTop: 12 }}
          >
            <Form.Item
              name="title"
              label="Ticket Title"
              rules={[{ required: true, message: 'Title is required' }]}
            >
              <Input placeholder="e.g. PLC-002 Communication Timeout on Line 3" />
            </Form.Item>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="priority" label="Priority" initialValue="MEDIUM" rules={[{ required: true }]}>
                  <Select>
                    {PRIORITY_OPTIONS.map((opt) => (
                      <Select.Option key={opt.value} value={opt.value}>
                        {opt.label}
                      </Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="assignedDeptId" label="Department">
                  <Select allowClear placeholder="Select department">
                    {departments.map((d) => (
                      <Select.Option key={d.id} value={d.id}>
                        {d.name}
                      </Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="category" label="Category" initialValue="General Support">
                  <Input placeholder="e.g. SCADA, IAM, Network" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="otAssetTag" label="Asset Tag (Optional)">
                  <Input placeholder="e.g. PLC-001, SRV-02" />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item name="description" label="Incident Description" rules={[{ required: true }]}>
              <Input.TextArea
                rows={4}
                placeholder="Describe symptoms, affected systems, and initial observations..."
              />
            </Form.Item>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setNewTicketModalVisible(false)}>Cancel</Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={createTicketMutation.isPending}
                style={{ background: '#2563eb', borderColor: '#2563eb' }}
              >
                Create Ticket
              </Button>
            </div>
          </Form>
        </Modal>

        {/* TICKET DETAIL DRAWER */}
        <Drawer
          title={
            selectedTicket && (
              <div>
                <div
                  className="tabular-nums"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: '#2563eb',
                    marginBottom: 4,
                    fontWeight: 600,
                  }}
                >
                  {selectedTicket.ticketKey}
                </div>
                <div style={{ fontWeight: 700, fontSize: 16, color: textPrimary }}>
                  {selectedTicket.title}
                </div>
              </div>
            )
          }
          width={720}
          onClose={() => setSelectedTicket(null)}
          open={!!selectedTicket}
          destroyOnHidden
          extra={
            selectedTicket &&
            canEditTicket(selectedTicket) &&
            !isTicketResolvedStatus(selectedTicket.status) && (
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                loading={updateTicketMutation.isPending}
                onClick={() =>
                  updateTicketMutation.mutate({
                    ticketId: selectedTicket.id,
                    payload: { status: 'RESOLVED' },
                  })
                }
                style={{ background: '#16a34a', borderColor: '#16a34a' }}
              >
                Mark Resolved
              </Button>
            )
          }
          styles={{ body: { padding: 0, background: cardBg } }}
        >
          {selectedTicket && (
            <Tabs
              tabBarStyle={{
                padding: '0 24px',
                borderBottom: `1px solid ${borderCol}`,
                background: isDark ? '#0f172a' : '#f8fafc',
              }}
              items={[
                {
                  key: 'details',
                  label: (
                    <span>
                      <FileTextOutlined /> Details
                    </span>
                  ),
                  children: (
                    <div style={{ padding: 24 }}>
                      <SlaCountdown
                        ticket={selectedTicket}
                        department={selectedTicket.assignedDept}
                      />

                      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
                        <Col span={12}>
                          <Text type="secondary" style={{ fontSize: 11, fontWeight: 600 }}>
                            Status
                          </Text>
                          <div style={{ marginTop: 4 }}>
                            <Select
                              value={selectedTicket.status}
                              onChange={(val: TicketStatus) =>
                                updateTicketMutation.mutate({
                                  ticketId: selectedTicket.id,
                                  payload: { status: val },
                                })
                              }
                              style={{ width: '100%' }}
                              loading={updateTicketMutation.isPending}
                              disabled={!canEditTicket(selectedTicket) || updateTicketMutation.isPending}
                              size="small"
                            >
                              {Object.entries(STATUS_LABELS).map(([key, label]) => (
                                <Select.Option key={key} value={key}>
                                  {label}
                                </Select.Option>
                              ))}
                            </Select>
                          </div>
                        </Col>
                        <Col span={12}>
                          <Text type="secondary" style={{ fontSize: 11, fontWeight: 600 }}>
                            Priority
                          </Text>
                          <div style={{ marginTop: 4 }}>
                            <Select
                              value={selectedTicket.priority}
                              onChange={(val: TicketPriority) =>
                                updateTicketMutation.mutate({
                                  ticketId: selectedTicket.id,
                                  payload: { priority: val },
                                })
                              }
                              style={{ width: '100%' }}
                              loading={updateTicketMutation.isPending}
                              disabled={!canEditTicket(selectedTicket) || updateTicketMutation.isPending}
                              size="small"
                            >
                              {PRIORITY_OPTIONS.map((opt) => (
                                <Select.Option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </Select.Option>
                              ))}
                            </Select>
                          </div>
                        </Col>
                        <Col span={12}>
                          <Text type="secondary" style={{ fontSize: 11, fontWeight: 600 }}>
                            Department
                          </Text>
                          <div style={{ marginTop: 4, fontWeight: 500, color: textPrimary }}>
                            {selectedTicket.assignedDept?.name || 'Unassigned'}
                          </div>
                        </Col>
                        <Col span={12}>
                          <Text type="secondary" style={{ fontSize: 11, fontWeight: 600 }}>
                            Created
                          </Text>
                          <div
                            className="tabular-nums"
                            style={{ marginTop: 4, color: textPrimary }}
                          >
                            {formatDate(selectedTicket.createdAt, { showTime: true })}
                          </div>
                        </Col>
                        {selectedTicket.otAssetTag && (
                          <Col span={12}>
                            <Text type="secondary" style={{ fontSize: 11, fontWeight: 600 }}>
                              Asset Tag
                            </Text>
                            <div style={{ marginTop: 4 }}>
                              <code
                                style={{
                                  background: isDark ? '#1e293b' : '#f1f5f9',
                                  padding: '2px 8px',
                                  borderRadius: 6,
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: 12,
                                }}
                              >
                                {selectedTicket.otAssetTag}
                              </code>
                            </div>
                          </Col>
                        )}
                      </Row>

                      <Divider style={{ margin: '18px 0' }} />

                      <div style={{ marginBottom: 20 }}>
                        <Text
                          type="secondary"
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            display: 'block',
                            marginBottom: 8,
                          }}
                        >
                          Incident Description
                        </Text>
                        <div
                          style={{
                            background: isDark ? '#1e293b' : '#f8fafc',
                            padding: 16,
                            borderRadius: 8,
                            border: `1px solid ${borderCol}`,
                            lineHeight: 1.7,
                            color: textPrimary,
                          }}
                          dangerouslySetInnerHTML={{
                            __html: sanitizeHtml(selectedTicket.description || ''),
                          }}
                        />
                      </div>

                      {selectedTicket.attachments && selectedTicket.attachments.length > 0 && (
                        <div>
                          <Text
                            type="secondary"
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              display: 'block',
                              marginBottom: 8,
                            }}
                          >
                            Attachments ({selectedTicket.attachments.length})
                          </Text>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {selectedTicket.attachments.map((att) => {
                              const filePath = att.storagePath || att.s3Path || '';
                              return (
                                <div
                                  key={att.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '10px 14px',
                                    borderRadius: 8,
                                    border: `1px solid ${borderCol}`,
                                    background: isDark ? '#1e293b' : '#f8fafc',
                                  }}
                                >
                                  <Space>
                                    <FileTextOutlined style={{ color: '#2563eb' }} />
                                    <span style={{ fontWeight: 500, fontSize: 13, color: textPrimary }}>
                                      {att.fileName}
                                    </span>
                                  </Space>
                                  <Space>
                                    <Button
                                      size="small"
                                      icon={<EyeOutlined />}
                                      onClick={() =>
                                        setPreviewFile({ path: filePath, name: att.fileName })
                                      }
                                    >
                                      Preview
                                    </Button>
                                    <Button
                                      size="small"
                                      icon={<DownloadOutlined />}
                                      onClick={() =>
                                        downloadAuthenticatedFile(filePath, att.fileName)
                                      }
                                    >
                                      Download
                                    </Button>
                                  </Space>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'chat',
                  label: (
                    <span>
                      <MessageOutlined /> Conversation
                    </span>
                  ),
                  children: (
                    <Suspense
                      fallback={
                        <div style={{ padding: 24, textAlign: 'center' }}>
                          <Spin />
                        </div>
                      }
                    >
                      <TicketChat ticketId={Number(selectedTicket.id)} />
                    </Suspense>
                  ),
                },
                {
                  key: 'audit',
                  label: (
                    <span>
                      <HistoryOutlined /> Audit Trail
                    </span>
                  ),
                  children: (
                    <Suspense
                      fallback={
                        <div style={{ padding: 24, textAlign: 'center' }}>
                          <Spin />
                        </div>
                      }
                    >
                      <TicketTimeline auditLogs={selectedTicket.auditLogs} />
                    </Suspense>
                  ),
                },
              ]}
            />
          )}
        </Drawer>

        <AuthenticatedPreviewModal
          open={!!previewFile}
          filePath={previewFile?.path || null}
          fileName={previewFile?.name}
          onClose={() => setPreviewFile(null)}
        />

        <Suspense fallback={null}>
          <CommandPalette
            visible={paletteVisible}
            onClose={() => setPaletteVisible(false)}
            tickets={tickets as any}
            onSelectTicket={(t) => {
              setSelectedTicket(t as any);
              setPaletteVisible(false);
            }}
            onNavigate={(key) => {
              setActiveKey(key);
              setPaletteVisible(false);
            }}
            onOpenCreate={() => {
              setNewTicketModalVisible(true);
              setPaletteVisible(false);
            }}
          />
        </Suspense>
      </Layout>
    </>
  );
};

export default AdminDashboard;
