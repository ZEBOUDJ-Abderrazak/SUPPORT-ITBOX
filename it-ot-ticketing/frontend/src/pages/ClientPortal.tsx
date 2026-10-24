import { useState, useEffect } from 'react';
import {
  Button, Tag, Modal, Form, Input, Select, Upload,
  message, notification, Drawer, Row, Col, Card, Steps, Badge, Tabs, Timeline, Collapse, Spin, Divider, Typography, Space, Popover, Tooltip, Progress, Avatar, ConfigProvider, theme as antdTheme
} from 'antd';
import type { UploadFile } from 'antd';
import {
  PlusOutlined, UploadOutlined, ClockCircleOutlined,
  CheckCircleOutlined, ExclamationCircleOutlined, LogoutOutlined,
  FileTextOutlined, MessageOutlined, HistoryOutlined, SearchOutlined, BookOutlined, ThunderboltOutlined,
  BellOutlined, TagOutlined, DashboardOutlined, CustomerServiceOutlined, BulbOutlined, RocketOutlined, UserOutlined, CreditCardOutlined
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import RichTextEditor from '../components/RichTextEditor';
import TicketChat from '../components/TicketChat';
import CommandPalette from '../components/CommandPalette';
import ClientPayments from '../components/ClientPayments';
import { Ticket, Department, AuditLog } from '../types';

const { Panel } = Collapse;
const { Text, Title, Paragraph } = Typography;

const statusConfig: Record<string, { color: 'default' | 'processing' | 'success' | 'warning' | 'error'; label: string; icon: JSX.Element }> = {
  OPEN: { color: 'processing', label: 'Open', icon: <ExclamationCircleOutlined /> },
  IN_PROGRESS: { color: 'warning', label: 'In Progress', icon: <ClockCircleOutlined /> },
  COMPLETED: { color: 'success', label: 'Completed', icon: <CheckCircleOutlined /> },
  CLOSED: { color: 'default', label: 'Closed', icon: <CheckCircleOutlined /> },
};

const priorityConfig: Record<string, { color: string; gradient: string }> = {
  LOW: { color: 'green', gradient: 'linear-gradient(135deg, #10b981, #059669)' },
  MEDIUM: { color: 'gold', gradient: 'linear-gradient(135deg, #f59e0b, #d97706)' },
  HIGH: { color: 'volcano', gradient: 'linear-gradient(135deg, #f97316, #ea580c)' },
  CRITICAL: { color: 'red', gradient: 'linear-gradient(135deg, #ef4444, #dc2626)' },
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

function getAiDiagnostic(ticket: Ticket) {
  const desc = ((ticket.title || '') + ' ' + (ticket.description || '')).toLowerCase();
  if (desc.includes('plc') || desc.includes('ladder') || desc.includes('siemens') || desc.includes('allen') || desc.includes('schneider') || (ticket.otAssetTag && ticket.otAssetTag.startsWith('PLC'))) {
    return {
      domain: 'OT Industrial Control - Purdue Layer 1 (Controller)',
      summary: 'Suspected Siemens/Allen-Bradley controller CPU task loop lockup or hardware communication register timeout.',
      steps: [
        'Request technician to inspect LED status on the controller (verify if Run/Stop LEDs are blinking).',
        'Verify hardware wiring interfaces and termination resistor switches on Profibus/Profinet nodes.',
        'Perform diagnostic buffer read through TIA Portal or Connected Components Workbench.',
      ]
    };
  } else if (desc.includes('network') || desc.includes('ip') || desc.includes('connection') || desc.includes('ping') || desc.includes('scada') || desc.includes('hmi')) {
    return {
      domain: 'Industrial Networking & SCADA - Purdue Layer 2/3',
      summary: 'Suspected network card routing failure or VLAN port isolation issue between IT and OT network interfaces.',
      steps: [
        'Check OT Firewall (Palo Alto DMZ Gate) active session state for source IP blocking rules.',
        'Perform ping testing and tracepath mapping between SCADA Gateway and the PLC device IP.',
        'Verify local managed network switch configuration status (check for spanning tree loops).',
      ]
    };
  } else {
    return {
      domain: 'Enterprise Operations - Purdue Layer 4/5',
      summary: 'General system environment variable error or software configuration conflict.',
      steps: [
        'Check service logs on the host server.',
        'Verify authorization level and user access permissions.',
        'Reboot host node and check for system error persistence.',
      ]
    };
  }
}

function TicketTimeline({ auditLogs }: { auditLogs?: AuditLog[] }) {
  if (!auditLogs || auditLogs.length === 0) {
    return <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>No timeline events recorded yet.</div>;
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
              description = `Client marked this ticket as completed.`;
            } else if (log.action === 'USER_REOPENED') {
              color = 'red';
              actionText = 'Reopened by User';
              description = `Client reopened the ticket.`;
            }
          } catch (e) {
            description = `Action logged: ${log.action}`;
          }

          return {
            color,
            children: (
              <div style={{ marginBottom: 12 }}>
                <strong style={{ fontSize: 13, display: 'block', color: '#1e293b' }}>{actionText}</strong>
                <span style={{ fontSize: 12, color: '#64748b', display: 'block', margin: '2px 0 4px 0' }}>{description}</span>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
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
    if (!ticket || ticket.status === 'COMPLETED' || ticket.status === 'CLOSED') {
      setTimeLeft('Resolved');
      setPercent(100);
      return;
    }

    const updateTimer = () => {
      const slaHours = ticket.assignedDept?.slaHours || 24;
      const createdTime = new Date(ticket.createdAt).getTime();
      const deadline = createdTime + slaHours * 60 * 60 * 1000;
      const totalSlaMs = slaHours * 60 * 60 * 1000;
      const now = Date.now();
      const diff = deadline - now;

      if (diff <= 0) {
        setTimeLeft('🚨 SLA BREACHED');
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

  if (ticket.status === 'COMPLETED' || ticket.status === 'CLOSED') {
    return (
      <Card size="small" style={{ background: 'linear-gradient(135deg, #ecfdf5, #d1fae5)', border: '1px solid #10b981', borderRadius: 12, marginBottom: 20 }}>
        <strong style={{ color: '#065f46' }}>✓ SLA COMPLIANT: resolved in time</strong>
      </Card>
    );
  }

  return (
    <Card size="small" style={{ background: isBreached ? 'linear-gradient(135deg, #fef2f2, #fee2e2)' : 'linear-gradient(135deg, #f0f9ff, #e0f2fe)', border: isBreached ? '1px solid #f87171' : '1px solid #60a5fa', borderRadius: 12, marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13 }}>
        <strong style={{ color: isBreached ? '#b91c1c' : '#1d4ed8' }}>⏳ SLA Countdown Timer</strong>
        <span style={{ fontWeight: 600, color: isBreached ? '#b91c1c' : '#1e3a8a' }}>{timeLeft}</span>
      </div>
      <Progress
        percent={Math.round(percent)}
        status={isBreached ? 'exception' : 'active'}
        strokeColor={isBreached ? '#ef4444' : '#6366f1'}
        showInfo={false}
      />
    </Card>
  );
}

interface AiDiagnostic {
  domain: string;
  summary: string;
  steps: string[];
}

export default function ClientPortal() {
  const { user, logout } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [description, setDescription] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [form] = Form.useForm();
  const queryClient = useQueryClient();

  const [portalTab, setPortalTab] = useState('tickets');
  const [kbSearch, setKbSearch] = useState('');

  const [paletteVisible, setPaletteVisible] = useState(false);
  const [darkMode, setDarkMode] = useState(localStorage.getItem('themeMode') === 'dark');

  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiDiagnosticResult, setAiDiagnosticResult] = useState<AiDiagnostic | null>(null);

  useEffect(() => {
    api.get('/admin/departments').then(r => setDepartments(r.data)).catch(console.error);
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

  const toggleDarkMode = () => {
    const nextMode = !darkMode;
    setDarkMode(nextMode);
    if (nextMode) {
      document.body.classList.add('dark-mode');
      localStorage.setItem('themeMode', 'dark');
    } else {
      document.body.classList.remove('dark-mode');
      localStorage.setItem('themeMode', 'light');
    }
  };

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: async () => (await api.get('/tickets')).data,
    refetchInterval: 30000,
  });

  const stats = {
    total: tickets.length,
    open: tickets.filter((t: Ticket) => t.status === 'OPEN').length,
    inProgress: tickets.filter((t: Ticket) => t.status === 'IN_PROGRESS').length,
    resolved: tickets.filter((t: Ticket) => ['COMPLETED', 'CLOSED'].includes(t.status)).length,
  };

  const createMutation = useMutation({
    mutationFn: async (values: { title: string; department: string; priority?: string; otAssetTag?: string }) => {
      const fd = new FormData();
      fd.append('title', values.title);
      fd.append('description', description);
      fd.append('chosenDeptId', values.department);
      fd.append('priority', values.priority || 'MEDIUM');
      if (values.otAssetTag) fd.append('otAssetTag', values.otAssetTag);
      fileList.forEach(f => {
        if (f.originFileObj) {
          fd.append('files', f.originFileObj);
        }
      });
      return api.post('/tickets', fd);
    },
    onSuccess: () => {
      notification.success({ message: 'Success', description: '✅ Ticket submitted successfully!' });
      setCreateOpen(false);
      form.resetFields();
      setFileList([]);
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: () => notification.error({ message: 'Error', description: 'Failed to create ticket' }),
  });

  const completeMutation = useMutation({
    mutationFn: (id: number) => api.patch(`/tickets/${id}/complete`),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Ticket marked as completed' });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      setSelectedTicket(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/tickets/${id}`),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Ticket deleted successfully' });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      setSelectedTicket(null);
    },
    onError: (err: any) => {
      notification.error({ message: 'Error', description: err.response?.data?.error || 'Failed to delete ticket' });
    }
  });

  const handleDeleteTicket = (id: number) => {
    Modal.confirm({
      title: 'Are you sure you want to delete this ticket?',
      content: 'This action is permanent and will delete the ticket, attachments, and messaging history.',
      okText: 'Yes, Delete',
      okType: 'danger',
      cancelText: 'No',
      onOk: () => {
        deleteMutation.mutate(id);
      }
    });
  };

  const getStepStatus = (ticket: Ticket) => {
    const statusMap: Record<string, number> = { OPEN: 0, IN_PROGRESS: 1, COMPLETED: 2, CLOSED: 2 };
    return statusMap[ticket.status] ?? 0;
  };

  const getSlaStatus = (ticket: Ticket) => {
    if (ticket.status === 'COMPLETED' || ticket.status === 'CLOSED') {
      return { text: 'Resolved', color: 'green' };
    }
    const slaHours = ticket.assignedDept?.slaHours || 24;
    const createdTime = new Date(ticket.createdAt).getTime();
    const deadline = createdTime + slaHours * 60 * 60 * 1000;
    const now = Date.now();
    const timeLeftMs = deadline - now;

    if (timeLeftMs < 0) {
      return { text: '🚨 SLA Breached', color: 'red' };
    } else if (timeLeftMs < 4 * 60 * 60 * 1000) {
      const hoursLeft = Math.max(0, Math.round(timeLeftMs / (60 * 60 * 1000)));
      return { text: `⚠️ Urgent (${hoursLeft}h left)`, color: 'orange' };
    } else {
      const hoursLeft = Math.round(timeLeftMs / (60 * 60 * 1000));
      return { text: `🟢 Active (${hoursLeft}h remaining)`, color: 'blue' };
    }
  };

  const runAiAnalysis = (ticket: Ticket) => {
    setAiAnalyzing(true);
    setAiDiagnosticResult(null);
    setTimeout(() => {
      setAiDiagnosticResult(getAiDiagnostic(ticket));
      setAiAnalyzing(false);
      notification.success({ message: 'Success', description: 'AI Incident Analyzer completed successfully!' });
    }, 1200);
  };

  const filteredKb = kbArticles.filter(art => {
    const q = kbSearch.toLowerCase().trim();
    if (!q) return true;
    return art.title.toLowerCase().includes(q) || art.category.toLowerCase().includes(q);
  });

  const recentUpdates = tickets
    .filter((t: Ticket) => t.status === 'IN_PROGRESS' || t.status === 'COMPLETED')
    .slice(0, 5);

  const renderNotifications = () => (
    <div style={{ width: 280 }}>
      <div style={{ fontWeight: 700, paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
        📢 Recent Activity
      </div>
      <div style={{ maxHeight: 200, overflowY: 'auto', paddingTop: 8 }}>
        {recentUpdates.length > 0 ? (
          recentUpdates.map((t: Ticket) => (
            <div key={t.id} style={{ padding: '8px 0', borderBottom: '1px solid #f8fafc', cursor: 'pointer' }} onClick={() => setSelectedTicket(t)}>
              <span style={{ fontSize: 11, color: '#6366f1', fontFamily: 'monospace', fontWeight: 600 }}>{t.ticketKey}</span>
              <div style={{ fontSize: 12, color: '#475569' }}>
                Your ticket is now <Tag color={t.status === 'COMPLETED' ? 'green' : 'orange'} style={{ fontSize: 10, padding: '0 4px', margin: 0 }}>{t.status}</Tag>
              </div>
            </div>
          ))
        ) : (
          <div style={{ textAlign: 'center', padding: '16px 0', color: '#94a3b8', fontSize: 12 }}>No new activities.</div>
        )}
      </div>
    </div>
  );

  // Modern design styles
  const glassCardStyle = {
    background: darkMode ? 'rgba(30, 41, 59, 0.8)' : 'rgba(255, 255, 255, 0.9)',
    backdropFilter: 'blur(10px)',
    borderRadius: '20px',
    border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgba(255, 255, 255, 0.2)',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.08)',
  };

  return (
    <ConfigProvider
      theme={{
        algorithm: darkMode ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: '#6366f1',
          borderRadius: 12,
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        },
        components: {
          Card: {
            boxShadowTertiary: '0 4px 12px rgba(0, 0, 0, 0.05)',
          },
          Button: {
            borderRadius: 10,
          },
        },
      }}
    >
      <style>{`
        body.dark-mode {
          background-color: #0f172a;
        }
        .modern-ticket-card {
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .modern-ticket-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 12px 24px -8px rgba(0, 0, 0, 0.15);
        }
        .stat-card {
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        .stat-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 12px 24px -8px rgba(0, 0, 0, 0.12);
        }
        .gradient-text {
          background: linear-gradient(135deg, #6366f1, #8b5cf6);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }
      `}</style>

      <div style={{ minHeight: '100vh', background: darkMode ? '#0f172a' : '#f1f5f9' }}>
        {/* Modern Navbar */}
        <nav style={{
          position: 'sticky',
          top: 0,
          zIndex: 100,
          background: darkMode ? 'rgba(15, 23, 42, 0.8)' : 'rgba(255, 255, 255, 0.9)',
          backdropFilter: 'blur(20px)',
          borderBottom: darkMode ? '1px solid rgba(255, 255, 255, 0.05)' : '1px solid rgba(0, 0, 0, 0.05)',
          padding: '12px 32px',
          transition: 'all 0.3s ease',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', maxWidth: 1400, margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 48 }}>
              <div style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12 }} onClick={() => setPortalTab('tickets')}>
                <div style={{
                  width: 40, height: 40, borderRadius: 12,
                  background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 20, fontWeight: 900, color: '#fff',
                  boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)'
                }}>
                  S
                </div>
                <span style={{
                  fontSize: 24,
                  fontWeight: 800,
                  background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  color: 'transparent',
                  letterSpacing: '-0.5px'
                }}>Synaps</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button
                  type={portalTab === 'tickets' ? 'primary' : 'text'}
                  icon={<DashboardOutlined />}
                  onClick={() => setPortalTab('tickets')}
                  style={{
                    borderRadius: 10,
                    fontWeight: 500,
                    ...(portalTab !== 'tickets' && { color: darkMode ? '#94a3b8' : '#64748b' })
                  }}
                >
                  Dashboard
                </Button>
                <Button
                  type={portalTab === 'kb' ? 'primary' : 'text'}
                  icon={<BookOutlined />}
                  onClick={() => setPortalTab('kb')}
                  style={{
                    borderRadius: 10,
                    fontWeight: 500,
                    ...(portalTab !== 'kb' && { color: darkMode ? '#94a3b8' : '#64748b' })
                  }}
                >
                  Knowledge Base
                </Button>
                <Button
                  type={portalTab === 'payments' ? 'primary' : 'text'}
                  icon={<CreditCardOutlined />}
                  onClick={() => setPortalTab('payments')}
                  style={{
                    borderRadius: 10,
                    fontWeight: 500,
                    ...(portalTab !== 'payments' && { color: darkMode ? '#94a3b8' : '#64748b' })
                  }}
                >
                  Payments
                </Button>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <Tooltip title="Command Palette (⌘K)">
                <Button
                  icon={<SearchOutlined />}
                  onClick={() => setPaletteVisible(true)}
                  style={{ borderRadius: 10 }}
                >
                  ⌘K
                </Button>
              </Tooltip>
              <Popover content={renderNotifications()} trigger="click" placement="bottomRight">
                <Badge dot={recentUpdates.length > 0}>
                  <Button shape="circle" icon={<BellOutlined />} type="text" style={{ fontSize: 18 }} />
                </Badge>
              </Popover>
              <Tooltip title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}>
                <Button
                  shape="circle"
                  icon={darkMode ? <BulbOutlined /> : <RocketOutlined />}
                  type="text"
                  onClick={toggleDarkMode}
                  style={{ fontSize: 18 }}
                />
              </Tooltip>
              <Avatar style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }} icon={<UserOutlined />} />
              <span style={{ fontWeight: 500, color: darkMode ? '#e2e8f0' : '#1e293b' }}>
                {user?.fullName || user?.email}
              </span>
              <Button onClick={logout} type="text" icon={<LogoutOutlined />} danger>
                Logout
              </Button>
              <Button
                onClick={() => setCreateOpen(true)}
                type="primary"
                icon={<PlusOutlined />}
                style={{
                  background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                  border: 'none',
                  borderRadius: 10,
                  fontWeight: 600,
                  height: 40,
                  boxShadow: '0 2px 8px rgba(99, 102, 241, 0.3)'
                }}
              >
                New Ticket
              </Button>
            </div>
          </div>
        </nav>

        <div style={{ maxWidth: 1400, margin: '0 auto', padding: '32px 24px' }}>
          {portalTab === 'tickets' ? (
            <>
              {/* Modern Stats Section */}
              <div style={{ marginBottom: 40 }}>
                <Title level={2} style={{ marginBottom: 8, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  Welcome back, <span className="gradient-text">{user?.fullName?.split(' ')[0] || 'User'}</span>
                </Title>
                <Paragraph style={{ color: darkMode ? '#94a3b8' : '#64748b', marginBottom: 24 }}>
                  Track and manage your support requests in real-time.
                </Paragraph>
                <Row gutter={[24, 24]}>
                  {[
                    { label: 'Total Tickets', value: stats.total, icon: <FileTextOutlined />, color: '#6366f1', bg: 'rgba(99, 102, 241, 0.1)' },
                    { label: 'Open', value: stats.open, icon: <ExclamationCircleOutlined />, color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)' },
                    { label: 'In Progress', value: stats.inProgress, icon: <ClockCircleOutlined />, color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.1)' },
                    { label: 'Resolved', value: stats.resolved, icon: <CheckCircleOutlined />, color: '#10b981', bg: 'rgba(16, 185, 129, 0.1)' },
                  ].map(s => (
                    <Col xs={24} sm={12} md={6} key={s.label}>
                      <Card
                        className="stat-card"
                        bordered={false}
                        style={{
                          ...glassCardStyle,
                          background: darkMode ? 'rgba(30, 41, 59, 0.6)' : '#ffffff',
                          padding: '8px 0',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '8px 16px' }}>
                          <div style={{
                            width: 56, height: 56, borderRadius: 16,
                            background: s.bg,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 28, color: s.color
                          }}>
                            {s.icon}
                          </div>
                          <div>
                            <div style={{ fontSize: 32, fontWeight: 800, color: s.color, lineHeight: 1.2 }}>{s.value}</div>
                            <div style={{ fontSize: 14, color: darkMode ? '#94a3b8' : '#64748b', fontWeight: 500 }}>{s.label}</div>
                          </div>
                        </div>
                      </Card>
                    </Col>
                  ))}
                </Row>
              </div>

              {/* Tickets Section */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                  <Title level={3} style={{ margin: 0, fontWeight: 600 }}>My Support Tickets</Title>
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setCreateOpen(true)}
                    style={{ borderRadius: 10, background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', border: 'none' }}
                  >
                    Create Ticket
                  </Button>
                </div>

                {isLoading && (
                  <div style={{ textAlign: 'center', padding: 60 }}>
                    <Spin size="large" />
                  </div>
                )}

                {tickets.length === 0 && !isLoading && (
                  <Card bordered={false} style={{ borderRadius: 20, textAlign: 'center', padding: 48, ...glassCardStyle }}>
                    <div style={{ fontSize: 64, marginBottom: 16 }}>🎫</div>
                    <Title level={4} style={{ color: darkMode ? '#e2e8f0' : '#475569' }}>No tickets yet</Title>
                    <Paragraph style={{ color: darkMode ? '#94a3b8' : '#64748b', marginBottom: 24 }}>
                      Submit your first support request and our team will respond quickly.
                    </Paragraph>
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => setCreateOpen(true)}
                      style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', border: 'none', borderRadius: 10 }}
                    >
                      Create First Ticket
                    </Button>
                  </Card>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {tickets.map((t: Ticket) => {
                    const sla = getSlaStatus(t);
                    return (
                      <Card
                        key={t.id}
                        className="modern-ticket-card"
                        bordered={false}
                        style={{
                          borderRadius: 16,
                          cursor: 'pointer',
                          background: darkMode ? 'rgba(30, 41, 59, 0.6)' : '#ffffff',
                          border: darkMode ? '1px solid rgba(255, 255, 255, 0.05)' : '1px solid #f0f2f5',
                          transition: 'all 0.3s ease'
                        }}
                        onClick={() => {
                          setSelectedTicket(t);
                          setAiDiagnosticResult(null);
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                              <span style={{
                                fontFamily: 'monospace',
                                fontSize: 12,
                                color: '#6366f1',
                                fontWeight: 600,
                                background: darkMode ? 'rgba(99, 102, 241, 0.1)' : '#eef2ff',
                                padding: '2px 8px',
                                borderRadius: 6
                              }}>
                                {t.ticketKey}
                              </span>
                              <Badge status={statusConfig[t.status]?.color} text={statusConfig[t.status]?.label} />
                              <Tag color={priorityConfig[t.priority]?.color} style={{ borderRadius: 6, fontWeight: 500 }}>
                                {t.priority}
                              </Tag>
                              <Tag color={sla.color} style={{ borderRadius: 6 }}>{sla.text}</Tag>
                            </div>
                            <div style={{ fontWeight: 600, fontSize: 16, color: darkMode ? '#f1f5f9' : '#1e293b', marginBottom: 8 }}>
                              {t.title}
                            </div>
                            <div style={{ fontSize: 13, color: darkMode ? '#94a3b8' : '#64748b', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                              <span><CustomerServiceOutlined style={{ marginRight: 4 }} /> {t.assignedDept?.name || 'Unassigned'}</span>
                              <span><ClockCircleOutlined style={{ marginRight: 4 }} /> {new Date(t.createdAt).toLocaleDateString()}</span>
                              {t.attachments?.length > 0 && <span><FileTextOutlined style={{ marginRight: 4 }} /> {t.attachments?.length} file(s)</span>}
                            </div>
                          </div>
                          <Button
                            type="primary"
                            ghost
                            icon={<MessageOutlined />}
                            style={{ borderRadius: 10 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTicket(t);
                              setAiDiagnosticResult(null);
                            }}
                          >
                            View Details
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            </>
          ) : portalTab === 'kb' ? (
            <Card bordered={false} style={{ borderRadius: 20, ...glassCardStyle, padding: '0 0 24px 0' }}>
              <div style={{ padding: '24px 24px 0 24px', marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
                <div>
                  <Title level={2} style={{ fontWeight: 700, margin: 0 }}><BookOutlined style={{ color: '#6366f1', marginRight: 8 }} /> Technical Knowledge Base</Title>
                  <Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>
                    Access critical industrial guides and emergency recovery protocols.
                  </Paragraph>
                </div>
                <Input
                  placeholder="Search documentation..."
                  prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                  allowClear
                  value={kbSearch}
                  onChange={e => setKbSearch(e.target.value)}
                  style={{ width: 320, borderRadius: 12 }}
                  size="large"
                />
              </div>

              <Collapse accordion defaultActiveKey={['1']} style={{ background: 'transparent', border: 'none' }}>
                {filteredKb.map(art => (
                  <Panel
                    header={
                      <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', paddingRight: 16, alignItems: 'center' }}>
                        <strong style={{ fontSize: 15, color: darkMode ? '#f1f5f9' : '#1e293b' }}>{art.title}</strong>
                        <Tag color="blue" style={{ borderRadius: 6 }}>{art.category}</Tag>
                      </div>
                    }
                    key={art.key}
                    style={{
                      background: darkMode ? 'rgba(30, 41, 59, 0.4)' : '#f8fafc',
                      borderRadius: 12,
                      marginBottom: 12,
                      border: darkMode ? '1px solid rgba(255, 255, 255, 0.05)' : '1px solid #e2e8f0',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{ lineHeight: 1.7, color: darkMode ? '#cbd5e1' : '#334155', padding: '8px 0' }}
                      dangerouslySetInnerHTML={{ __html: art.content }}
                    />
                  </Panel>
                ))}
              </Collapse>
            </Card>
          ) : (
            <ClientPayments darkMode={darkMode} />
          )}
        </div>

        {/* Create Ticket Modal - Modernized */}
        <Modal
          title={<div style={{ fontWeight: 700, fontSize: 20 }}>📝 Submit a Support Ticket</div>}
          open={createOpen}
          onCancel={() => { setCreateOpen(false); form.resetFields(); setFileList([]); setDescription(''); }}
          footer={null}
          width={720}
          style={{ top: 40, borderRadius: 20 }}
          bodyStyle={{ padding: '24px' }}
        >
          <Form form={form} layout="vertical" onFinish={createMutation.mutate} style={{ marginTop: 8 }}>
            <Form.Item name="title" label="Title" rules={[{ required: true, message: 'Please enter a title' }]}>
              <Input placeholder="Brief summary of the issue" size="large" style={{ borderRadius: 10 }} />
            </Form.Item>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="department" label="Department" rules={[{ required: true }]}>
                  <Select size="large" placeholder="Select department" style={{ borderRadius: 10 }}>
                    {departments.map(d => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="priority" label="Priority" initialValue="MEDIUM">
                  <Select size="large" style={{ borderRadius: 10 }}>
                    <Select.Option value="LOW">🟢 Low</Select.Option>
                    <Select.Option value="MEDIUM">🟡 Medium</Select.Option>
                    <Select.Option value="HIGH">🟠 High</Select.Option>
                    <Select.Option value="CRITICAL">🔴 Critical</Select.Option>
                  </Select>
                </Form.Item>
              </Col>
            </Row>
            <Form.Item name="otAssetTag" label="OT Asset Tag (optional)">
              <Input placeholder="e.g. PLC-001" style={{ borderRadius: 10 }} />
            </Form.Item>
            <Form.Item label="Description" required>
              <RichTextEditor value={description} onChange={setDescription} />
            </Form.Item>
            <Form.Item label="Attachments">
              <Upload beforeUpload={() => false} fileList={fileList} onChange={({ fileList }) => setFileList(fileList)} multiple>
                <Button icon={<UploadOutlined />} style={{ borderRadius: 10 }}>Attach Files</Button>
              </Upload>
            </Form.Item>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 16 }}>
              <Button onClick={() => { setCreateOpen(false); form.resetFields(); }} style={{ borderRadius: 10 }}>Cancel</Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={createMutation.isPending}
                style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', border: 'none', borderRadius: 10, minWidth: 140 }}
              >
                Submit Ticket
              </Button>
            </div>
          </Form>
        </Modal>

        {/* Ticket Detail Drawer - Modernized */}
        <Drawer
          open={!!selectedTicket}
          onClose={() => setSelectedTicket(null)}
          width={720}
          title={
            <div>
              <div style={{ fontFamily: 'monospace', fontSize: 12, color: '#6366f1', marginBottom: 2 }}>
                {selectedTicket?.ticketKey}
              </div>
              <div style={{ fontWeight: 700, fontSize: 18, color: darkMode ? '#f1f5f9' : '#1e293b' }}>{selectedTicket?.title}</div>
            </div>
          }
          extra={
            <Space>
              {selectedTicket && (
                <Button
                  danger
                  onClick={() => handleDeleteTicket(selectedTicket.id)}
                  style={{ borderRadius: 10 }}
                >
                  Delete Ticket
                </Button>
              )}
              {selectedTicket?.status !== 'COMPLETED' && selectedTicket?.status !== 'CLOSED' && (
                <Button
                  type="primary"
                  onClick={() => selectedTicket && completeMutation.mutate(selectedTicket.id)}
                  style={{ background: '#10b981', border: 'none', borderRadius: 10 }}
                >
                  ✓ Mark Resolved
                </Button>
              )}
            </Space>
          }
          styles={{ body: { padding: '20px 24px', background: darkMode ? '#0f172a' : '#f8fafc' } }}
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
                        style={{ marginBottom: 24 }}
                        items={[
                          { title: 'Open' },
                          { title: 'In Progress' },
                          { title: 'Resolved' },
                        ]}
                      />
                      <SlaCountdown ticket={selectedTicket} />
                      <div style={{
                        display: 'flex',
                        gap: 12,
                        marginBottom: 20,
                        marginTop: 8,
                        flexWrap: 'wrap',
                        background: darkMode ? 'rgba(30, 41, 59, 0.6)' : 'rgba(255, 255, 255, 0.8)',
                        padding: '12px 16px',
                        borderRadius: 12,
                        border: darkMode ? '1px solid rgba(255, 255, 255, 0.05)' : '1px solid #e2e8f0'
                      }}>
                        <div style={{ flex: 1 }}>
                          <span style={{ fontSize: 10, color: '#94a3b8', display: 'block', textTransform: 'uppercase', letterSpacing: 0.5 }}>🚨 Live Sentiment</span>
                          <Tag color={
                            (() => {
                              const desc = ((selectedTicket.title || '') + ' ' + (selectedTicket.description || '')).toLowerCase();
                              if (desc.includes('stop') || desc.includes('down') || desc.includes('urgent') || desc.includes('critical') || desc.includes('broken')) {
                                return 'red';
                              } else if (desc.includes('thanks') || desc.includes('good') || desc.includes('perfect')) {
                                return 'green';
                              }
                              return 'orange';
                            })()
                          } style={{ fontWeight: 600, marginTop: 4, borderRadius: 6 }}>
                            {(() => {
                              const desc = ((selectedTicket.title || '') + ' ' + (selectedTicket.description || '')).toLowerCase();
                              if (desc.includes('stop') || desc.includes('down') || desc.includes('urgent') || desc.includes('critical') || desc.includes('broken')) {
                                return '🔴 Urgent / Frustrated';
                              } else if (desc.includes('thanks') || desc.includes('good') || desc.includes('perfect')) {
                                return '🟢 Content / Positive';
                              }
                              return '🟡 Professional / Neutral';
                            })()}
                          </Tag>
                        </div>
                        <div style={{ flex: 1 }}>
                          <span style={{ fontSize: 10, color: '#94a3b8', display: 'block', textTransform: 'uppercase', letterSpacing: 0.5 }}>🤖 AI Category</span>
                          <Tag color="purple" style={{ fontWeight: 600, marginTop: 4, borderRadius: 6 }}>
                            {(() => {
                              const desc = ((selectedTicket.title || '') + ' ' + (selectedTicket.description || '')).toLowerCase();
                              if (desc.includes('plc') || desc.includes('scada') || desc.includes('siemens') || desc.includes('allen')) {
                                return '🏭 Layer 1/2 (OT)';
                              }
                              return '💻 Layer 4/5 (IT)';
                            })()}
                          </Tag>
                        </div>
                      </div>
                      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
                        <Col span={8}>
                          <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 4 }}>STATUS</div>
                          <Badge status={statusConfig[selectedTicket.status]?.color} text={<b>{statusConfig[selectedTicket.status]?.label}</b>} />
                        </Col>
                        <Col span={8}>
                          <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 4 }}>PRIORITY</div>
                          <Tag color={priorityConfig[selectedTicket.priority]?.color}>{selectedTicket.priority}</Tag>
                        </Col>
                        <Col span={8}>
                          <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 4 }}>DEPARTMENT</div>
                          <b>{selectedTicket.assignedDept?.name || 'Unassigned'}</b>
                        </Col>
                        <Col span={12}>
                          <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 4 }}>SUBMITTED</div>
                          <span>{new Date(selectedTicket.createdAt).toLocaleString()}</span>
                        </Col>
                        {selectedTicket.otAssetTag && (
                          <Col span={12}>
                            <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 4 }}>OT ASSET</div>
                            <code style={{ background: darkMode ? '#1e293b' : '#f1f5f9', padding: '4px 8px', borderRadius: 6 }}>{selectedTicket.otAssetTag}</code>
                          </Col>
                        )}
                      </Row>
                      <div style={{ marginBottom: 24 }}>
                        <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 8 }}>DESCRIPTION</div>
                        <div
                          style={{ background: darkMode ? '#1e293b' : '#f8fafc', padding: 16, borderRadius: 12, border: darkMode ? '1px solid rgba(255, 255, 255, 0.05)' : '1px solid #e2e8f0', lineHeight: 1.7 }}
                          dangerouslySetInnerHTML={{ __html: selectedTicket.description }}
                        />
                      </div>
                      {selectedTicket.attachments && selectedTicket.attachments.length > 0 && (
                        <div>
                          <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 8 }}>ATTACHMENTS</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {selectedTicket.attachments.map((att) => (
                              <a
                                key={att.id}
                                href={`http://localhost:5000/uploads/${att.s3Path}`}
                                target="_blank"
                                rel="noreferrer"
                                style={{
                                  display: 'flex', alignItems: 'center', gap: 8,
                                  padding: '8px 12px', background: darkMode ? '#1e293b' : '#f1f5f9', borderRadius: 8,
                                  color: '#6366f1', fontWeight: 500, textDecoration: 'none', fontSize: 13,
                                }}
                              >
                                📎 {att.fileName}
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  key: '2',
                  label: <span><MessageOutlined /> Live Chat</span>,
                  children: <TicketChat ticketId={selectedTicket.id} />,
                },
                {
                  key: '3',
                  label: <span><HistoryOutlined /> Audit Trail</span>,
                  children: <TicketTimeline auditLogs={selectedTicket.auditLogs} />,
                },
                {
                  key: '4',
                  label: <span><ThunderboltOutlined style={{ color: '#f59e0b' }} /> AI Co-Pilot</span>,
                  children: (
                    <div style={{ padding: 8 }}>
                      <Card style={{ background: darkMode ? 'linear-gradient(135deg, #451a03, #422006)' : 'linear-gradient(135deg, #fffbeb, #fef3c7)', border: '1px solid #fcd34d', borderRadius: 16, marginBottom: 20 }}>
                        <Space>
                          <ThunderboltOutlined style={{ fontSize: 28, color: '#d97706' }} />
                          <div>
                            <strong style={{ display: 'block', color: '#92400e', fontSize: 16 }}>AI Incident Co-Pilot</strong>
                            <span style={{ fontSize: 13, color: '#b45309' }}>Advanced diagnostic analysis for rapid incident response.</span>
                          </div>
                        </Space>
                      </Card>

                      {!aiDiagnosticResult && !aiAnalyzing && (
                        <div style={{ textAlign: 'center', padding: '32px 0' }}>
                          <Button type="primary" icon={<ThunderboltOutlined />} onClick={() => runAiAnalysis(selectedTicket)} style={{ background: '#d97706', border: 'none', height: 44, borderRadius: 12 }}>
                            Run AI Diagnostic
                          </Button>
                        </div>
                      )}

                      {aiAnalyzing && (
                        <div style={{ textAlign: 'center', padding: '48px 0' }}>
                          <Spin indicator={<ThunderboltOutlined style={{ fontSize: 48, color: '#d97706' }} spin />} />
                          <div style={{ marginTop: 16, color: '#92400e', fontWeight: 600 }}>Analyzing Incident Context Data...</div>
                        </div>
                      )}

                      {aiDiagnosticResult && (
                        <div>
                          <div style={{ marginBottom: 16 }}>
                            <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>CLASSIFIED DOMAIN</Text>
                            <Tag color="purple" style={{ fontSize: 13, padding: '4px 12px', marginTop: 6, borderRadius: 8 }}>{aiDiagnosticResult.domain}</Tag>
                          </div>

                          <Divider style={{ margin: '16px 0' }} />

                          <div style={{ marginBottom: 16 }}>
                            <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>PROBABLE ROOT CAUSE</Text>
                            <Text strong style={{ fontSize: 15, display: 'block', marginTop: 6, color: '#1e293b' }}>{aiDiagnosticResult.summary}</Text>
                          </div>

                          <Divider style={{ margin: '16px 0' }} />

                          <div>
                            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 10 }}>EMERGENCY ACTION STEPS</Text>
                            <ul style={{ paddingLeft: 20, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {aiDiagnosticResult.steps.map((step: string, idx: number) => (
                                <li key={idx} style={{ fontSize: 13, color: '#475569' }}>{step}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                }
              ]}
            />
          )}
        </Drawer>

        <CommandPalette
          visible={paletteVisible}
          onClose={() => setPaletteVisible(false)}
          tickets={tickets}
          onSelectTicket={(t) => setSelectedTicket(t)}
          onNavigate={(key) => {
            if (key === 'analytics') {
              setPortalTab('kb');
            } else {
              setPortalTab('tickets');
            }
          }}
          onOpenCreate={() => setCreateOpen(true)}
        />
      </div>
    </ConfigProvider>
  );
}