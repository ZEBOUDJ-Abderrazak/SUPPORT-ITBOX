import { useState, useMemo, useEffect } from 'react';
import {
  Table,
  Tag,
  Button,
  Input,
  Select,
  Space,
  Drawer,
  Tabs,
  Card,
  Row,
  Col,
  Modal,
  Form,
  notification,
  InputNumber,
  Badge,
  Tooltip,
  Divider,
  Avatar,
  Alert,
  Segmented,
} from 'antd';
import {
  SearchOutlined,
  DownloadOutlined,
  ClockCircleOutlined,
  MessageOutlined,
  HistoryOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  LockOutlined,
  UnlockOutlined,
  EditOutlined,
  AppstoreOutlined,
  UnorderedListOutlined,
  SaveOutlined,
  StarFilled,
  EyeOutlined,
} from '@ant-design/icons';
import DOMPurify from 'dompurify';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { Ticket, TicketStatus, TicketPriority, SlaStatus, User, Resource, Action, TicketFilterPreset, SLA_HOURS_BY_PRIORITY } from '../types';
import TicketChat from './TicketChat';
import { usePermission } from '../hooks/usePermission';
import { TicketPriorityBadge } from './ui/TicketPriorityBadge';
import { SLAStatusBadge } from './ui/SLAStatusBadge';
import { EmptyState } from './ui/EmptyState';
import { AuthenticatedPreviewModal } from './ui/AuthenticatedPreviewModal';
import { downloadAuthenticatedFile } from '../utils/authenticatedFile';

export interface TicketManagementProps {
  darkMode?: boolean;
  initialFilter?: TicketFilterPreset | { key: string; value: string } | null;
  initialStatus?: string;
  initialPriority?: string;
  selectedTenant?: string;
  onOpenCreateTicket?: () => void;
  currentUser?: User | null;
}

function getInitialStatus(
  initialStatus?: string,
  initialFilter?: TicketFilterPreset | { key: string; value: string } | null
): string {
  if (initialStatus) return initialStatus;
  if (!initialFilter) return 'ALL';
  if ('key' in initialFilter && initialFilter.key === 'status') return initialFilter.value;
  if ('status' in initialFilter && initialFilter.status) return initialFilter.status;
  return 'ALL';
}

function getInitialPriority(
  initialPriority?: string,
  initialFilter?: TicketFilterPreset | { key: string; value: string } | null
): string {
  if (initialPriority) return initialPriority;
  if (!initialFilter) return 'ALL';
  if ('key' in initialFilter && initialFilter.key === 'priority') return initialFilter.value;
  if ('priority' in initialFilter && initialFilter.priority) return initialFilter.priority;
  return 'ALL';
}

function getInitialSla(initialFilter?: TicketFilterPreset | { key: string; value: string } | null): string {
  if (!initialFilter) return 'ALL';
  if ('key' in initialFilter && initialFilter.key === 'slaStatus') return initialFilter.value;
  if ('slaStatus' in initialFilter && initialFilter.slaStatus) return initialFilter.slaStatus;
  return 'ALL';
}

function getInitialAgent(initialFilter?: TicketFilterPreset | { key: string; value: string } | null): string {
  if (!initialFilter) return 'ALL';
  if ('key' in initialFilter && initialFilter.key === 'agentId') return initialFilter.value;
  if ('unassignedOnly' in initialFilter && initialFilter.unassignedOnly) return 'unassigned';
  if ('assignedToUserId' in initialFilter && initialFilter.assignedToUserId) return initialFilter.assignedToUserId;
  return 'ALL';
}

export default function TicketManagement({
  darkMode = false,
  initialFilter,
  initialStatus,
  initialPriority,
  selectedTenant,
  onOpenCreateTicket,
  currentUser,
}: TicketManagementProps) {
  const queryClient = useQueryClient();
  const { can, canAssignTicket, canEditTicket, canEscalateTicket, canClaimTicket, canReleaseTicket, role } = usePermission();

  // Filters state
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>(() => getInitialStatus(initialStatus, initialFilter));
  const [selectedPriority, setSelectedPriority] = useState<string>(() => getInitialPriority(initialPriority, initialFilter));
  const [selectedSla, setSelectedSla] = useState<string>(() => getInitialSla(initialFilter));
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [selectedAgent, setSelectedAgent] = useState<string>(() => getInitialAgent(initialFilter));
  const [selectedOrg, setSelectedOrg] = useState<string>(selectedTenant || 'ALL');
  const [previewFile, setPreviewFile] = useState<{ path: string; name?: string } | null>(null);
  const [selectedView, setSelectedView] = useState<string>(() => localStorage.getItem('itbox_ticket_saved_view') || 'all_open');
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [exportingCsv, setExportingCsv] = useState(false);

  // Case Detail Drawer state
  const [activeTicket, setActiveTicket] = useState<Ticket | null>(null);

  // Work log modal state
  const [workLogModalOpen, setWorkLogModalOpen] = useState(false);
  const [workLogForm] = Form.useForm();

  // Reassignment form state
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [reassignForm] = Form.useForm();

  useEffect(() => {
    if (selectedTenant !== undefined) {
      setSelectedOrg(selectedTenant || 'ALL');
    }
  }, [selectedTenant]);

  useEffect(() => {
    if (!initialFilter && !initialStatus && !initialPriority) return;
    setSelectedStatus(getInitialStatus(initialStatus, initialFilter));
    setSelectedPriority(getInitialPriority(initialPriority, initialFilter));
    setSelectedSla(getInitialSla(initialFilter));
    setSelectedAgent(getInitialAgent(initialFilter));
    if (initialFilter && 'organizationId' in initialFilter && initialFilter.organizationId) {
      setSelectedOrg(initialFilter.organizationId);
    }
  }, [initialFilter, initialStatus, initialPriority]);

  // Fetch tickets
  const { data: tickets = [], isLoading } = useQuery<Ticket[]>({
    queryKey: ['admin-tickets-full', selectedDept, selectedGroup, selectedStatus, selectedPriority, selectedSla, selectedAgent, selectedOrg, search],
    queryFn: async () => {
      const res = await api.get('/tickets', {
        params: {
          departmentId: selectedDept,
          supportGroupId: selectedGroup,
          status: selectedStatus,
          priority: selectedPriority,
          slaStatus: selectedSla,
          assignedToUserId: selectedAgent,
          organizationId: selectedOrg,
          search: search.trim() || undefined,
        },
      });
      return res.data;
    },
    refetchInterval: 15000,
  });

  // Auxiliary queries
  const { data: departments = [] } = useQuery({
    queryKey: ['departments-list'],
    queryFn: async () => {
      try {
        const res = await api.get('/admin/departments');
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const { data: supportGroups = [] } = useQuery({
    queryKey: ['support-groups-list'],
    queryFn: async () => {
      try {
        const res = await api.get('/support-groups');
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const { data: usersList = [] } = useQuery({
    queryKey: ['users-list'],
    queryFn: async () => {
      try {
        const res = await api.get('/users');
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const { data: organizations = [] } = useQuery({
    queryKey: ['organizations-list'],
    queryFn: async () => {
      try {
        const res = await api.get('/customers');
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  // Mutation: Update status
  const updateStatusMutation = useMutation({
    mutationFn: async ({ ticketId, newStatus }: { ticketId: string | number; newStatus: string }) => {
      return api.put(`/tickets/${ticketId}`, { status: newStatus });
    },
    onSuccess: (res) => {
      notification.success({ message: 'Status Updated', description: `Ticket transitioned to ${res.data.status}` });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets-full'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      if (activeTicket && activeTicket.id === res.data.id) {
        setActiveTicket(res.data);
      }
    },
  });

  // Mutation: Reassign
  const reassignMutation = useMutation({
    mutationFn: async (values: any) => {
      if (!activeTicket) return;
      return api.put(`/tickets/${activeTicket.id}`, values);
    },
    onSuccess: (res) => {
      notification.success({ message: 'Ticket Reassigned Successfully' });
      setReassignModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['admin-tickets-full'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      if (res?.data && activeTicket && activeTicket.id === res.data.id) {
        setActiveTicket(res.data);
      }
    },
  });

  // Mutation: Add Work Log
  const workLogMutation = useMutation({
    mutationFn: async (values: any) => {
      if (!activeTicket) return;
      return api.post(`/tickets/${activeTicket.id}/worklogs`, values);
    },
    onSuccess: () => {
      notification.success({ message: 'Work Logged Successfully' });
      setWorkLogModalOpen(false);
      workLogForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['admin-tickets-full'] });
      // Refresh current ticket
      if (activeTicket) {
        api.get('/tickets').then((r) => {
          const updated = r.data.find((t: any) => t.id === activeTicket.id);
          if (updated) setActiveTicket(updated);
        });
      }
    },
  });

  // Ticket Claim Mutation (Prendre en charge)
  const claimTicketMutation = useMutation({
    mutationFn: async ({ ticketId, reason }: { ticketId: string | number; reason?: string }) => {
      return api.post(`/tickets/${ticketId}/claim`, { reason });
    },
    onSuccess: (res) => {
      notification.success({
        message: 'Ticket Claimed',
        description: res.data.message || 'This ticket is now locked to your queue.',
      });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets-full'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      if (res?.data?.ticket) {
        if (activeTicket && activeTicket.id === res.data.ticket.id) {
          setActiveTicket(res.data.ticket);
        }
      }
    },
    onError: (err: any) => {
      notification.error({
        message: 'Unable to Claim Ticket',
        description: err?.response?.data?.message || err?.response?.data?.error || 'Could not claim ticket.',
      });
    },
  });

  // Ticket Release Mutation (Libérer le ticket)
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);
  const [ticketToRelease, setTicketToRelease] = useState<Ticket | null>(null);
  const [releaseForm] = Form.useForm();

  const releaseTicketMutation = useMutation({
    mutationFn: async ({ ticketId, reason }: { ticketId: string | number; reason: string }) => {
      return api.post(`/tickets/${ticketId}/release`, { reason });
    },
    onSuccess: (res) => {
      notification.success({
        message: 'Ticket Released to Team Queue',
        description: 'The ticket is now unassigned and available in the department queue.',
      });
      setReleaseModalOpen(false);
      setTicketToRelease(null);
      releaseForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['admin-tickets-full'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      if (res?.data?.ticket) {
        if (activeTicket && activeTicket.id === res.data.ticket.id) {
          setActiveTicket(res.data.ticket);
        }
      }
    },
    onError: (err: any) => {
      notification.error({
        message: 'Unable to Release Ticket',
        description: err?.response?.data?.message || err?.response?.data?.error || 'Could not release ticket.',
      });
    },
  });

  const canClaim = (t: Ticket) => canClaimTicket(t);
  const canRelease = (t: Ticket) => canReleaseTicket(t);

  // Saved Views Handler
  const applySavedView = (viewKey: string) => {
    setSelectedView(viewKey);
    if (viewKey === 'all_open') {
      setSelectedStatus('ALL');
      setSelectedPriority('ALL');
      setSelectedSla('ALL');
      setSelectedAgent('ALL');
    } else if (viewKey === 'critical') {
      setSelectedPriority('CRITICAL');
      setSelectedStatus('ALL');
    } else if (viewKey === 'my_assigned') {
      if (currentUser?.id) {
        setSelectedAgent(String(currentUser.id));
      }
    } else if (viewKey === 'sla_breached') {
      setSelectedSla('BREACHED');
    } else if (viewKey === 'unassigned') {
      setSelectedAgent('unassigned');
    } else if (viewKey === 'resolved_today') {
      setSelectedStatus('RESOLVED');
    }
  };

  const clearAllFilters = () => {
    setSearch('');
    setSelectedStatus('ALL');
    setSelectedPriority('ALL');
    setSelectedSla('ALL');
    setSelectedDept('ALL');
    setSelectedGroup('ALL');
    setSelectedAgent('ALL');
    setSelectedOrg('ALL');
    setSelectedView('all_open');
  };

  const STAFF_ASSIGNEE_ROLES = new Set([
    'AGENT',
    'AGENT_L1',
    'AGENT_L2',
    'AGENT_L3',
    'DEPT_MANAGER',
    'FIELD_TECH',
    'ADMIN',
    'SUPER_ADMIN',
  ]);

  const assignableStaff = useMemo(
    () => (Array.isArray(usersList) ? usersList : []).filter((u: any) => STAFF_ASSIGNEE_ROLES.has(u.role) && !u.isBlocked),
    [usersList]
  );

  // Server-enforced CSV Export with formula injection defense & audit logging
  const exportToCsv = async () => {
    try {
      setExportingCsv(true);
      const res = await api.get('/tickets/export', { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `ITBOX_Tickets_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      notification.success({ message: 'Authorized CSV Export Downloaded', description: `Exported ${tickets.length} scoped ticket records.` });
    } catch (err: any) {
      notification.error({
        message: 'CSV Export Denied',
        description: err?.response?.data?.error || 'Insufficient permissions to export tickets.',
      });
    } finally {
      setExportingCsv(false);
    }
  };

  const saveCurrentFilterPreset = () => {
    localStorage.setItem('itbox_ticket_saved_view', selectedView);
    localStorage.setItem(
      'itbox_ticket_filter_preset',
      JSON.stringify({
        status: selectedStatus,
        priority: selectedPriority,
        sla: selectedSla,
        dept: selectedDept,
        group: selectedGroup,
        agent: selectedAgent,
        org: selectedOrg,
      })
    );
    notification.success({ message: 'View Preset Saved', description: 'Your queue filter preset has been saved locally.' });
  };

  const cardBg = darkMode ? '#131b2e' : '#ffffff';
  const cardBorder = darkMode ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid #e2e8f0';
  const textPrimary = darkMode ? '#f1f5f9' : '#0f172a';
  const textMuted = darkMode ? '#94a3b8' : '#64748b';

  // Table Columns
  const columns: any[] = [
    {
      title: 'Ticket ID',
      dataIndex: 'ticketKey',
      key: 'ticketKey',
      width: 140,
      render: (key: string, record: Ticket) => (
        <span
          onClick={() => setActiveTicket(record)}
          style={{
            fontFamily: 'var(--font-mono)',
            fontWeight: 600,
            fontSize: 12,
            color: '#2563eb',
            cursor: 'pointer',
            background: darkMode ? 'rgba(37, 99, 235, 0.14)' : '#eff6ff',
            padding: '3px 8px',
            borderRadius: 6,
          }}
        >
          {key}
        </span>
      ),
    },
    {
      title: 'Subject',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (title: string, record: Ticket) => (
        <div>
          <a
            onClick={() => setActiveTicket(record)}
            style={{ fontWeight: 600, color: textPrimary, display: 'block', fontSize: 13 }}
          >
            {title}
          </a>
          <span style={{ fontSize: 11, color: textMuted }}>
            {record.organizationName} • {record.category || 'General'}
          </span>
        </div>
      ),
    },
    {
      title: 'Requester',
      dataIndex: 'requesterName',
      key: 'requesterName',
      width: 160,
      render: (name: string, record: Ticket) => (
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: textPrimary }}>{name || 'Client'}</div>
          <div style={{ fontSize: 11, color: textMuted }}>{record.requesterEmail || ''}</div>
        </div>
      ),
    },
    {
      title: 'Support Group',
      dataIndex: 'supportGroupName',
      key: 'supportGroupName',
      width: 170,
      render: (group: string, record: Ticket) => (
        <span style={{ fontSize: 12, color: textMuted }}>
          {group || record.assignedDept?.name || 'Unassigned'}
        </span>
      ),
    },
    {
      title: 'Assignee & Locking',
      dataIndex: 'assignedAgent',
      key: 'assignedAgent',
      width: 210,
      render: (agent: any, record: Ticket) => {
        const isClaimedByMe = record.assignedToUserId && String(record.assignedToUserId) === String(currentUser?.id);
        const isLockedByOther = record.assignedToUserId && String(record.assignedToUserId) !== String(currentUser?.id);
        const isFidelity = record.organizationId === 'org-1' || record.isFidelityTicket;

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {agent ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <Avatar size="small" style={{ background: isClaimedByMe ? '#10b981' : '#0284c7' }}>
                  {agent.fullName?.charAt(0) || 'A'}
                </Avatar>
                <span style={{ fontWeight: 600, color: textPrimary }}>{agent.fullName}</span>
              </span>
            ) : (
              <Tag color="blue" style={{ width: 'fit-content', borderRadius: 6, margin: 0 }}>
                Unclaimed Queue
              </Tag>
            )}

            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
              {isClaimedByMe && (
                <Tag color="green" icon={<CheckCircleOutlined />} style={{ fontSize: 10, margin: 0, padding: '0 4px' }}>
                  Claimed by you
                </Tag>
              )}
              {isLockedByOther && (
                <Tooltip title={`Locked by ${agent?.fullName || 'another engineer'}. Only the owner or a manager can release this ticket.`}>
                  <Tag color="volcano" icon={<LockOutlined />} style={{ fontSize: 10, margin: 0, padding: '0 4px', cursor: 'help' }}>
                    Locked
                  </Tag>
                </Tooltip>
              )}
              {isFidelity && (
                <Tooltip title="Auto-routed to dedicated Client Fidelity engineer">
                  <Tag color="gold" icon={<StarFilled />} style={{ fontSize: 10, margin: 0, padding: '0 4px', fontWeight: 700 }}>
                    VIP Fidelity
                  </Tag>
                </Tooltip>
              )}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Priority',
      dataIndex: 'priority',
      key: 'priority',
      width: 118,
      render: (priority: TicketPriority) => <TicketPriorityBadge priority={priority} />,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (status: TicketStatus) => {
        const statusMap: Record<string, { color: string; label: string }> = {
          NEW: { color: 'cyan', label: 'New' },
          OPEN: { color: 'blue', label: 'Open' },
          ASSIGNED: { color: 'geekblue', label: 'Assigned' },
          IN_PROGRESS: { color: 'orange', label: 'In Progress' },
          PENDING_CUSTOMER: { color: 'gold', label: 'Pending Cust' },
          PENDING_VENDOR: { color: 'purple', label: 'Pending Vend' },
          ESCALATED: { color: 'red', label: 'Escalated' },
          RESOLVED: { color: 'green', label: 'Resolved' },
          COMPLETED: { color: 'green', label: 'Completed' },
          CLOSED: { color: 'default', label: 'Closed' },
          REOPENED: { color: 'magenta', label: 'Reopened' },
        };
        const s = statusMap[status] || { color: 'default', label: status };
        return <Tag color={s.color} style={{ borderRadius: 6, fontWeight: 600 }}>{s.label}</Tag>;
      },
    },
    {
      title: 'SLA Status',
      dataIndex: 'slaStatus',
      key: 'slaStatus',
      width: 165,
      render: (sla: SlaStatus, record: Ticket) => (
        <SLAStatusBadge slaStatus={sla} slaDeadline={record.slaDeadline} status={record.status} />
      ),
    },
    {
      title: 'Created',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 110,
      render: (date: string) => (
        <span style={{ fontSize: 11, color: textMuted }}>
          {new Date(date).toLocaleDateString([], { month: 'short', day: 'numeric' })}
        </span>
      ),
    },
    {
      title: 'Actions',
      key: 'action',
      width: 160,
      render: (_: any, record: Ticket) => {
        const isClaimedByMe = record.assignedToUserId && String(record.assignedToUserId) === String(currentUser?.id);
        const isLockedByOther = record.assignedToUserId && String(record.assignedToUserId) !== String(currentUser?.id);

        return (
          <Space size={6} wrap>
            <Button
              size="small"
              type="link"
              onClick={() => setActiveTicket(record)}
              style={{ color: '#2563eb', padding: 0, fontWeight: 500 }}
            >
              View
            </Button>

            {!record.assignedToUserId && canClaim(record) && (
              <Button
                size="small"
                type="primary"
                icon={<ThunderboltOutlined />}
                loading={claimTicketMutation.isPending}
                onClick={() => claimTicketMutation.mutate({ ticketId: record.id })}
                style={{
                  background: '#2563eb',
                  borderColor: '#2563eb',
                  borderRadius: 6,
                  fontSize: 11,
                  padding: '0 8px',
                }}
              >
                Claim
              </Button>
            )}

            {(isClaimedByMe || (isLockedByOther && canRelease(record))) && canRelease(record) && (
              <Button
                size="small"
                danger={Boolean(isClaimedByMe)}
                icon={<UnlockOutlined />}
                onClick={() => {
                  setTicketToRelease(record);
                  setReleaseModalOpen(true);
                }}
                style={{ borderRadius: 6, fontSize: 11, padding: '0 8px' }}
              >
                {isClaimedByMe ? 'Release' : 'Release (Mgr)'}
              </Button>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Saved Views Tabs Strip */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[
            { key: 'all_open', label: 'All Open Tickets' },
            { key: 'critical', label: 'Critical Incidents' },
            { key: 'my_assigned', label: 'My Queue' },
            { key: 'sla_breached', label: 'SLA Breached' },
            { key: 'unassigned', label: 'Unassigned' },
            { key: 'resolved_today', label: 'Resolved Today' },
          ].map(view => (
            <Button
              key={view.key}
              type={selectedView === view.key ? 'primary' : 'default'}
              size="small"
              onClick={() => applySavedView(view.key)}
              style={{
                borderRadius: 8,
                fontWeight: 500,
                ...(selectedView === view.key && {
                  background: '#2563eb',
                  borderColor: '#2563eb',
                }),
              }}
            >
              {view.label}
            </Button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Segmented
            size="small"
            value={viewMode}
            onChange={(val) => setViewMode(val as 'table' | 'kanban')}
            options={[
              { label: <span className="inline-flex items-center gap-1"><UnorderedListOutlined /> Table</span>, value: 'table' },
              { label: <span className="inline-flex items-center gap-1"><AppstoreOutlined /> Kanban</span>, value: 'kanban' },
            ]}
          />
          <Button
            icon={<SaveOutlined />}
            size="small"
            onClick={saveCurrentFilterPreset}
            style={{ borderRadius: 8 }}
          >
            Save View
          </Button>
          {can(Resource.TICKET, Action.EXPORT) && (
            <Button
              icon={<DownloadOutlined />}
              size="small"
              loading={exportingCsv}
              onClick={exportToCsv}
              style={{ borderRadius: 8 }}
            >
              Export CSV
            </Button>
          )}
          <Button
            size="small"
            onClick={clearAllFilters}
            style={{ borderRadius: 8 }}
          >
            Clear Filters
          </Button>
        </div>
      </div>

      {/* Advanced Filter Toolbar */}
      <Card
        variant="borderless"
        style={{
          background: cardBg,
          border: cardBorder,
          borderRadius: 14,
          padding: '12px 16px',
        }}
        styles={{ body: { padding: 0 } }}
      >
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} md={6}>
            <Input
              placeholder="Search ID, Subject, Requester..."
              prefix={<SearchOutlined style={{ color: textMuted }} />}
              value={search}
              onChange={e => setSearch(e.target.value)}
              allowClear
              style={{ borderRadius: 8 }}
            />
          </Col>
          <Col xs={12} sm={6} md={3}>
            <Select
              value={selectedStatus}
              onChange={setSelectedStatus}
              style={{ width: '100%' }}
              placeholder="Status"
            >
              <Select.Option value="ALL">All Statuses</Select.Option>
              <Select.Option value="NEW">New</Select.Option>
              <Select.Option value="OPEN">Open</Select.Option>
              <Select.Option value="ASSIGNED">Assigned</Select.Option>
              <Select.Option value="IN_PROGRESS">In Progress</Select.Option>
              <Select.Option value="PENDING_CUSTOMER">Pending Customer</Select.Option>
              <Select.Option value="PENDING_VENDOR">Pending Vendor</Select.Option>
              <Select.Option value="ESCALATED">Escalated</Select.Option>
              <Select.Option value="RESOLVED">Resolved</Select.Option>
              <Select.Option value="CLOSED">Closed</Select.Option>
              <Select.Option value="REOPENED">Reopened</Select.Option>
            </Select>
          </Col>
          <Col xs={12} sm={6} md={3}>
            <Select
              value={selectedPriority}
              onChange={setSelectedPriority}
              style={{ width: '100%' }}
              placeholder="Priority"
            >
              <Select.Option value="ALL">All Priorities</Select.Option>
              <Select.Option value="CRITICAL">P1 Critical</Select.Option>
              <Select.Option value="HIGH">P2 High</Select.Option>
              <Select.Option value="MEDIUM">P3 Medium</Select.Option>
              <Select.Option value="LOW">P4 Low</Select.Option>
            </Select>
          </Col>
          <Col xs={12} sm={6} md={3}>
            <Select
              value={selectedSla}
              onChange={setSelectedSla}
              style={{ width: '100%' }}
              placeholder="SLA Status"
            >
              <Select.Option value="ALL">All SLA States</Select.Option>
              <Select.Option value="WITHIN_SLA">Within SLA</Select.Option>
              <Select.Option value="APPROACHING_DEADLINE">At Risk</Select.Option>
              <Select.Option value="BREACHED">Breached</Select.Option>
            </Select>
          </Col>
          <Col xs={12} sm={6} md={3}>
            <Select
              value={selectedGroup}
              onChange={setSelectedGroup}
              style={{ width: '100%' }}
              placeholder="Group"
            >
              <Select.Option value="ALL">All Groups</Select.Option>
              {supportGroups.map((g: any) => (
                <Select.Option key={g.id} value={g.id}>{g.name}</Select.Option>
              ))}
            </Select>
          </Col>
          <Col xs={12} sm={6} md={3}>
            <Select
              value={selectedAgent}
              onChange={setSelectedAgent}
              style={{ width: '100%' }}
              placeholder="Agent"
            >
              <Select.Option value="ALL">All Agents</Select.Option>
              <Select.Option value="unassigned">Unassigned Only</Select.Option>
              {assignableStaff.map((a: any) => (
                <Select.Option key={a.id} value={a.id}>
                  {a.fullName} ({a.role}{a.assignedTicketsCount !== undefined ? ` · ${a.assignedTicketsCount}/${a.workloadLimit || 10}` : ''})
                </Select.Option>
              ))}
            </Select>
          </Col>
          <Col xs={12} sm={6} md={3}>
            <Select
              value={selectedOrg}
              onChange={setSelectedOrg}
              style={{ width: '100%' }}
              placeholder="Organization"
            >
              <Select.Option value="ALL">All Clients</Select.Option>
              {organizations.map((o: any) => (
                <Select.Option key={o.id} value={o.id}>{o.name}</Select.Option>
              ))}
            </Select>
          </Col>
        </Row>
      </Card>

      {/* Main Tickets Data Table or Kanban Board */}
      {viewMode === 'table' ? (
        <Card
          variant="borderless"
          style={{
            background: cardBg,
            border: cardBorder,
            borderRadius: 16,
          }}
          styles={{ body: { padding: 0 } }}
        >
          <Table
            columns={columns}
            dataSource={Array.isArray(tickets) ? tickets : []}
            rowKey="id"
            loading={isLoading}
            pagination={{ pageSize: 12, showSizeChanger: true }}
            size="middle"
            scroll={{ x: 1200 }}
            locale={{ emptyText: <EmptyState title="No tickets match these filters" description="Adjust your queue filters or create a new ticket." /> }}
          />
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {[
            { key: 'queue', title: 'Queue & Triage', statuses: ['NEW', 'OPEN', 'ASSIGNED', 'REOPENED'], accent: '#3b82f6' },
            { key: 'active', title: 'Active Investigation', statuses: ['IN_PROGRESS', 'PENDING_CUSTOMER', 'PENDING_VENDOR'], accent: '#f59e0b' },
            { key: 'escalated', title: 'Escalated', statuses: ['ESCALATED'], accent: '#ef4444' },
            { key: 'done', title: 'Resolved & Closed', statuses: ['RESOLVED', 'COMPLETED', 'CLOSED'], accent: '#10b981' },
          ].map(col => {
            const colTickets = (Array.isArray(tickets) ? tickets : []).filter(t => col.statuses.includes(t.status));
            return (
              <Col xs={24} md={12} xl={6} key={col.key}>
                <div
                  style={{
                    background: cardBg,
                    border: cardBorder,
                    borderRadius: 14,
                    padding: 14,
                    minHeight: 420,
                  }}
                >
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="font-semibold text-xs uppercase tracking-wider" style={{ color: col.accent }}>
                      {col.title}
                    </span>
                    <Badge count={colTickets.length} style={{ backgroundColor: col.accent }} />
                  </div>
                  <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                    {colTickets.length === 0 ? (
                      <div className="text-xs text-slate-400 text-center py-8">Empty lane</div>
                    ) : (
                      colTickets.map(t => (
                        <div
                          key={t.id}
                          onClick={() => setActiveTicket(t)}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:border-blue-500 transition cursor-pointer space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400">
                              {t.ticketKey}
                            </span>
                            <TicketPriorityBadge priority={t.priority} compact />
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                            {t.title}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="truncate max-w-[130px]">
                              {t.assignedAgent?.fullName || 'Unassigned'}
                            </span>
                            <SLAStatusBadge slaStatus={t.slaStatus} slaDeadline={t.slaDeadline} status={t.status} />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </Col>
            );
          })}
        </Row>
      )}

      {/* Dedicated Ticket Detail Drawer */}
      <Drawer
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        width={820}
        styles={{ body: { padding: 0, background: darkMode ? '#0b0f19' : '#f8fafc' } }}
        title={
          activeTicket && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#2563eb', fontSize: 15 }}>
                  {activeTicket.ticketKey}
                </span>
                <TicketPriorityBadge priority={activeTicket.priority} />
                <Tag color="geekblue">{activeTicket.status}</Tag>
                {activeTicket.csatRating && (
                  <Tag color="gold" icon={<StarFilled />}>
                    {activeTicket.csatRating}/5 CSAT
                  </Tag>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {canAssignTicket(activeTicket) && (
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => {
                      reassignForm.setFieldsValue({
                        assignedToUserId: activeTicket.assignedToUserId,
                        supportGroupId: (activeTicket as any).supportGroupId,
                        assignedDeptId: activeTicket.assignedDeptId,
                        priority: activeTicket.priority,
                      });
                      setReassignModalOpen(true);
                    }}
                  >
                    Reassign
                  </Button>
                )}
                {canEditTicket(activeTicket) && (
                  <Button
                    size="small"
                    icon={<ClockCircleOutlined />}
                    onClick={() => setWorkLogModalOpen(true)}
                  >
                    Log Time
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        {activeTicket && (
          <div style={{ padding: 24 }}>
            {(role === 'FINANCE' || role === 'AUDITOR') && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message={`${role} Read-Only Access`}
                description="You have view-only rights on assistance tickets. Modifications, replies, and assignments are restricted by system policy."
              />
            )}
            {/* Claiming & Locking Status Banner */}
            <div
              style={{
                background: String(activeTicket.assignedToUserId) === String(currentUser?.id)
                  ? '#ecfdf5'
                  : activeTicket.assignedToUserId
                  ? '#fef2f2'
                  : '#eff6ff',
                border: `1px solid ${
                  String(activeTicket.assignedToUserId) === String(currentUser?.id)
                    ? '#a7f3d0'
                    : activeTicket.assignedToUserId
                    ? '#fecaca'
                    : '#bfdbfe'
                }`,
                borderRadius: 10,
                padding: '12px 16px',
                marginBottom: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {String(activeTicket.assignedToUserId) === String(currentUser?.id) ? (
                  <>
                    <CheckCircleOutlined style={{ color: '#059669', fontSize: 18 }} />
                    <div>
                      <strong style={{ color: '#065f46', fontSize: 13 }}>Claimed by you</strong>
                      <div style={{ fontSize: 12, color: '#475569' }}>
                        This ticket is locked to your queue. Release it back to the department queue if escalation is needed.
                      </div>
                    </div>
                  </>
                ) : activeTicket.assignedToUserId ? (
                  <>
                    <LockOutlined style={{ color: '#dc2626', fontSize: 18 }} />
                    <div>
                      <strong style={{ color: '#991b1b', fontSize: 13 }}>
                        Locked by: {activeTicket.assignedAgent?.fullName || 'Another Engineer'}
                      </strong>
                      <div style={{ fontSize: 12, color: '#475569' }}>
                        Currently handled by the assigned engineer. Only the owner or a manager can release this ticket.
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <ThunderboltOutlined style={{ color: '#2563eb', fontSize: 18 }} />
                    <div>
                      <strong style={{ color: '#1e40af', fontSize: 13 }}>Available in Department Queue</strong>
                      <div style={{ fontSize: 12, color: '#475569' }}>
                        Ready for immediate claim by an authorized engineer in this department.
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                {!activeTicket.assignedToUserId && canClaim(activeTicket) && (
                  <Button
                    type="primary"
                    icon={<ThunderboltOutlined />}
                    loading={claimTicketMutation.isPending}
                    onClick={() => claimTicketMutation.mutate({ ticketId: activeTicket.id })}
                    style={{ background: '#2563eb', borderColor: '#2563eb', fontWeight: 500 }}
                  >
                    Claim Ticket
                  </Button>
                )}
                {String(activeTicket.assignedToUserId) === String(currentUser?.id) && canRelease(activeTicket) && (
                  <Button
                    danger
                    icon={<UnlockOutlined />}
                    onClick={() => {
                      setTicketToRelease(activeTicket);
                      setReleaseModalOpen(true);
                    }}
                    style={{ fontWeight: 500 }}
                  >
                    Release Ticket
                  </Button>
                )}
                {activeTicket.assignedToUserId && String(activeTicket.assignedToUserId) !== String(currentUser?.id) && canRelease(activeTicket) && (
                  <Button
                    onClick={() => {
                      setTicketToRelease(activeTicket);
                      setReleaseModalOpen(true);
                    }}
                  >
                    Force Release (Mgr)
                  </Button>
                )}
              </div>
            </div>

            {/* Header Summary Banner */}
            <Card
              variant="borderless"
              style={{
                background: cardBg,
                border: cardBorder,
                borderRadius: 12,
                marginBottom: 20,
              }}
            >
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 8px 0', color: textPrimary }}>
                {activeTicket.title}
              </h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, fontSize: 12, color: textMuted }}>
                <span><strong>Customer:</strong> {activeTicket.organizationName}</span>
                <span><strong>Requester:</strong> {activeTicket.requesterName} ({activeTicket.requesterEmail})</span>
                <span><strong>Created:</strong> {new Date(activeTicket.createdAt).toLocaleString()}</span>
                <span><strong>SLA Deadline:</strong> {activeTicket.slaDeadline ? new Date(activeTicket.slaDeadline).toLocaleTimeString() : 'N/A'}</span>
              </div>

              {/* Status Transition Action Bar — Gated by RBAC */}
              {canEditTicket(activeTicket) && (
                <>
                  <Divider style={{ margin: '14px 0' }} />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: textPrimary }}>
                      Workflow Status Actions:
                    </span>
                    <Space wrap>
                      {activeTicket.status !== 'IN_PROGRESS' && (
                        <Button
                          size="small"
                          onClick={() => updateStatusMutation.mutate({ ticketId: activeTicket.id, newStatus: 'IN_PROGRESS' })}
                        >
                          Set In Progress
                        </Button>
                      )}
                      {activeTicket.status !== 'PENDING_CUSTOMER' && (
                        <Button
                          size="small"
                          onClick={() => updateStatusMutation.mutate({ ticketId: activeTicket.id, newStatus: 'PENDING_CUSTOMER' })}
                        >
                          Pending Customer
                        </Button>
                      )}
                      {activeTicket.status !== 'ESCALATED' && canEscalateTicket(activeTicket) && (
                        <Button
                          size="small"
                          danger
                          onClick={() => updateStatusMutation.mutate({ ticketId: activeTicket.id, newStatus: 'ESCALATED' })}
                        >
                          Escalate
                        </Button>
                      )}
                      {activeTicket.status !== 'RESOLVED' && activeTicket.status !== 'CLOSED' && (
                        <Button
                          size="small"
                          type="primary"
                          style={{ background: '#10b981', border: 'none' }}
                          onClick={() => updateStatusMutation.mutate({ ticketId: activeTicket.id, newStatus: 'RESOLVED' })}
                        >
                          Mark Resolved
                        </Button>
                      )}
                      {['RESOLVED', 'CLOSED', 'COMPLETED'].includes(activeTicket.status) && (
                        <Button
                          size="small"
                          onClick={() => updateStatusMutation.mutate({ ticketId: activeTicket.id, newStatus: 'REOPENED' })}
                        >
                          Reopen Ticket
                        </Button>
                      )}
                    </Space>
                  </div>
                </>
              )}
            </Card>

            {/* Case Tabs: Discussion, Work Logs, Audit Trail */}
            <Tabs
              defaultActiveKey="chat"
              items={[
                {
                  key: 'chat',
                  label: <span><MessageOutlined /> Conversation & Notes</span>,
                  children: (
                    <Card variant="borderless" style={{ background: cardBg, border: cardBorder, borderRadius: 12 }}>
                      <TicketChat ticketId={Number(activeTicket.id)} />
                    </Card>
                  ),
                },
                {
                  key: 'description',
                  label: <span><FileTextOutlined /> Case Details</span>,
                  children: (
                    <Card variant="borderless" style={{ background: cardBg, border: cardBorder, borderRadius: 12 }}>
                      <div style={{ marginBottom: 16 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: textMuted, display: 'block', marginBottom: 6 }}>
                          ORIGINAL INCIDENT DESCRIPTION
                        </span>
                        <div
                          style={{
                            background: darkMode ? '#0b0f19' : '#f8fafc',
                            padding: 16,
                            borderRadius: 8,
                            border: cardBorder,
                            lineHeight: 1.6,
                          }}
                          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(activeTicket.description || 'No description provided.') }}
                        />
                      </div>

                      {activeTicket.otAssetTag && (
                        <div style={{ marginTop: 12, marginBottom: 16 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: textMuted, display: 'block', marginBottom: 4 }}>
                            AFFECTED ASSET / HARDWARE
                          </span>
                          <Tag color="cyan" style={{ fontFamily: 'monospace', fontSize: 12 }}>
                            {activeTicket.otAssetTag}
                          </Tag>
                        </div>
                      )}

                      {activeTicket.attachments && activeTicket.attachments.length > 0 && (
                        <div style={{ marginTop: 16 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: textMuted, display: 'block', marginBottom: 8 }}>
                            ATTACHMENTS ({activeTicket.attachments.length})
                          </span>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {activeTicket.attachments.map((att) => {
                              const filePath = att.storagePath || att.s3Path || '';
                              return (
                                <div
                                  key={att.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '8px 12px',
                                    borderRadius: 8,
                                    border: cardBorder,
                                    background: darkMode ? '#0b0f19' : '#f8fafc',
                                  }}
                                >
                                  <Space>
                                    <FileTextOutlined style={{ color: '#2563eb' }} />
                                    <span style={{ fontWeight: 500, fontSize: 13, color: textPrimary }}>{att.fileName}</span>
                                  </Space>
                                  <Space>
                                    <Button
                                      size="small"
                                      icon={<EyeOutlined />}
                                      onClick={() => setPreviewFile({ path: filePath, name: att.fileName })}
                                    >
                                      Preview
                                    </Button>
                                    <Button
                                      size="small"
                                      icon={<DownloadOutlined />}
                                      onClick={() => downloadAuthenticatedFile(filePath, att.fileName)}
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
                    </Card>
                  ),
                },
                {
                  key: 'worklogs',
                  label: <span><ClockCircleOutlined /> Work Logs & Hours ({(activeTicket.workLogs || []).length})</span>,
                  children: (
                    <Card variant="borderless" style={{ background: cardBg, border: cardBorder, borderRadius: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <h4 style={{ margin: 0, fontWeight: 700, color: textPrimary }}>
                          Logged Engineering Time
                        </h4>
                        {canEditTicket(activeTicket) && (
                          <Button
                            size="small"
                            type="primary"
                            icon={<ClockCircleOutlined />}
                            onClick={() => setWorkLogModalOpen(true)}
                            style={{ background: '#0284c7', border: 'none' }}
                          >
                            Log Hours
                          </Button>
                        )}
                      </div>

                      {(!activeTicket.workLogs || activeTicket.workLogs.length === 0) ? (
                        <div style={{ textAlign: 'center', padding: 24, color: textMuted }}>
                          No hours logged on this ticket yet.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {activeTicket.workLogs.map((log: any) => (
                            <div
                              key={log.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '10px 14px',
                                borderRadius: 8,
                                background: darkMode ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc',
                                border: cardBorder,
                              }}
                            >
                              <div>
                                <span style={{ fontWeight: 600, color: textPrimary, display: 'block' }}>
                                  {log.note}
                                </span>
                                <span style={{ fontSize: 11, color: textMuted }}>
                                  Logged by {log.loggedByName} on {new Date(log.loggedAt).toLocaleString()}
                                </span>
                              </div>
                              <Tag color="blue" style={{ fontSize: 13, fontWeight: 700, padding: '2px 8px' }}>
                                {log.hours}h
                              </Tag>
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>
                  ),
                },
                {
                  key: 'audit',
                  label: <span><HistoryOutlined /> Audit Trail</span>,
                  children: (
                    <Card variant="borderless" style={{ background: cardBg, border: cardBorder, borderRadius: 12 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {(activeTicket.auditLogs || []).map((log: any) => (
                          <div
                            key={log.id}
                            style={{
                              padding: '8px 12px',
                              borderRadius: 8,
                              background: darkMode ? 'rgba(255,255,255,0.02)' : '#f8fafc',
                              borderBottom: cardBorder,
                              fontSize: 12,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                              <strong style={{ color: textPrimary }}>{log.action}</strong>
                              <span style={{ color: textMuted, fontSize: 11 }}>
                                {new Date(log.timestamp).toLocaleString()}
                              </span>
                            </div>
                            <span style={{ color: textMuted }}>
                              Executed by {log.user?.fullName || log.user?.email || 'User'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </Card>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Drawer>

      {/* Work Log Modal */}
      <Modal
        title="Log Time on Ticket"
        open={workLogModalOpen}
        onCancel={() => { setWorkLogModalOpen(false); workLogForm.resetFields(); }}
        footer={null}
        destroyOnHidden
      >
        <Form form={workLogForm} layout="vertical" onFinish={workLogMutation.mutate}>
          <Form.Item name="hours" label="Hours Spent" rules={[{ required: true }]}>
            <InputNumber min={0.25} max={24} step={0.25} style={{ width: '100%' }} size="large" />
          </Form.Item>
          <Form.Item name="note" label="Work Summary & Actions Performed" rules={[{ required: true }]}>
            <Input.TextArea rows={3} placeholder="Diagnostic inspection, replacement of transceivers..." />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setWorkLogModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={workLogMutation.isPending} style={{ background: '#2563eb', borderColor: '#2563eb' }}>
              Save Work Log
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Reassign Ticket Modal */}
      <Modal
        title="Reassign Case / Change Support Group"
        open={reassignModalOpen}
        onCancel={() => setReassignModalOpen(false)}
        footer={null}
      >
        <Form form={reassignForm} layout="vertical" onFinish={reassignMutation.mutate}>
          <Form.Item name="supportGroupId" label="Support Group">
            <Select placeholder="Select Support Group" allowClear size="large">
              {supportGroups.map((g: any) => (
                <Select.Option key={g.id} value={g.id}>{g.name}</Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="assignedToUserId" label="Assigned Engineer / Technician">
            <Select placeholder="Select Technician" allowClear size="large">
              {assignableStaff.map((a: any) => (
                <Select.Option key={a.id} value={a.id}>
                  {a.fullName} ({a.role}{a.assignedTicketsCount !== undefined ? ` · ${a.assignedTicketsCount}/${a.workloadLimit || 10}` : ''})
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="priority" label="Priority Escalation Level">
            <Select size="large">
              <Select.Option value="CRITICAL">P1 Critical ({SLA_HOURS_BY_PRIORITY.CRITICAL}h SLA)</Select.Option>
              <Select.Option value="HIGH">P2 High ({SLA_HOURS_BY_PRIORITY.HIGH}h SLA)</Select.Option>
              <Select.Option value="MEDIUM">P3 Medium ({SLA_HOURS_BY_PRIORITY.MEDIUM}h SLA)</Select.Option>
              <Select.Option value="LOW">P4 Low ({SLA_HOURS_BY_PRIORITY.LOW}h SLA)</Select.Option>
            </Select>
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <Button onClick={() => setReassignModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={reassignMutation.isPending} style={{ background: '#2563eb', borderColor: '#2563eb' }}>
              Confirm Reassignment
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Release Ticket Modal */}
      <Modal
        title="Release Ticket to Department Queue"
        open={releaseModalOpen}
        onCancel={() => {
          setReleaseModalOpen(false);
          setTicketToRelease(null);
          releaseForm.resetFields();
        }}
        onOk={() => {
          releaseForm.validateFields().then(values => {
            if (ticketToRelease) {
              releaseTicketMutation.mutate({
                ticketId: ticketToRelease.id,
                reason: values.reason,
              });
            }
          });
        }}
        okText="Confirm Release"
        okButtonProps={{ danger: true, loading: releaseTicketMutation.isPending }}
        cancelText="Cancel"
      >
        <div style={{ marginBottom: 16 }}>
          <p style={{ margin: '0 0 8px 0', fontSize: 13, color: textPrimary }}>
            Ticket: <strong>{ticketToRelease?.ticketKey}</strong> — {ticketToRelease?.title}
          </p>
          <p style={{ margin: 0, fontSize: 12, color: textMuted }}>
            Releasing this ticket returns it to the unassigned department queue (OPEN) so another engineer can claim it immediately.
          </p>
        </div>
        <Form form={releaseForm} layout="vertical">
          <Form.Item
            name="reason"
            label="Release Reason / Handover Notes"
            rules={[{ required: true, message: 'Please provide a reason for releasing this ticket' }]}
          >
            <Input.TextArea
              rows={3}
              placeholder="e.g. Requires L2/L3 escalation, shift handover, or specialist intervention..."
            />
          </Form.Item>
        </Form>
      </Modal>

      <AuthenticatedPreviewModal
        open={!!previewFile}
        filePath={previewFile?.path || null}
        fileName={previewFile?.name}
        onClose={() => setPreviewFile(null)}
      />
    </div>
  );
}
