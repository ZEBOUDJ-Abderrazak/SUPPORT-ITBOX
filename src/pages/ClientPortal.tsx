import { useState, useEffect } from 'react';
import {
  Button, Tag, Modal, Form, Input, Select, Upload,
  notification, Drawer, Row, Col, Card, Steps, Badge, Tabs, Timeline, Collapse, Spin, Divider, Typography, Space, Popover, Tooltip, Progress, Avatar, Rate
} from 'antd';
import type { UploadFile } from 'antd';
import {
  PlusOutlined, UploadOutlined, ClockCircleOutlined,
  CheckCircleOutlined, ExclamationCircleOutlined, LogoutOutlined,
  FileTextOutlined, MessageOutlined, HistoryOutlined, SearchOutlined, BookOutlined, ThunderboltOutlined,
  BellOutlined, DashboardOutlined, CustomerServiceOutlined, UserOutlined, CreditCardOutlined,
  DesktopOutlined, ToolOutlined, PhoneOutlined, SafetyCertificateOutlined, CarOutlined, HddOutlined, EnvironmentOutlined,
  WifiOutlined, StarFilled, RotateLeftOutlined, PaperClipOutlined, DeleteOutlined, EyeOutlined, DownloadOutlined
} from '@ant-design/icons';
import DOMPurify from 'dompurify';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { Resource, Action } from '../../shared/rbac';
import RichTextEditor from '../components/RichTextEditor';
import TicketChat from '../components/TicketChat';
import CommandPalette from '../components/CommandPalette';
import ClientPayments from '../components/ClientPayments';
import { TicketPriorityBadge } from '../components/ui/TicketPriorityBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { AuthenticatedPreviewModal } from '../components/ui/AuthenticatedPreviewModal';
import { downloadAuthenticatedFile } from '../utils/authenticatedFile';
import { Ticket, Department, AuditLog, isTicketResolvedStatus, getSlaHoursForPriority } from '../types';

const { Text, Title, Paragraph } = Typography;

const statusConfig: Record<string, { color: 'default' | 'processing' | 'success' | 'warning' | 'error'; label: string; icon: JSX.Element }> = {
  OPEN: { color: 'processing', label: 'Open', icon: <ExclamationCircleOutlined /> },
  IN_PROGRESS: { color: 'warning', label: 'In Progress', icon: <ClockCircleOutlined /> },
  RESOLVED: { color: 'success', label: 'Resolved', icon: <CheckCircleOutlined /> },
  COMPLETED: { color: 'success', label: 'Completed', icon: <CheckCircleOutlined /> },
  CLOSED: { color: 'default', label: 'Closed', icon: <CheckCircleOutlined /> },
};

const priorityConfig: Record<string, { color: string }> = {
  LOW: { color: 'green' },
  MEDIUM: { color: 'gold' },
  HIGH: { color: 'volcano' },
  CRITICAL: { color: 'red' },
};

const kbArticles = [
  {
    key: '1',
    title: 'How to Reset assembly line PLCs safely',
    category: 'OT Procedures',
    content: `
      <strong>Standard Operating Procedure (SOP-OT-401):</strong><br/><br/>
      1. Ensure all active machine runs are safely paused via the primary control desk.<br/>
      2. Locate breaker panel <strong>CB-104</strong> in Bay 3.<br/>
      3. Turn key switch to <em>SAFE/STOP</em> mode. Wait 10 seconds for caps to discharge.<br/>
      4. Return switch to <em>RUN</em> mode. Verify the status indicator light shows solid green.<br/>
      5. Restart HMI terminal dashboard and check register communications.
    `
  },
  {
    key: '2',
    title: 'Troubleshooting HMI connection failures',
    category: 'SCADA Systems',
    content: `
      <strong>Communication Loss Check (SOP-SCADA-012):</strong><br/><br/>
      1. Verify local workstation IP network config is on the <strong>192.168.10.X</strong> subnet.<br/>
      2. Perform a ping check to the Ignition central SCADA host at <strong>10.0.10.50</strong>.<br/>
      3. Check local Layer-2 unmanaged industrial switch ports (verify link activity LED indicators).<br/>
      4. Ensure ethernet cable connector is secure and shielded grounding is correct.
    `
  },
  {
    key: '3',
    title: 'Requesting emergency VPN access tunnel',
    category: 'IT Security DMZ',
    content: `
      <strong>Secure Tunnel Access Procedure:</strong><br/><br/>
      1. Complete the supervisor authorization form for DMZ boundary routing exceptions.<br/>
      2. Submit the form to the Cybersecurity queue.<br/>
      3. Once provisioned, launch the corporate GlobalProtect client.<br/>
      4. Connect utilizing the industrial boundary profile (<strong>tunnel.ot.company.com</strong>).
    `
  },
];


function TicketTimeline({ auditLogs }: { auditLogs?: AuditLog[] }) {
  if (!auditLogs || auditLogs.length === 0) {
    return <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>No timeline events recorded yet.</div>;
  }

  return (
    <div style={{ padding: '16px 8px' }}>
      <Timeline
        mode="left"
        items={auditLogs.map((log: AuditLog) => {
          let color = 'blue';
          let actionText = log.action;
          let description = '';

          try {
            const oldVal = JSON.parse(log.oldValue || '{}');
            const newVal = JSON.parse(log.newValue || '{}');

            if (log.action === 'STATUS_CHANGE') {
              color = newVal.status === 'COMPLETED' ? 'green' : 'orange';
              actionText = `Status Updated to ${newVal.status}`;
              description = `Changed from ${oldVal.status || 'OPEN'} by ${log.user?.fullName || log.user?.email}`;
            } else if (log.action === 'DEPARTMENT_REASSIGNED') {
              color = 'purple';
              actionText = 'Department Reassigned';
              description = `Reassigned to new team by ${log.user?.fullName || log.user?.email}`;
            } else if (log.action === 'USER_COMPLETED') {
              color = 'green';
              actionText = 'Resolved by User';
              description = 'Client marked this ticket as completed.';
            } else if (log.action === 'USER_REOPENED') {
              color = 'red';
              actionText = 'Reopened by User';
              description = 'Client reopened the ticket.';
            }
          } catch {
            description = `Action logged: ${log.action}`;
          }

          return {
            color,
            children: (
              <div style={{ marginBottom: 12 }}>
                <strong style={{ fontSize: 13, display: 'block', color: '#0f172a' }}>{actionText}</strong>
                <span style={{ fontSize: 12, color: '#64748b', display: 'block', margin: '2px 0 4px 0' }}>{description}</span>
                <span style={{ fontSize: 11, color: '#94a3b8', fontVariantNumeric: 'tabular-nums' }}>
                  {new Date(log.timestamp).toLocaleString()}
                </span>
              </div>
            ),
          };
        })}
      />
    </div>
  );
}

function SlaCountdown({ ticket }: { ticket: Ticket }) {
  const [timeLeft, setTimeLeft] = useState<string>('');
  const [percent, setPercent] = useState<number>(100);
  const [isBreached, setIsBreached] = useState<boolean>(false);

  useEffect(() => {
    if (!ticket || isTicketResolvedStatus(ticket.status)) {
      setTimeLeft('Resolved');
      setPercent(100);
      setIsBreached(false);
      return;
    }

    const updateTimer = () => {
      const slaHours = getSlaHoursForPriority(ticket.priority);
      const createdTime = new Date(ticket.createdAt || Date.now()).getTime();
      const deadline = ticket.slaDeadline
        ? new Date(ticket.slaDeadline).getTime()
        : createdTime + slaHours * 60 * 60 * 1000;
      const totalSlaMs = Math.max(1, deadline - createdTime);
      const now = Date.now();
      const diff = deadline - now;

      if (diff <= 0) {
        setTimeLeft('SLA Breached');
        setPercent(0);
        setIsBreached(true);
      } else {
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);
        setTimeLeft(`${hours}h ${minutes}m ${seconds}s remaining`);

        const calculatedPercent = Math.max(0, Math.min(100, (diff / totalSlaMs) * 100));
        setPercent(calculatedPercent);
        setIsBreached(false);
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [ticket]);

  if (isTicketResolvedStatus(ticket.status)) {
    return (
      <Card size="small" style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, marginBottom: 20 }}>
        <Space size={8}>
          <CheckCircleOutlined style={{ color: '#059669' }} />
          <strong style={{ color: '#065f46', fontSize: 13 }}>SLA Compliant: Resolved within target window</strong>
        </Space>
      </Card>
    );
  }

  return (
    <Card
      size="small"
      style={{
        background: isBreached ? '#fef2f2' : '#eff6ff',
        border: isBreached ? '1px solid #fecaca' : '1px solid #bfdbfe',
        borderRadius: 10,
        marginBottom: 20,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13 }}>
        <Space size={6}>
          {isBreached ? (
            <ExclamationCircleOutlined style={{ color: '#dc2626' }} />
          ) : (
            <ClockCircleOutlined style={{ color: '#2563eb' }} />
          )}
          <strong style={{ color: isBreached ? '#b91c1c' : '#1d4ed8' }}>SLA Countdown Timer</strong>
        </Space>
        <span style={{ fontWeight: 600, color: isBreached ? '#b91c1c' : '#1e3a8a', fontVariantNumeric: 'tabular-nums' }}>
          {timeLeft}
        </span>
      </div>
      <Progress
        percent={Math.round(percent)}
        status={isBreached ? 'exception' : 'active'}
        strokeColor={isBreached ? '#dc2626' : '#2563eb'}
        showInfo={false}
      />
    </Card>
  );
}

export default function ClientPortal() {
  const { user, logout } = useAuth();
  const { can } = usePermission();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<{ filePath: string; fileName: string } | null>(null);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [description, setDescription] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [form] = Form.useForm();
  const queryClient = useQueryClient();

  const [portalTab, setPortalTab] = useState('tickets');
  const [kbSearch, setKbSearch] = useState('');

  const [paletteVisible, setPaletteVisible] = useState(false);

  const [csatRatingInput, setCsatRatingInput] = useState<number>(5);
  const [csatCommentInput, setCsatCommentInput] = useState<string>('');
  const [csatTagsInput, setCsatTagsInput] = useState<string[]>([]);

  const canCreateTicket = can(Resource.TICKET, Action.CREATE);
  const canUpdateTicket = can(Resource.TICKET, Action.UPDATE);
  const canDeleteTicket = can(Resource.TICKET, Action.DELETE);

  useEffect(() => {
    api.get('/admin/departments')
      .then(r => setDepartments(Array.isArray(r.data) ? r.data : []))
      .catch(console.error);
  }, []);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteVisible(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: async () => (await api.get('/tickets')).data,
    refetchInterval: 30000,
  });

  const { data: myCsatList = [] } = useQuery<any[]>({
    queryKey: ['my-csat-list'],
    queryFn: async () => (await api.get('/csat')).data,
  });

  const { data: myAssets = [], isLoading: assetsLoading } = useQuery({
    queryKey: ['client-assets'],
    queryFn: async () => (await api.get('/assets')).data,
    refetchInterval: 30000,
  });

  const { data: myVisits = [], isLoading: visitsLoading } = useQuery({
    queryKey: ['client-visits'],
    queryFn: async () => (await api.get('/field-service')).data,
    refetchInterval: 30000,
  });

  const { data: myContracts = [] } = useQuery({
    queryKey: ['client-contracts'],
    queryFn: async () => (await api.get('/contracts')).data,
  });

  const stats = {
    total: tickets.length,
    open: tickets.filter((t: Ticket) => t.status === 'OPEN').length,
    inProgress: tickets.filter((t: Ticket) => t.status === 'IN_PROGRESS').length,
    resolved: tickets.filter((t: Ticket) => isTicketResolvedStatus(t.status)).length,
  };

  const createMutation = useMutation({
    mutationFn: async (values: { title: string; department: string; priority?: string; otAssetTag?: string; assetId?: string }) => {
      const fd = new FormData();
      fd.append('title', values.title);
      fd.append('description', description);
      fd.append('chosenDeptId', values.department);
      fd.append('priority', values.priority || 'MEDIUM');
      if (values.assetId) {
        fd.append('assetId', values.assetId);
        const sel = myAssets.find((a: any) => a.id === values.assetId);
        if (sel) {
          fd.append('otAssetTag', sel.assetTag);
        }
      } else if (values.otAssetTag) {
        fd.append('otAssetTag', values.otAssetTag);
      }
      fileList.forEach(f => {
        if (f.originFileObj) {
          fd.append('files', f.originFileObj);
        }
      });
      return api.post('/tickets', fd);
    },
    onSuccess: () => {
      notification.success({ message: 'Ticket Submitted', description: 'Your support ticket has been created and routed to the department queue.' });
      setCreateOpen(false);
      form.resetFields();
      setFileList([]);
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: (err: any) => notification.error({ message: 'Error', description: err?.response?.data?.error || 'Failed to create ticket' }),
  });

  const completeMutation = useMutation({
    mutationFn: (id: number) => api.patch(`/tickets/${id}/complete`),
    onSuccess: () => {
      notification.success({ message: 'Ticket Updated', description: 'Ticket marked as completed.' });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      setSelectedTicket(null);
    },
    onError: (err: any) => {
      notification.error({ message: 'Action Denied', description: err?.response?.data?.error || 'Could not update ticket status.' });
    },
  });

  const submitCsatMutation = useMutation({
    mutationFn: async ({ ticketId, rating, comment, tags }: { ticketId: number; rating: number; comment: string; tags: string[] }) => {
      return api.post('/csat', { ticketId, rating, comment, tags });
    },
    onSuccess: (res) => {
      notification.success({
        message: 'Thank you for your feedback',
        description: `Your ${res.data.rating}-star rating has been recorded.`,
      });
      setCsatCommentInput('');
      setCsatTagsInput([]);
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['my-csat-list'] });
      if (selectedTicket) {
        setSelectedTicket({
          ...selectedTicket,
          csatRating: res.data.rating,
          csatComment: res.data.comment,
          csatSubmittedAt: res.data.createdAt,
        });
      }
    },
    onError: (err: any) => {
      notification.error({
        message: 'Unable to submit rating',
        description: err?.response?.data?.error || 'Could not record feedback.',
      });
    },
  });

  const reopenViaCsatMutation = useMutation({
    mutationFn: async ({ csatId, reason }: { csatId: string; reason?: string }) => {
      return api.post(`/csat/${csatId}/reopen`, { reason });
    },
    onSuccess: (res) => {
      notification.success({
        message: 'Ticket Reopened',
        description: 'Your case has been reopened and escalated for quality follow-up.',
      });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['my-csat-list'] });
      if (res.data?.ticket) {
        setSelectedTicket(res.data.ticket);
      }
    },
    onError: (err: any) => {
      notification.error({
        message: 'Reopen failed',
        description: err?.response?.data?.error || 'Could not reopen ticket.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/tickets/${id}`),
    onSuccess: () => {
      notification.success({ message: 'Ticket Deleted', description: 'Ticket deleted successfully.' });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      setSelectedTicket(null);
    },
    onError: (err: any) => {
      notification.error({ message: 'Error', description: err.response?.data?.error || 'Failed to delete ticket' });
    }
  });

  const handleDeleteTicket = (id: number) => {
    Modal.confirm({
      title: 'Delete this support ticket?',
      content: 'This action is permanent and will remove the ticket, attachments, and messaging history.',
      okText: 'Delete Ticket',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: () => {
        deleteMutation.mutate(id);
      }
    });
  };

  const getStepStatus = (ticket: Ticket) => {
    const statusMap: Record<string, number> = { OPEN: 0, IN_PROGRESS: 1, RESOLVED: 2, COMPLETED: 2, CLOSED: 2 };
    return statusMap[ticket.status] ?? 0;
  };

  const getSlaStatus = (ticket: Ticket) => {
    if (isTicketResolvedStatus(ticket.status)) {
      return { text: 'Resolved', color: 'green' };
    }
    const slaHours = getSlaHoursForPriority(ticket.priority);
    const createdTime = new Date(ticket.createdAt || Date.now()).getTime();
    const deadline = ticket.slaDeadline
      ? new Date(ticket.slaDeadline).getTime()
      : createdTime + slaHours * 60 * 60 * 1000;
    const now = Date.now();
    const timeLeftMs = deadline - now;

    if (timeLeftMs < 0) {
      return { text: 'SLA Breached', color: 'red' };
    } else if (timeLeftMs < 4 * 60 * 60 * 1000) {
      const hoursLeft = Math.max(0, Math.round(timeLeftMs / (60 * 60 * 1000)));
      return { text: `Urgent (${hoursLeft}h left)`, color: 'orange' };
    } else {
      const hoursLeft = Math.round(timeLeftMs / (60 * 60 * 1000));
      return { text: `Active (${hoursLeft}h left)`, color: 'blue' };
    }
  };

  const filteredKb = kbArticles.filter(art => {
    const q = kbSearch.toLowerCase().trim();
    if (!q) return true;
    return art.title.toLowerCase().includes(q) || art.category.toLowerCase().includes(q);
  });

  const recentUpdates = tickets
    .filter((t: Ticket) => t.status === 'IN_PROGRESS' || isTicketResolvedStatus(t.status))
    .slice(0, 5);

  const renderNotifications = () => (
    <div style={{ width: 280 }}>
      <div style={{ fontWeight: 600, paddingBottom: 8, borderBottom: '1px solid #e2e8f0', color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
        <BellOutlined style={{ color: '#2563eb' }} />
        <span>Recent Activity</span>
      </div>
      <div style={{ maxHeight: 220, overflowY: 'auto', paddingTop: 8 }}>
        {recentUpdates.length > 0 ? (
          recentUpdates.map((t: Ticket) => (
            <div key={t.id} style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }} onClick={() => setSelectedTicket(t)}>
              <span style={{ fontSize: 11, color: '#2563eb', fontFamily: 'monospace', fontWeight: 600 }}>{t.ticketKey}</span>
              <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                Status updated to{' '}
                <Tag color={t.status === 'COMPLETED' ? 'green' : 'orange'} style={{ fontSize: 10, padding: '0 4px', margin: 0 }}>
                  {t.status}
                </Tag>
              </div>
            </div>
          ))
        ) : (
          <div style={{ textAlign: 'center', padding: '16px 0', color: '#64748b', fontSize: 12 }}>No recent ticket updates.</div>
        )}
      </div>
    </div>
  );

  const whiteCardStyle = {
    background: '#ffffff',
    borderRadius: 12,
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  };

  const navItems = [
    { key: 'tickets', label: 'Tickets & Support', icon: <DashboardOutlined /> },
    { key: 'equipment', label: `My Equipment (${myAssets.length})`, icon: <DesktopOutlined /> },
    { key: 'visits', label: 'On-Site Visits', icon: <CarOutlined /> },
    { key: 'payments', label: 'Invoices & Contracts', icon: <CreditCardOutlined /> },
    { key: 'kb', label: 'Knowledge Base', icon: <BookOutlined /> },
  ];

  return (
    <>
      <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a' }}>
        <nav
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 100,
            background: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            padding: '12px 24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', maxWidth: 1400, margin: '0 auto', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
              <div style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }} onClick={() => setPortalTab('tickets')}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    background: '#2563eb',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                    color: '#ffffff',
                    flexShrink: 0,
                  }}
                >
                  <SafetyCertificateOutlined />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
                      ITBOX Support Pro
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: '#64748b', fontWeight: 500, whiteSpace: 'nowrap' }}>Client Operations Portal</span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {navItems.map(item => {
                  const active = portalTab === item.key;
                  return (
                    <Button
                      key={item.key}
                      type={active ? 'primary' : 'text'}
                      icon={item.icon}
                      onClick={() => setPortalTab(item.key)}
                      style={{
                        borderRadius: 8,
                        fontWeight: 500,
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        ...(active
                          ? { background: '#2563eb', borderColor: '#2563eb', color: '#ffffff' }
                          : { color: '#475569' }),
                      }}
                    >
                      {item.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Tooltip title="Command Palette (Ctrl+K)">
                <Button
                  icon={<SearchOutlined />}
                  onClick={() => setPaletteVisible(true)}
                  style={{ borderRadius: 8, borderColor: '#e2e8f0', color: '#475569', whiteSpace: 'nowrap', flexShrink: 0 }}
                >
                  Search
                </Button>
              </Tooltip>
              <Popover content={renderNotifications()} trigger="click" placement="bottomRight">
                <Badge dot={recentUpdates.length > 0}>
                  <Button shape="circle" icon={<BellOutlined />} type="text" style={{ color: '#475569' }} />
                </Badge>
              </Popover>
              <Avatar style={{ background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe' }} icon={<UserOutlined />} />
              <span style={{ fontWeight: 500, color: '#0f172a', fontSize: 13, whiteSpace: 'nowrap' }}>
                {user?.fullName || user?.email}
              </span>
              <Button onClick={logout} type="text" icon={<LogoutOutlined />} danger style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                Sign out
              </Button>
              {canCreateTicket && (
                <Button
                  onClick={() => setCreateOpen(true)}
                  type="primary"
                  icon={<PlusOutlined />}
                  style={{
                    background: '#2563eb',
                    borderColor: '#2563eb',
                    borderRadius: 8,
                    fontWeight: 600,
                    height: 36,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  New Ticket
                </Button>
              )}
            </div>
          </div>
        </nav>

        <div style={{ maxWidth: 1400, margin: '0 auto', padding: '28px 24px' }}>
          {portalTab === 'tickets' ? (
            <>
              <div style={{ marginBottom: 28 }}>
                <Title level={2} style={{ marginBottom: 4, fontWeight: 700, letterSpacing: '-0.02em', color: '#0f172a' }}>
                  Welcome back, {user?.fullName?.split(' ')[0] || 'Client'}
                </Title>
                <Paragraph style={{ color: '#64748b', marginBottom: 20 }}>
                  Track support requests, review SLA timelines, and communicate directly with your assigned engineering team.
                </Paragraph>
                <Row gutter={[16, 16]}>
                  {[
                    { label: 'Total Tickets', value: stats.total, icon: <FileTextOutlined />, color: '#2563eb', bg: '#eff6ff' },
                    { label: 'Open Queue', value: stats.open, icon: <ExclamationCircleOutlined />, color: '#d97706', bg: '#fffbeb' },
                    { label: 'In Progress', value: stats.inProgress, icon: <ClockCircleOutlined />, color: '#0284c7', bg: '#f0f9ff' },
                    { label: 'Resolved', value: stats.resolved, icon: <CheckCircleOutlined />, color: '#059669', bg: '#ecfdf5' },
                  ].map(s => (
                    <Col xs={24} sm={12} md={6} key={s.label}>
                      <Card style={whiteCardStyle} styles={{ body: { padding: '18px 20px' } }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          <div
                            style={{
                              width: 44,
                              height: 44,
                              borderRadius: 10,
                              background: s.bg,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 20,
                              color: s.color,
                              flexShrink: 0,
                            }}
                          >
                            {s.icon}
                          </div>
                          <div>
                            <div style={{ fontSize: 26, fontWeight: 700, color: '#0f172a', lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>
                              {s.value}
                            </div>
                            <div style={{ fontSize: 13, color: '#64748b', fontWeight: 500, marginTop: 2 }}>{s.label}</div>
                          </div>
                        </div>
                      </Card>
                    </Col>
                  ))}
                </Row>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <Title level={4} style={{ margin: 0, fontWeight: 600, color: '#0f172a' }}>My Support Tickets</Title>
                  {canCreateTicket && (
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => setCreateOpen(true)}
                      style={{ borderRadius: 8, background: '#2563eb', borderColor: '#2563eb' }}
                    >
                      Create Ticket
                    </Button>
                  )}
                </div>

                {isLoading && (
                  <div style={{ textAlign: 'center', padding: 60 }}>
                    <Spin size="large" />
                  </div>
                )}

                {tickets.length === 0 && !isLoading && (
                  <Card style={whiteCardStyle}>
                    <EmptyState
                      icon={<FileTextOutlined style={{ fontSize: 32, color: '#94a3b8' }} />}
                      title="No support tickets yet"
                      description="Submit a support request and an engineer will review your issue promptly."
                      actionLabel={canCreateTicket ? 'Create First Ticket' : undefined}
                      onAction={canCreateTicket ? () => setCreateOpen(true) : undefined}
                    />
                  </Card>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {tickets.map((t: Ticket) => {
                    const sla = getSlaStatus(t);
                    const isClosedOrResolved = isTicketResolvedStatus(t.status);
                    return (
                      <Card
                        key={t.id}
                        style={{
                          ...whiteCardStyle,
                          cursor: 'pointer',
                        }}
                        styles={{ body: { padding: '18px 20px' } }}
                        onClick={() => {
                          setSelectedTicket(t);
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontFamily: 'monospace',
                                  fontSize: 12,
                                  color: '#2563eb',
                                  fontWeight: 600,
                                  background: '#eff6ff',
                                  border: '1px solid #bfdbfe',
                                  padding: '2px 8px',
                                  borderRadius: 6,
                                }}
                              >
                                {t.ticketKey}
                              </span>
                              <Badge status={statusConfig[t.status]?.color} text={statusConfig[t.status]?.label || t.status} />
                              <TicketPriorityBadge priority={t.priority} compact />
                              <Tag color={sla.color} style={{ borderRadius: 6 }}>{sla.text}</Tag>
                              {t.csatRating && (
                                <Tag color="gold" icon={<StarFilled />} style={{ borderRadius: 6, fontWeight: 600 }}>
                                  {t.csatRating}/5 Rated
                                </Tag>
                              )}
                            </div>
                            <div style={{ fontWeight: 600, fontSize: 15, color: '#0f172a', marginBottom: 6 }}>
                              {t.title}
                            </div>
                            <div style={{ fontSize: 13, color: '#64748b', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                              <span><CustomerServiceOutlined style={{ marginRight: 4 }} /> {t.assignedDept?.name || 'Unassigned'}</span>
                              <span><ClockCircleOutlined style={{ marginRight: 4 }} /> {t.createdAt ? new Date(t.createdAt).toLocaleDateString() : ''}</span>
                              {Boolean(t.attachments && t.attachments.length > 0) && (
                                <span><FileTextOutlined style={{ marginRight: 4 }} /> {t.attachments?.length} file(s)</span>
                              )}
                            </div>
                          </div>
                          <Space>
                            {isClosedOrResolved && !t.csatRating && (
                              <Button
                                type="default"
                                icon={<StarFilled style={{ color: '#f59e0b' }} />}
                                style={{ borderRadius: 8 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTicket(t);
                                }}
                              >
                                Rate Support
                              </Button>
                            )}
                            <Button
                              type="default"
                              icon={<MessageOutlined />}
                              style={{ borderRadius: 8, borderColor: '#cbd5e1', color: '#0f172a' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTicket(t);
                              }}
                            >
                              View Details
                            </Button>
                          </Space>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            </>
          ) : portalTab === 'equipment' ? (
            <div>
              <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
                <div>
                  <Title level={3} style={{ fontWeight: 700, margin: 0, color: '#0f172a' }}>
                    <DesktopOutlined style={{ color: '#2563eb', marginRight: 10 }} />
                    Registered Infrastructure & Equipment
                  </Title>
                  <Paragraph type="secondary" style={{ marginTop: 4, marginBottom: 0 }}>
                    Hardware health index, network interfaces, serial numbers, and warranty coverage for your organization.
                  </Paragraph>
                </div>
                {canCreateTicket && (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setCreateOpen(true)}
                    style={{ background: '#2563eb', borderColor: '#2563eb', borderRadius: 8, height: 38 }}
                  >
                    Report Hardware Incident
                  </Button>
                )}
              </div>

              {assetsLoading ? (
                <div style={{ textAlign: 'center', padding: 60 }}><Spin size="large" /></div>
              ) : myAssets.length === 0 ? (
                <Card style={whiteCardStyle}>
                  <EmptyState
                    icon={<DesktopOutlined style={{ fontSize: 32, color: '#94a3b8' }} />}
                    title="No Equipment Registered"
                    description="Contact your ITBOX account manager to register managed hardware assets."
                  />
                </Card>
              ) : (
                <Row gutter={[16, 16]}>
                  {myAssets.map((asset: any) => {
                    const statusColors: Record<string, string> = {
                      OPERATIONAL: 'green',
                      DEGRADED: 'orange',
                      MAINTENANCE: 'blue',
                      OFFLINE: 'red',
                      RETIRED: 'default'
                    };

                    const getAssetIcon = (type: string) => {
                      switch (type?.toUpperCase()) {
                        case 'FIREWALL': return <SafetyCertificateOutlined style={{ color: '#dc2626', fontSize: 22 }} />;
                        case 'SERVER': return <HddOutlined style={{ color: '#2563eb', fontSize: 22 }} />;
                        case 'SWITCH': return <WifiOutlined style={{ color: '#059669', fontSize: 22 }} />;
                        case 'PLC': return <ToolOutlined style={{ color: '#d97706', fontSize: 22 }} />;
                        default: return <DesktopOutlined style={{ color: '#2563eb', fontSize: 22 }} />;
                      }
                    };

                    return (
                      <Col xs={24} md={12} lg={8} key={asset.id}>
                        <Card
                          style={{
                            ...whiteCardStyle,
                            height: '100%',
                          }}
                          styles={{
                            body: {
                              height: '100%',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                            }
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div
                                  style={{
                                    width: 42,
                                    height: 42,
                                    borderRadius: 10,
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  {getAssetIcon(asset.type)}
                                </div>
                                <div>
                                  <div style={{ fontFamily: 'monospace', fontSize: 12, color: '#2563eb', fontWeight: 600 }}>
                                    {asset.assetTag}
                                  </div>
                                  <div style={{ fontWeight: 600, fontSize: 15, color: '#0f172a' }}>
                                    {asset.name}
                                  </div>
                                </div>
                              </div>
                              <Tag color={statusColors[asset.status] || 'default'} style={{ borderRadius: 6, fontWeight: 600 }}>
                                {asset.status}
                              </Tag>
                            </div>

                            <div
                              style={{
                                background: '#f8fafc',
                                borderRadius: 8,
                                padding: '10px 12px',
                                marginBottom: 16,
                                border: '1px solid #e2e8f0',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 12 }}>
                                <span style={{ color: '#64748b' }}>Health Index</span>
                                <strong style={{ color: asset.healthScore >= 90 ? '#059669' : asset.healthScore >= 70 ? '#d97706' : '#dc2626', fontVariantNumeric: 'tabular-nums' }}>
                                  {asset.healthScore}%
                                </strong>
                              </div>
                              <Progress
                                percent={asset.healthScore}
                                showInfo={false}
                                strokeColor={asset.healthScore >= 90 ? '#059669' : asset.healthScore >= 70 ? '#d97706' : '#dc2626'}
                                size="small"
                              />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px', fontSize: 12, marginBottom: 16 }}>
                              <div>
                                <span style={{ color: '#64748b', display: 'block' }}>Make / Model</span>
                                <strong style={{ color: '#0f172a' }}>{asset.manufacturer} {asset.model}</strong>
                              </div>
                              <div>
                                <span style={{ color: '#64748b', display: 'block' }}>IP Address</span>
                                <code style={{ fontSize: 11, background: '#f1f5f9', padding: '2px 6px', borderRadius: 4, color: '#0f172a' }}>
                                  {asset.ipAddress || 'DHCP / Dynamic'}
                                </code>
                              </div>
                              <div>
                                <span style={{ color: '#64748b', display: 'block' }}>Serial Number</span>
                                <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#334155' }}>{asset.serialNumber}</span>
                              </div>
                              <div>
                                <span style={{ color: '#64748b', display: 'block' }}>Location</span>
                                <span style={{ color: '#0f172a' }}><EnvironmentOutlined style={{ marginRight: 4 }} />{asset.location}</span>
                              </div>
                              {asset.warrantyExpiry && (
                                <div style={{ gridColumn: 'span 2' }}>
                                  <span style={{ color: '#64748b', display: 'block' }}>Warranty / SLA Support</span>
                                  <Tag color="blue" style={{ borderRadius: 4, marginTop: 2, fontSize: 11 }}>
                                    Active until {asset.warrantyExpiry}
                                  </Tag>
                                </div>
                              )}
                            </div>
                          </div>

                          {canCreateTicket && (
                            <Button
                              type="default"
                              block
                              icon={<ThunderboltOutlined />}
                              onClick={() => {
                                form.setFieldsValue({
                                  title: `Issue with ${asset.name} (${asset.assetTag})`,
                                  assetId: asset.id,
                                  otAssetTag: asset.assetTag,
                                  priority: asset.status === 'OFFLINE' ? 'CRITICAL' : 'HIGH',
                                });
                                setCreateOpen(true);
                              }}
                              style={{
                                borderRadius: 8,
                                borderColor: '#2563eb',
                                color: '#2563eb',
                                fontWeight: 500,
                                marginTop: 8,
                              }}
                            >
                              Report Issue for this Asset
                            </Button>
                          )}
                        </Card>
                      </Col>
                    );
                  })}
                </Row>
              )}
            </div>
          ) : portalTab === 'visits' ? (
            <div>
              <div style={{ marginBottom: 24 }}>
                <Title level={3} style={{ fontWeight: 700, margin: 0, color: '#0f172a' }}>
                  <CarOutlined style={{ color: '#2563eb', marginRight: 10 }} />
                  On-Site Field Technician Visits
                </Title>
                <Paragraph type="secondary" style={{ marginTop: 4, marginBottom: 0 }}>
                  Scheduled field dispatches, hardware replacements, and on-site engineering intervention reports.
                </Paragraph>
              </div>

              {visitsLoading ? (
                <div style={{ textAlign: 'center', padding: 60 }}><Spin size="large" /></div>
              ) : myVisits.length === 0 ? (
                <Card style={whiteCardStyle}>
                  <EmptyState
                    icon={<CarOutlined style={{ fontSize: 32, color: '#94a3b8' }} />}
                    title="No Scheduled Field Visits"
                    description="There are currently no active on-site technician dispatches requested."
                  />
                </Card>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {myVisits.map((order: any) => {
                    const statusTags: Record<string, { color: string; label: string }> = {
                      SCHEDULED: { color: 'blue', label: 'Scheduled' },
                      EN_ROUTE: { color: 'purple', label: 'Technician En Route' },
                      ON_SITE: { color: 'orange', label: 'On-Site Intervening' },
                      COMPLETED: { color: 'green', label: 'Completed' },
                      CANCELLED: { color: 'default', label: 'Cancelled' },
                    };

                    const tagInfo = statusTags[order.status] || { color: 'default', label: order.status };

                    return (
                      <Card
                        key={order.id}
                        style={whiteCardStyle}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                              <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#2563eb', fontSize: 13 }}>
                                {order.orderNumber}
                              </span>
                              <Tag color={tagInfo.color} style={{ borderRadius: 6, fontWeight: 600 }}>
                                {tagInfo.label}
                              </Tag>
                              {order.ticketKey && (
                                <Tag color="geekblue" style={{ borderRadius: 6 }}>
                                  Ticket: {order.ticketKey}
                                </Tag>
                              )}
                            </div>

                            <div style={{ fontSize: 15, fontWeight: 600, color: '#0f172a', marginBottom: 8 }}>
                              {order.description}
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, fontSize: 13, color: '#64748b', marginBottom: 10 }}>
                              <span><ClockCircleOutlined style={{ marginRight: 5, color: '#2563eb' }} /> <strong>Scheduled:</strong> {order.scheduledDate} ({order.scheduledTimeWindow})</span>
                              <span><EnvironmentOutlined style={{ marginRight: 5, color: '#dc2626' }} /> <strong>Site:</strong> {order.locationAddress}</span>
                              {order.technicianName && (
                                <span><UserOutlined style={{ marginRight: 5, color: '#059669' }} /> <strong>Assigned Tech:</strong> {order.technicianName}</span>
                              )}
                            </div>

                            {order.partsRequired && order.partsRequired.length > 0 && (
                              <div style={{ marginTop: 8 }}>
                                <span style={{ fontSize: 12, color: '#64748b', marginRight: 8 }}>Parts / Materials:</span>
                                {order.partsRequired.map((part: string, idx: number) => (
                                  <Tag key={idx} style={{ borderRadius: 4, fontSize: 11 }}>{part}</Tag>
                                ))}
                              </div>
                            )}

                            {order.resolutionNotes && (
                              <div
                                style={{
                                  marginTop: 12,
                                  padding: '8px 12px',
                                  background: '#ecfdf5',
                                  borderRadius: 8,
                                  border: '1px solid #a7f3d0',
                                  color: '#065f46',
                                  fontSize: 12,
                                }}
                              >
                                <strong>Technician Sign-Off Notes:</strong> {order.resolutionNotes}
                              </div>
                            )}
                          </div>

                          {order.technicianPhone && (
                            <Button
                              type="primary"
                              icon={<PhoneOutlined />}
                              href={`tel:${order.technicianPhone}`}
                              style={{ background: '#059669', borderColor: '#059669', borderRadius: 8 }}
                            >
                              Call Technician
                            </Button>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ) : portalTab === 'payments' ? (
            <div>
              {myContracts.length > 0 && (
                <Card
                  style={{
                    ...whiteCardStyle,
                    marginBottom: 24,
                    border: '1px solid #bfdbfe',
                    background: '#ffffff',
                  }}
                >
                  <Row gutter={[24, 20]} align="middle">
                    <Col xs={24} md={14}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                        <Tag color="gold" icon={<StarFilled />} style={{ fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 6 }}>
                          {myContracts[0].slaTier} SLA PLAN
                        </Tag>
                        <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#2563eb', fontWeight: 600 }}>
                          {myContracts[0].contractNumber}
                        </span>
                        <Tag color="green" style={{ borderRadius: 6 }}>{myContracts[0].status}</Tag>
                      </div>
                      <Title level={4} style={{ margin: '0 0 6px 0', fontWeight: 700, color: '#0f172a' }}>
                        {myContracts[0].planName}
                      </Title>
                      <Paragraph type="secondary" style={{ margin: 0, fontSize: 13 }}>
                        Valid through {myContracts[0].renewalDate} • Standard billing in <strong>{myContracts[0].currency}</strong> ({myContracts[0].monthlyFee?.toLocaleString()} {myContracts[0].currency}/month)
                      </Paragraph>
                    </Col>
                    <Col xs={24} md={10}>
                      <div
                        style={{
                          background: '#f8fafc',
                          padding: '16px 20px',
                          borderRadius: 10,
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
                          <span style={{ color: '#475569' }}>Monthly Engineering Hours Quota</span>
                          <strong style={{ color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                            {myContracts[0].usedHoursThisMonth}h / {myContracts[0].monthlyHours}h used
                          </strong>
                        </div>
                        <Progress
                          percent={Math.round((myContracts[0].usedHoursThisMonth / myContracts[0].monthlyHours) * 100)}
                          strokeColor="#2563eb"
                          status="active"
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 11, color: '#64748b' }}>
                          <span>Remaining this cycle: <strong>{(myContracts[0].monthlyHours - myContracts[0].usedHoursThisMonth).toFixed(1)}h</strong></span>
                          <span>24/7 Hot-Standby Active</span>
                        </div>
                      </div>
                    </Col>
                  </Row>
                </Card>
              )}

              <ClientPayments darkMode={false} />
            </div>
          ) : portalTab === 'kb' ? (
            <Card style={whiteCardStyle}>
              <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
                <div>
                  <Title level={3} style={{ fontWeight: 700, margin: 0, color: '#0f172a' }}>
                    <BookOutlined style={{ color: '#2563eb', marginRight: 8 }} /> Technical Knowledge Base
                  </Title>
                  <Paragraph type="secondary" style={{ marginTop: 6, marginBottom: 0 }}>
                    Access industrial standard operating procedures and emergency recovery guides.
                  </Paragraph>
                </div>
                <Input
                  placeholder="Search documentation..."
                  prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                  allowClear
                  value={kbSearch}
                  onChange={e => setKbSearch(e.target.value)}
                  style={{ width: 320, borderRadius: 8 }}
                  size="large"
                />
              </div>

              <Collapse
                accordion
                defaultActiveKey={['1']}
                style={{ background: 'transparent', border: 'none' }}
                items={filteredKb.map(art => ({
                  key: art.key,
                  label: (
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', paddingRight: 12, alignItems: 'center' }}>
                      <strong style={{ fontSize: 14, color: '#0f172a' }}>{art.title}</strong>
                      <Tag color="blue" style={{ borderRadius: 6 }}>{art.category}</Tag>
                    </div>
                  ),
                  children: (
                    <div
                      style={{ lineHeight: 1.7, color: '#334155', padding: '4px 0' }}
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(art.content) }}
                    />
                  ),
                  style: {
                    background: '#f8fafc',
                    borderRadius: 10,
                    marginBottom: 10,
                    border: '1px solid #e2e8f0',
                  },
                }))}
              />
            </Card>
          ) : (
            <ClientPayments darkMode={false} />
          )}
        </div>

        <Modal
          title={<div style={{ fontWeight: 600, fontSize: 18, color: '#0f172a' }}>Submit a Support Ticket</div>}
          open={createOpen}
          onCancel={() => { setCreateOpen(false); form.resetFields(); setFileList([]); setDescription(''); }}
          footer={null}
          width={700}
          style={{ top: 40 }}
          styles={{ body: { padding: '20px 24px' } }}
        >
          <Form form={form} layout="vertical" onFinish={createMutation.mutate}>
            <Form.Item name="title" label="Title" rules={[{ required: true, message: 'Please enter a title' }]}>
              <Input placeholder="Brief summary of the issue" size="large" style={{ borderRadius: 8 }} />
            </Form.Item>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="department" label="Department" rules={[{ required: true, message: 'Please select a department' }]}>
                  <Select size="large" placeholder="Select department">
                    {departments.map(d => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="priority" label="Priority" initialValue="MEDIUM">
                  <Select size="large">
                    <Select.Option value="LOW">Low</Select.Option>
                    <Select.Option value="MEDIUM">Medium</Select.Option>
                    <Select.Option value="HIGH">High</Select.Option>
                    <Select.Option value="CRITICAL">Critical</Select.Option>
                  </Select>
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={14}>
                <Form.Item name="assetId" label="Affected Infrastructure / Equipment (optional)">
                  <Select
                    size="large"
                    placeholder="Select registered hardware"
                    allowClear
                    onChange={(val) => {
                      const sel = myAssets.find((a: any) => a.id === val);
                      if (sel) {
                        form.setFieldsValue({ otAssetTag: sel.assetTag });
                      }
                    }}
                  >
                    {myAssets.map((a: any) => (
                      <Select.Option key={a.id} value={a.id}>
                        {a.name} ({a.assetTag})
                      </Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={10}>
                <Form.Item name="otAssetTag" label="Asset / Equipment Tag">
                  <Input placeholder="e.g. ITB-FW-001 or PLC-002" size="large" style={{ borderRadius: 8 }} />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item label="Description" required>
              <RichTextEditor value={description} onChange={setDescription} />
            </Form.Item>
            <Form.Item label="Attachments">
              <Upload beforeUpload={() => false} fileList={fileList} onChange={({ fileList }) => setFileList(fileList)} multiple>
                <Button icon={<UploadOutlined />} style={{ borderRadius: 8 }}>Attach Files</Button>
              </Upload>
            </Form.Item>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <Button onClick={() => { setCreateOpen(false); form.resetFields(); }} style={{ borderRadius: 8 }}>Cancel</Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={createMutation.isPending}
                style={{ background: '#2563eb', borderColor: '#2563eb', borderRadius: 8, minWidth: 132 }}
              >
                Submit Ticket
              </Button>
            </div>
          </Form>
        </Modal>

        <Drawer
          open={!!selectedTicket}
          onClose={() => setSelectedTicket(null)}
          width={720}
          title={
            <div>
              <div style={{ fontFamily: 'monospace', fontSize: 12, color: '#2563eb', marginBottom: 2 }}>
                {selectedTicket?.ticketKey}
              </div>
              <div style={{ fontWeight: 600, fontSize: 17, color: '#0f172a' }}>{selectedTicket?.title}</div>
            </div>
          }
          extra={
            <Space>
              {selectedTicket && canDeleteTicket && (
                <Button
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => handleDeleteTicket(Number(selectedTicket.id))}
                  style={{ borderRadius: 8 }}
                >
                  Delete Ticket
                </Button>
              )}
              {canUpdateTicket && !isTicketResolvedStatus(selectedTicket?.status) && (
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  onClick={() => selectedTicket && completeMutation.mutate(Number(selectedTicket.id))}
                  loading={completeMutation.isPending}
                  style={{ background: '#059669', borderColor: '#059669', borderRadius: 8 }}
                >
                  Mark Resolved
                </Button>
              )}
            </Space>
          }
          styles={{ body: { padding: '20px 24px', background: '#f8fafc' } }}
        >
          {selectedTicket && (
            <Tabs
              defaultActiveKey="1"
              items={[
                {
                  key: '1',
                  label: <span><FileTextOutlined /> Details</span>,
                  children: (
                    <div>
                      <Steps
                        current={getStepStatus(selectedTicket)}
                        size="small"
                        style={{ marginBottom: 20 }}
                        items={[
                          { title: 'Open' },
                          { title: 'In Progress' },
                          { title: 'Resolved' },
                        ]}
                      />
                      <SlaCountdown ticket={selectedTicket} />
                      <div
                        style={{
                          display: 'flex',
                          gap: 12,
                          marginBottom: 20,
                          marginTop: 8,
                          flexWrap: 'wrap',
                          background: '#ffffff',
                          padding: '12px 16px',
                          borderRadius: 10,
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <div style={{ flex: 1 }}>
                          <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            SLA Response Window
                          </span>
                          <Tag color="blue" style={{ fontWeight: 600, marginTop: 4, borderRadius: 6, fontVariantNumeric: 'tabular-nums' }}>
                            {getSlaHoursForPriority(selectedTicket.priority)}h Target ({selectedTicket.priority})
                          </Tag>
                        </div>
                        <div style={{ flex: 1 }}>
                          <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            Assigned Engineer
                          </span>
                          <Tag color={selectedTicket.assignedAgent ? 'green' : 'default'} style={{ fontWeight: 600, marginTop: 4, borderRadius: 6 }}>
                            {selectedTicket.assignedAgent?.fullName || selectedTicket.assignedAgent?.email || 'Pending Queue Assignment'}
                          </Tag>
                        </div>
                      </div>
                      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
                        <Col span={8}>
                          <div style={{ color: '#64748b', fontSize: 11, marginBottom: 4, textTransform: 'uppercase' }}>Status</div>
                          <Badge status={statusConfig[selectedTicket.status]?.color} text={<b>{statusConfig[selectedTicket.status]?.label}</b>} />
                        </Col>
                        <Col span={8}>
                          <div style={{ color: '#64748b', fontSize: 11, marginBottom: 4, textTransform: 'uppercase' }}>Priority</div>
                          <Tag color={priorityConfig[selectedTicket.priority]?.color}>{selectedTicket.priority}</Tag>
                        </Col>
                        <Col span={8}>
                          <div style={{ color: '#64748b', fontSize: 11, marginBottom: 4, textTransform: 'uppercase' }}>Department</div>
                          <b>{selectedTicket.assignedDept?.name || 'Unassigned'}</b>
                        </Col>
                        <Col span={12}>
                          <div style={{ color: '#64748b', fontSize: 11, marginBottom: 4, textTransform: 'uppercase' }}>Submitted</div>
                          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{new Date(selectedTicket.createdAt || Date.now()).toLocaleString()}</span>
                        </Col>
                        {selectedTicket.otAssetTag && (
                          <Col span={12}>
                            <div style={{ color: '#64748b', fontSize: 11, marginBottom: 4, textTransform: 'uppercase' }}>OT Asset</div>
                            <code style={{ background: '#f1f5f9', padding: '4px 8px', borderRadius: 6, color: '#0f172a' }}>{selectedTicket.otAssetTag}</code>
                          </Col>
                        )}
                      </Row>
                      <div style={{ marginBottom: 20 }}>
                        <div style={{ color: '#64748b', fontSize: 11, marginBottom: 8, textTransform: 'uppercase' }}>Description</div>
                        <div
                          style={{ background: '#ffffff', padding: 16, borderRadius: 10, border: '1px solid #e2e8f0', lineHeight: 1.7, color: '#0f172a' }}
                          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(selectedTicket.description || '') }}
                        />
                      </div>

                      {['RESOLVED', 'COMPLETED', 'CLOSED'].includes(selectedTicket.status) && (() => {
                        const existingCsat = myCsatList.find((c: any) => Number(c.ticketId) === Number(selectedTicket.id));
                        const displayRating = selectedTicket.csatRating || existingCsat?.rating;
                        const displayComment = selectedTicket.csatComment || existingCsat?.comment;

                        if (displayRating) {
                          return (
                            <Card
                              size="small"
                              style={{
                                marginBottom: 20,
                                borderRadius: 10,
                                background: '#fffbeb',
                                border: '1px solid #fde68a',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                                <div>
                                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4, color: '#0f172a' }}>
                                    Your CSAT Support Rating
                                  </div>
                                  <Rate disabled value={displayRating} />
                                  {displayComment && (
                                    <p style={{ margin: '6px 0 0', fontSize: 12, color: '#475569' }}>
                                      "{displayComment}"
                                    </p>
                                  )}
                                </div>
                                {displayRating <= 3 && existingCsat && !existingCsat.reopened && (
                                  <Button
                                    danger
                                    size="small"
                                    icon={<RotateLeftOutlined />}
                                    loading={reopenViaCsatMutation.isPending}
                                    onClick={() =>
                                      reopenViaCsatMutation.mutate({
                                        csatId: existingCsat.id,
                                        reason: 'Client requested reopen after resolution review',
                                      })
                                    }
                                  >
                                    Reopen Ticket
                                  </Button>
                                )}
                                {existingCsat?.reopened && <Tag color="orange">Dispute Reopened</Tag>}
                              </div>
                            </Card>
                          );
                        }

                        return (
                          <Card
                            size="small"
                            style={{
                              marginBottom: 20,
                              borderRadius: 10,
                              background: '#ffffff',
                              border: '1px solid #bfdbfe',
                            }}
                          >
                            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4, color: '#0f172a' }}>
                              Rate Your Support Experience
                            </div>
                            <p style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                              Help us improve IT/OT service quality by rating this resolution.
                            </p>
                            <div style={{ marginBottom: 12 }}>
                              <Rate value={csatRatingInput} onChange={setCsatRatingInput} />
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                              {['Fast Resolution', 'Clear Communication', 'Deep Technical Skill', 'SLA Met', 'Needs Follow-Up'].map(tag => {
                                const active = csatTagsInput.includes(tag);
                                return (
                                  <Tag
                                    key={tag}
                                    color={active ? 'blue' : 'default'}
                                    style={{ cursor: 'pointer', userSelect: 'none' }}
                                    onClick={() =>
                                      setCsatTagsInput(prev => (active ? prev.filter(t => t !== tag) : [...prev, tag]))
                                    }
                                  >
                                    {tag}
                                  </Tag>
                                );
                              })}
                            </div>
                            <Input.TextArea
                              rows={2}
                              value={csatCommentInput}
                              onChange={e => setCsatCommentInput(e.target.value)}
                              placeholder="Optional feedback about resolution quality or engineer responsiveness..."
                              style={{ marginBottom: 10 }}
                            />
                            <Button
                              type="primary"
                              loading={submitCsatMutation.isPending}
                              onClick={() =>
                                submitCsatMutation.mutate({
                                  ticketId: Number(selectedTicket.id),
                                  rating: csatRatingInput,
                                  comment: csatCommentInput,
                                  tags: csatTagsInput,
                                })
                              }
                            >
                              Submit Feedback
                            </Button>
                          </Card>
                        );
                      })()}

                      {selectedTicket.attachments && selectedTicket.attachments.length > 0 && (
                        <div>
                          <div style={{ color: '#64748b', fontSize: 11, marginBottom: 8, textTransform: 'uppercase' }}>Attachments</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {selectedTicket.attachments.map((att) => {
                              const rawPath = att.storagePath || att.s3Path || '';
                              return (
                                <div
                                  key={att.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 12,
                                    padding: '8px 12px',
                                    background: '#ffffff',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 8,
                                    fontSize: 13,
                                  }}
                                >
                                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0f172a', fontWeight: 500 }}>
                                    <PaperClipOutlined style={{ color: '#2563eb' }} />
                                    {att.fileName}
                                  </span>
                                  <Space size={8}>
                                    <Button
                                      size="small"
                                      icon={<EyeOutlined />}
                                      onClick={() =>
                                        setPreviewAttachment({
                                          filePath: rawPath,
                                          fileName: att.fileName,
                                        })
                                      }
                                    >
                                      Preview
                                    </Button>
                                    <Button
                                      size="small"
                                      icon={<DownloadOutlined />}
                                      onClick={() =>
                                        downloadAuthenticatedFile(rawPath, att.fileName).catch(() =>
                                          notification.error({ message: 'Download failed', description: 'Could not download attachment.' })
                                        )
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
                  key: '2',
                  label: <span><MessageOutlined /> Live Chat</span>,
                  children: <TicketChat ticketId={Number(selectedTicket.id)} />,
                },
                {
                  key: '3',
                  label: <span><HistoryOutlined /> Audit Trail</span>,
                  children: <TicketTimeline auditLogs={selectedTicket.auditLogs} />,
                },
              ]}
            />
          )}
        </Drawer>

        <AuthenticatedPreviewModal
          open={Boolean(previewAttachment)}
          filePath={previewAttachment?.filePath || null}
          fileName={previewAttachment?.fileName}
          onClose={() => setPreviewAttachment(null)}
        />

        <CommandPalette
          visible={paletteVisible}
          onClose={() => setPaletteVisible(false)}
          tickets={tickets}
          onSelectTicket={(t) => setSelectedTicket(t)}
          onNavigate={(key) => {
            if (['tickets', 'equipment', 'visits', 'payments', 'kb'].includes(key)) {
              setPortalTab(key);
            } else if (key === 'analytics') {
              setPortalTab('kb');
            } else {
              setPortalTab('tickets');
            }
          }}
          onOpenCreate={() => setCreateOpen(true)}
        />
      </div>
    </>
  );
}