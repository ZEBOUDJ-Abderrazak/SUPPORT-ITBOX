import { useState, useMemo } from 'react';
import {
  Row,
  Col,
  Card,
  Tag,
  Button,
  Select,
  Input,
  Spin,
  Progress,
  Avatar,
  Segmented,
} from 'antd';
import {
  SearchOutlined,
  ExclamationCircleOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  UserOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  PlusOutlined,
  ThunderboltOutlined,
  ReloadOutlined,
  FireOutlined,
  FilterOutlined,
  SafetyCertificateOutlined,
  AuditOutlined,
  CheckCircleFilled,
  WarningFilled,
  CloseCircleFilled,
} from '@ant-design/icons';
import { Star, Timer, ArrowUpRight, Minus } from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { useQuery } from '@tanstack/react-query';
import api from '../services/api';
import {
  DashboardAnalytics,
  Ticket,
  TicketFilterPreset,
  SLA_HOURS_BY_PRIORITY,
  isTicketResolvedStatus,
} from '../types';
import { TicketPriorityBadge } from './ui/TicketPriorityBadge';
import { EmptyState } from './ui/EmptyState';
import { ErrorState } from './ui/ErrorState';

export interface EnterpriseDashboardProps {
  darkMode?: boolean;
  onFilterSelect?: (filterKey: string, filterValue: string) => void;
  onDrillDown?: (preset: TicketFilterPreset) => void;
  onOpenCreateTicket?: () => void;
  onSelectTicket?: (ticket: Ticket) => void;
  selectedDept?: string;
  onDeptChange?: (deptId: string) => void;
  selectedGroup?: string;
  onGroupChange?: (groupId: string) => void;
  selectedTimeRange?: string;
  onTimeRangeChange?: (timeRange: string) => void;
  selectedTenant?: string;
  onNavigateToTickets?: (filter?: string) => void;
}

export default function EnterpriseDashboard({
  darkMode = false,
  onFilterSelect,
  onDrillDown,
  onOpenCreateTicket,
  onSelectTicket,
  selectedDept = '',
  onDeptChange,
  selectedGroup = '',
  onGroupChange,
  selectedTimeRange = '7d',
  onTimeRangeChange,
  selectedTenant = '',
  onNavigateToTickets,
}: EnterpriseDashboardProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const {
    data: analytics,
    isLoading: analyticsLoading,
    isError: analyticsError,
    refetch: refetchAnalytics,
  } = useQuery<DashboardAnalytics>({
    queryKey: ['dashboard-analytics', selectedDept, selectedGroup, selectedTimeRange, selectedTenant],
    queryFn: async () => {
      const res = await api.get('/analytics/dashboard', {
        params: {
          departmentId: selectedDept || undefined,
          supportGroupId: selectedGroup || undefined,
          timeRange: selectedTimeRange,
          organizationId: selectedTenant || undefined,
        },
      });
      return res.data;
    },
    refetchInterval: 30000,
  });

  const {
    data: liveTickets = [],
    isLoading: ticketsLoading,
  } = useQuery<Ticket[]>({
    queryKey: ['live-tickets', selectedDept, selectedGroup, selectedTenant],
    queryFn: async () => {
      const res = await api.get('/tickets', {
        params: {
          departmentId: selectedDept || undefined,
          supportGroupId: selectedGroup || undefined,
          organizationId: selectedTenant || undefined,
        },
      });
      return res.data;
    },
    refetchInterval: 15000,
  });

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

  const { data: deptHealthList = [], isLoading: deptHealthLoading } = useQuery<any[]>({
    queryKey: ['departments-health'],
    queryFn: async () => (await api.get('/analytics/departments-health')).data,
    refetchInterval: 15000,
  });

  const [auditStreamTab, setAuditStreamTab] = useState<'audit' | 'incidents'>('audit');
  const [auditCategory, setAuditCategory] = useState<string>('ALL');
  const [auditStatus, setAuditStatus] = useState<string>('ALL');
  const { data: globalAuditLogs = [], isLoading: auditLoading } = useQuery<any[]>({
    queryKey: ['global-audit', auditCategory, auditStatus],
    queryFn: async () => {
      const res = await api.get('/admin/global-audit', {
        params: { category: auditCategory, status: auditStatus, limit: 15 },
      });
      return res.data;
    },
    refetchInterval: 15000,
  });

  const cardBg = darkMode ? '#0f172a' : '#ffffff';
  const cardBorder = darkMode ? '1px solid #1e293b' : '1px solid #e2e8f0';
  const rowBg = darkMode ? '#1e293b' : '#f8fafc';
  const textPrimary = darkMode ? '#f8fafc' : '#0f172a';
  const textMuted = darkMode ? '#94a3b8' : '#64748b';

  const triggerDrillDown = (preset: TicketFilterPreset, fallbackKey?: string, fallbackVal?: string) => {
    if (onDrillDown) {
      onDrillDown(preset);
    } else if (fallbackKey && fallbackVal && onFilterSelect) {
      onFilterSelect(fallbackKey, fallbackVal);
    } else if (onNavigateToTickets) {
      onNavigateToTickets(fallbackVal || 'ALL');
    }
  };

  const kpiItems = useMemo(() => {
    if (!analytics?.kpis) return [];
    const k = analytics.kpis;
    return [
      { key: 'openTickets', metric: k.openTickets, icon: <ClockCircleOutlined style={{ color: '#2563eb' }} />, preset: { status: 'OPEN' } },
      { key: 'criticalOpen', metric: k.criticalOpen, icon: <FireOutlined style={{ color: '#dc2626' }} />, preset: { priority: 'CRITICAL' } },
      { key: 'slaComplianceRate', metric: k.slaComplianceRate, icon: <ThunderboltOutlined style={{ color: '#059669' }} />, preset: undefined },
      { key: 'slaBreached', metric: k.slaBreached, icon: <ExclamationCircleOutlined style={{ color: '#d97706' }} />, preset: { slaStatus: 'BREACHED' } },
      { key: 'unassignedTickets', metric: k.unassignedTickets, icon: <UserOutlined style={{ color: '#0284c7' }} />, preset: { unassignedOnly: true } },
      { key: 'resolvedToday', metric: k.resolvedToday, icon: <CheckCircleOutlined style={{ color: '#059669' }} />, preset: { status: 'RESOLVED' } },
      { key: 'avgFirstResponseTime', metric: k.avgFirstResponseTime, icon: <ClockCircleOutlined style={{ color: '#2563eb' }} />, preset: undefined },
      { key: 'avgResolutionTime', metric: k.avgResolutionTime, icon: <ClockCircleOutlined style={{ color: '#475569' }} />, preset: undefined },
      { key: 'createdToday', metric: k.createdToday, icon: <PlusOutlined style={{ color: '#2563eb' }} />, preset: { status: 'ALL' } },
      { key: 'waitingCustomer', metric: k.waitingCustomer, icon: <UserOutlined style={{ color: '#d97706' }} />, preset: { status: 'PENDING_CUSTOMER' } },
      { key: 'activeAgents', metric: k.activeAgents, icon: <UserOutlined style={{ color: '#059669' }} />, preset: undefined },
      { key: 'overdueTickets', metric: k.overdueTickets, icon: <ExclamationCircleOutlined style={{ color: '#dc2626' }} />, preset: { slaStatus: 'BREACHED' } },
    ];
  }, [analytics]);

  const filteredLiveTickets = useMemo(() => {
    let list = liveTickets;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(
        t =>
          (t.ticketKey && t.ticketKey.toLowerCase().includes(q)) ||
          (t.title && t.title.toLowerCase().includes(q)) ||
          (t.requesterName && t.requesterName.toLowerCase().includes(q))
      );
    }
    return list.slice(0, 8);
  }, [liveTickets, searchTerm]);

  const highOpenCount = useMemo(
    () => liveTickets.filter(t => t.priority === 'HIGH' && !isTicketResolvedStatus(t.status)).length,
    [liveTickets]
  );
  const mediumOpenCount = useMemo(
    () => liveTickets.filter(t => t.priority === 'MEDIUM' && !isTicketResolvedStatus(t.status)).length,
    [liveTickets]
  );
  const lowOpenCount = useMemo(
    () => liveTickets.filter(t => t.priority === 'LOW' && !isTicketResolvedStatus(t.status)).length,
    [liveTickets]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Unified Operational Filter Bar */}
      <Card
        variant="borderless"
        style={{
          background: cardBg,
          border: cardBorder,
          borderRadius: 12,
          padding: '12px 16px',
        }}
        styles={{ body: { padding: 0 } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: textPrimary, display: 'flex', alignItems: 'center', gap: 6 }}>
              <FilterOutlined style={{ color: '#2563eb' }} /> Scope Filters
            </span>

            <Select
              value={selectedDept || 'ALL'}
              onChange={(v) => onDeptChange?.(v === 'ALL' ? '' : v)}
              style={{ width: 210 }}
              placeholder="Department"
            >
              <Select.Option value="ALL">All Departments</Select.Option>
              {(Array.isArray(departments) ? departments : []).map((d: any) => (
                <Select.Option key={d.id} value={d.id}>
                  {d.name}
                </Select.Option>
              ))}
            </Select>

            <Select
              value={selectedGroup || 'ALL'}
              onChange={(v) => onGroupChange?.(v === 'ALL' ? '' : v)}
              style={{ width: 200 }}
              placeholder="Support Group"
            >
              <Select.Option value="ALL">All Support Groups</Select.Option>
              {(Array.isArray(supportGroups) ? supportGroups : []).map((g: any) => (
                <Select.Option key={g.id} value={g.id}>
                  {g.name}
                </Select.Option>
              ))}
            </Select>

            <Select
              value={selectedTimeRange}
              onChange={onTimeRangeChange}
              style={{ width: 148 }}
            >
              <Select.Option value="today">Today</Select.Option>
              <Select.Option value="24h">Last 24 Hours</Select.Option>
              <Select.Option value="7d">Last 7 Days</Select.Option>
              <Select.Option value="30d">Last 30 Days</Select.Option>
              <Select.Option value="all">Quarterly (90d)</Select.Option>
            </Select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => refetchAnalytics()}
              loading={analyticsLoading}
              style={{ borderRadius: 8 }}
            >
              Refresh
            </Button>
            {onOpenCreateTicket && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={onOpenCreateTicket}
                style={{
                  background: '#2563eb',
                  borderColor: '#2563eb',
                  borderRadius: 8,
                  fontWeight: 600,
                }}
              >
                New Ticket
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* 12 Interactive KPI Cards */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Operational Performance Indicators
          </span>
          <span style={{ fontSize: 12, color: textMuted }}>
            Click any actionable metric to inspect matching queue records
          </span>
        </div>

        {analyticsError ? (
          <ErrorState title="Dashboard Analytics Unavailable" onRetry={refetchAnalytics} />
        ) : analyticsLoading && !analytics ? (
          <div style={{ textAlign: 'center', padding: 40 }}><Spin size="large" /></div>
        ) : (
          <Row gutter={[14, 14]}>
            {kpiItems.map(({ key, metric, icon, preset }) => (
              <Col xs={12} sm={8} md={6} lg={4} key={key}>
                <Card
                  hoverable={Boolean(preset)}
                  variant="borderless"
                  onClick={() => {
                    if (preset) {
                      triggerDrillDown(preset, metric.filterKey, metric.filterValue);
                    }
                  }}
                  style={{
                    background: cardBg,
                    border: cardBorder,
                    borderRadius: 12,
                    cursor: preset ? 'pointer' : 'default',
                    height: '100%',
                  }}
                  styles={{ body: { padding: '16px 14px' } }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                    <span style={{ fontSize: 12, color: textMuted, fontWeight: 600, lineHeight: 1.3 }}>
                      {metric.title}
                    </span>
                    <div
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: rowBg,
                        border: cardBorder,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 14,
                      }}
                    >
                      {icon}
                    </div>
                  </div>

                  <div
                    className="tabular-nums"
                    style={{
                      fontSize: 26,
                      fontWeight: 700,
                      color: textPrimary,
                      fontFamily: 'var(--font-mono)',
                      letterSpacing: '-0.02em',
                      marginBottom: 6,
                    }}
                  >
                    {metric.current}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                    <span
                      className="tabular-nums"
                      style={{
                        color: metric.isGoodTrend ? '#059669' : '#dc2626',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2,
                      }}
                    >
                      {metric.trend === 'up' ? <ArrowUpOutlined /> : metric.trend === 'down' ? <ArrowDownOutlined /> : <Minus size={11} />}
                      {metric.percentChange}%
                    </span>
                    <span className="tabular-nums" style={{ color: textMuted }}>vs prev ({metric.previous})</span>
                  </div>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </div>

      {/* Department Operational Health Scoreboard */}
      <Card
        variant="borderless"
        style={{ background: cardBg, border: cardBorder, borderRadius: 12 }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <SafetyCertificateOutlined style={{ color: '#2563eb', fontSize: 18 }} />
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: textPrimary }}>
                Department Operational Health Scoreboard
              </h3>
            </div>
            <span style={{ fontSize: 12, color: textMuted }}>
              Real-time SLA compliance, backlog queue depth, and active engineer staffing by unit
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {selectedDept && (
              <Button
                size="small"
                onClick={() => onDeptChange?.('')}
                style={{ borderRadius: 6, fontSize: 12 }}
              >
                Reset Department Filter
              </Button>
            )}
            <Tag color="blue" style={{ borderRadius: 6, fontWeight: 600 }}>
              {deptHealthList.length} Active Department{deptHealthList.length === 1 ? '' : 's'}
            </Tag>
          </div>
        </div>

        {deptHealthLoading ? (
          <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div>
        ) : (
          <Row gutter={[16, 16]}>
            {deptHealthList.map((dept: any) => {
              const isSelected = selectedDept === dept.departmentId;
              const isCrit = dept.healthStatus === 'CRITICAL';
              const isWarn = dept.healthStatus === 'WARNING';

              const borderStyle = isSelected
                ? '1.5px solid #2563eb'
                : isCrit
                ? '1px solid #fca5a5'
                : isWarn
                ? '1px solid #fcd34d'
                : cardBorder;

              const bgStyle = isSelected
                ? (darkMode ? 'rgba(37, 99, 235, 0.12)' : '#eff6ff')
                : rowBg;

              return (
                <Col xs={24} sm={12} lg={deptHealthList.length <= 4 ? 6 : 8} key={dept.departmentId}>
                  <div
                    style={{
                      background: bgStyle,
                      border: borderStyle,
                      borderRadius: 10,
                      padding: '14px 16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: textPrimary }}>
                          {dept.departmentName}
                        </div>
                        <span className="tabular-nums" style={{ fontSize: 11, color: textMuted }}>
                          {dept.type} Division • {dept.slaHours}h Target
                        </span>
                      </div>
                      <div>
                        {isCrit ? (
                          <Tag color="error" icon={<CloseCircleFilled />} style={{ fontWeight: 600, borderRadius: 6, margin: 0 }}>
                            CRITICAL
                          </Tag>
                        ) : isWarn ? (
                          <Tag color="warning" icon={<WarningFilled />} style={{ fontWeight: 600, borderRadius: 6, margin: 0 }}>
                            WARNING
                          </Tag>
                        ) : (
                          <Tag color="success" icon={<CheckCircleFilled />} style={{ fontWeight: 600, borderRadius: 6, margin: 0 }}>
                            HEALTHY
                          </Tag>
                        )}
                      </div>
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                        <span style={{ color: textMuted }}>SLA Compliance</span>
                        <strong
                          className="tabular-nums"
                          style={{
                            color: dept.slaComplianceRate >= 95 ? '#059669' : dept.slaComplianceRate >= 85 ? '#d97706' : '#dc2626',
                          }}
                        >
                          {dept.slaComplianceRate}%
                        </strong>
                      </div>
                      <Progress
                        percent={dept.slaComplianceRate}
                        size="small"
                        showInfo={false}
                        strokeColor={
                          dept.slaComplianceRate >= 95 ? '#059669' : dept.slaComplianceRate >= 85 ? '#d97706' : '#dc2626'
                        }
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                      <div style={{ background: cardBg, padding: '6px 8px', borderRadius: 6, border: cardBorder }}>
                        <div style={{ fontSize: 10, color: textMuted }}>Open Tickets</div>
                        <div className="tabular-nums" style={{ fontWeight: 700, color: textPrimary, fontSize: 14 }}>
                          {dept.openTickets}
                        </div>
                      </div>

                      <div
                        style={{
                          background: dept.unassignedTickets > 0 ? (darkMode ? 'rgba(220, 38, 38, 0.14)' : '#fef2f2') : cardBg,
                          padding: '6px 8px',
                          borderRadius: 6,
                          border: dept.unassignedTickets > 0 ? '1px solid #fca5a5' : cardBorder,
                        }}
                      >
                        <div style={{ fontSize: 10, color: dept.unassignedTickets > 0 ? '#dc2626' : textMuted }}>
                          Unassigned Queue
                        </div>
                        <div className="tabular-nums" style={{ fontWeight: 700, color: dept.unassignedTickets > 0 ? '#dc2626' : textPrimary, fontSize: 14 }}>
                          {dept.unassignedTickets} open
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
                      <span className="tabular-nums" style={{ fontSize: 11, color: textMuted }}>
                        {dept.activeAgentsCount} active engineer{dept.activeAgentsCount !== 1 ? 's' : ''}
                      </span>
                      <Button
                        size="small"
                        type={isSelected ? 'primary' : 'default'}
                        onClick={() => onDeptChange?.(isSelected ? '' : dept.departmentId)}
                        style={{ fontSize: 11, borderRadius: 6 }}
                      >
                        {isSelected ? 'Selected' : 'Filter Queue'}
                      </Button>
                    </div>
                  </div>
                </Col>
              );
            })}
          </Row>
        )}
      </Card>

      {/* Main Visualizations Row: Trends & Distribution */}
      <Row gutter={[18, 18]}>
        <Col xs={24} lg={15}>
          <Card
            variant="borderless"
            style={{ background: cardBg, border: cardBorder, borderRadius: 12, height: '100%' }}
            styles={{ body: { padding: '20px 24px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: textPrimary }}>
                  Ticket Inflow vs Resolution Trends
                </h3>
                <span style={{ fontSize: 12, color: textMuted }}>
                  Time-series telemetry across selected organizational scope
                </span>
              </div>
              <Tag color="blue" style={{ borderRadius: 6, fontFamily: 'var(--font-mono)' }}>
                Window: {selectedTimeRange.toUpperCase()}
              </Tag>
            </div>

            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics?.volumeOverTime || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#1e293b' : '#f1f5f9'} />
                  <XAxis dataKey="period" stroke={textMuted} fontSize={11} tickLine={false} />
                  <YAxis stroke={textMuted} fontSize={11} tickLine={false} />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: cardBg,
                      border: cardBorder,
                      borderRadius: 8,
                      color: textPrimary,
                    }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="created" name="Created" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                  <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#059669" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="open" name="Active Backlog" stroke="#64748b" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={9}>
          <Card
            variant="borderless"
            style={{ background: cardBg, border: cardBorder, borderRadius: 12, height: '100%' }}
            styles={{ body: { padding: '20px 24px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: textPrimary }}>
                  Ticket Status Distribution
                </h3>
                <span style={{ fontSize: 12, color: textMuted }}>
                  Click any status to drill into the queue
                </span>
              </div>
              <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 14, color: '#2563eb' }}>
                {(analytics?.statusDistribution || []).reduce((acc, curr) => acc + curr.count, 0)} Total
              </span>
            </div>

            <div style={{ width: '100%', height: 210 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics?.statusDistribution || []}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={2}
                    onClick={(entry: any) => triggerDrillDown({ status: entry?.status || entry?.name }, 'status', entry?.status || entry?.name)}
                    cursor="pointer"
                  >
                    {(analytics?.statusDistribution || []).map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: cardBg,
                      border: cardBorder,
                      borderRadius: 8,
                      color: textPrimary,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px 12px', fontSize: 12, marginTop: 8 }}>
              {(analytics?.statusDistribution || []).map((item) => (
                <div
                  key={item.status}
                  onClick={() => triggerDrillDown({ status: item.status }, 'status', item.status)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    padding: '4px 6px',
                    borderRadius: 6,
                  }}
                  className="hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: textMuted }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: item.color }} />
                    {item.label}
                  </span>
                  <span className="tabular-nums" style={{ fontWeight: 600, fontFamily: 'var(--font-mono)', color: textPrimary }}>
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </Col>
      </Row>

      {/* Middle Row: Live Tickets Matrix & Agent Workload */}
      <Row gutter={[18, 18]}>
        <Col xs={24} lg={15}>
          <Card
            variant="borderless"
            style={{ background: cardBg, border: cardBorder, borderRadius: 12, height: '100%' }}
            styles={{ body: { padding: '20px 24px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: textPrimary }}>
                  Live Active Incidents & Requests
                </h3>
                <span style={{ fontSize: 12, color: textMuted }}>
                  Scoped real-time ticket stream matching your permissions
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Input
                  placeholder="Quick search tickets..."
                  prefix={<SearchOutlined style={{ color: textMuted }} />}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ width: 220, borderRadius: 8 }}
                  size="small"
                />
                <Button
                  type="link"
                  onClick={() => triggerDrillDown({ status: 'ALL' }, 'view', 'all')}
                  style={{ padding: 0, fontWeight: 600, color: '#2563eb' }}
                >
                  View All Tickets →
                </Button>
              </div>
            </div>

            {ticketsLoading ? (
              <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
            ) : filteredLiveTickets.length === 0 ? (
              <EmptyState title="No active tickets" description="No tickets match the current department, tenant, or search filter." />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filteredLiveTickets.map((ticket) => {
                  const statusColors: Record<string, string> = {
                    OPEN: 'blue',
                    IN_PROGRESS: 'orange',
                    ESCALATED: 'red',
                    RESOLVED: 'green',
                    COMPLETED: 'green',
                    CLOSED: 'default',
                    NEW: 'cyan',
                    PENDING_CUSTOMER: 'gold',
                  };

                  return (
                    <div
                      key={ticket.id}
                      onClick={() => onSelectTicket?.(ticket)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                        borderRadius: 8,
                        background: rowBg,
                        border: cardBorder,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 12,
                            fontWeight: 600,
                            color: '#2563eb',
                            background: darkMode ? 'rgba(37, 99, 235, 0.16)' : '#eff6ff',
                            padding: '2px 8px',
                            borderRadius: 6,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {ticket.ticketKey}
                        </span>

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: 13.5,
                              fontWeight: 600,
                              color: textPrimary,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {ticket.title}
                          </div>
                          <div style={{ fontSize: 12, color: textMuted, display: 'flex', gap: 10, marginTop: 2 }}>
                            <span>{ticket.organizationName || 'Internal'}</span>
                            <span>·</span>
                            <span>{ticket.category || 'General'}</span>
                            <span>·</span>
                            <span>Requester: {ticket.requesterName || 'Client'}</span>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginLeft: 16 }}>
                        <TicketPriorityBadge priority={ticket.priority} compact />
                        <Tag color={statusColors[ticket.status] || 'default'} style={{ borderRadius: 6, margin: 0 }}>
                          {ticket.status}
                        </Tag>
                        <span className="tabular-nums" style={{ fontSize: 11, color: textMuted, whiteSpace: 'nowrap' }}>
                          {new Date(ticket.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={9}>
          <Card
            variant="borderless"
            style={{ background: cardBg, border: cardBorder, borderRadius: 12, height: '100%' }}
            styles={{ body: { padding: '20px 24px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: textPrimary }}>
                  Agent Workload & Availability
                </h3>
                <span style={{ fontSize: 12, color: textMuted }}>
                  Click any engineer to inspect assigned queue
                </span>
              </div>
              <Button
                type="link"
                onClick={() => onFilterSelect?.('tab', 'agents')}
                style={{ padding: 0, fontWeight: 600, color: '#2563eb' }}
              >
                All Agents →
              </Button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(analytics?.technicianWorkload || []).map((agent) => {
                const availabilityColors: Record<string, string> = {
                  ONLINE: '#059669',
                  BUSY: '#d97706',
                  AWAY: '#64748b',
                  OFFLINE: '#94a3b8',
                };

                return (
                  <div
                    key={agent.id}
                    onClick={() => triggerDrillDown({ assignedToUserId: agent.id }, 'agentId', agent.id)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: rowBg,
                      cursor: 'pointer',
                      border: cardBorder,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Avatar
                          style={{ background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', fontWeight: 700 }}
                        >
                          {agent.name.charAt(0)}
                        </Avatar>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: textPrimary }}>
                            {agent.name}
                          </div>
                          <div style={{ fontSize: 11, color: textMuted }}>
                            {agent.role} · {agent.supportGroup}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: availabilityColors[agent.availability] || '#059669',
                            background: darkMode ? 'rgba(255,255,255,0.05)' : '#ffffff',
                            border: cardBorder,
                            padding: '2px 8px',
                            borderRadius: 6,
                          }}
                        >
                          {agent.availability}
                        </span>
                        <div className="tabular-nums" style={{ fontSize: 11, color: textMuted, marginTop: 3 }}>
                          {agent.openTickets} / {agent.workloadLimit || 10} tickets
                        </div>
                      </div>
                    </div>

                    <div style={{ marginTop: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: textMuted, marginBottom: 2 }}>
                        <span>Capacity Load</span>
                        <span className="tabular-nums">{agent.workloadPercentage}%</span>
                      </div>
                      <Progress
                        percent={agent.workloadPercentage}
                        size="small"
                        showInfo={false}
                        strokeColor={
                          agent.workloadPercentage >= 80
                            ? '#dc2626'
                            : agent.workloadPercentage >= 50
                            ? '#d97706'
                            : '#059669'
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </Col>
      </Row>

      {/* Bottom Row: Security Audit / Incident Feed & Severity SLA Matrix */}
      <Row gutter={[18, 18]}>
        <Col xs={24} lg={12}>
          <Card
            variant="borderless"
            style={{ background: cardBg, border: cardBorder, borderRadius: 12 }}
            styles={{ body: { padding: '20px 24px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AuditOutlined style={{ color: '#2563eb', fontSize: 18 }} />
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: textPrimary }}>
                  {auditStreamTab === 'audit' ? 'Security & Compliance Audit Feed' : 'Operational Incident Stream'}
                </h3>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Segmented
                  size="small"
                  value={auditStreamTab}
                  onChange={(val) => setAuditStreamTab(val as 'audit' | 'incidents')}
                  options={[
                    { label: 'Security Audit', value: 'audit' },
                    { label: 'Incident Feed', value: 'incidents' },
                  ]}
                />
                {onFilterSelect && (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => onFilterSelect('tab', 'audit_logs')}
                    style={{ padding: 0, fontWeight: 600, color: '#2563eb' }}
                    icon={<ArrowUpRight size={13} />}
                  >
                    Audit Center
                  </Button>
                )}
              </div>
            </div>

            {auditStreamTab === 'audit' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
                  <Select size="small" value={auditCategory} onChange={setAuditCategory} style={{ width: 150 }}>
                    <Select.Option value="ALL">All Categories</Select.Option>
                    <Select.Option value="AUTH">Authentication</Select.Option>
                    <Select.Option value="CLAIM">Ticket Claims</Select.Option>
                    <Select.Option value="RELEASE">Ticket Releases</Select.Option>
                    <Select.Option value="ASSIGNMENT">Assignment</Select.Option>
                    <Select.Option value="AGENT_LEVEL">Agent Level</Select.Option>
                    <Select.Option value="CSAT">CSAT Feedback</Select.Option>
                    <Select.Option value="PAYMENT">Billing</Select.Option>
                    <Select.Option value="SECURITY_ACCESS">Security Denial</Select.Option>
                  </Select>

                  <Select size="small" value={auditStatus} onChange={setAuditStatus} style={{ width: 120 }}>
                    <Select.Option value="ALL">All Outcomes</Select.Option>
                    <Select.Option value="SUCCESS">Success</Select.Option>
                    <Select.Option value="DENIED">Denied (403)</Select.Option>
                  </Select>

                  <span className="tabular-nums" style={{ fontSize: 11, color: textMuted, marginLeft: 'auto' }}>
                    {globalAuditLogs.length} events
                  </span>
                </div>

                {auditLoading ? (
                  <div style={{ textAlign: 'center', padding: 20 }}><Spin size="small" /></div>
                ) : globalAuditLogs.length === 0 ? (
                  <EmptyState title="No matching audit events" description="Try widening your category or outcome filters." />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                    {globalAuditLogs.map((log: any) => {
                      const isDenied = log.status === 'DENIED';
                      const tagColor = isDenied
                        ? 'red'
                        : log.category === 'CLAIM'
                        ? 'blue'
                        : log.category === 'RELEASE'
                        ? 'orange'
                        : log.category === 'PAYMENT'
                        ? 'gold'
                        : 'default';

                      return (
                        <div
                          key={log.id}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                            padding: '8px 10px',
                            borderRadius: 8,
                            background: isDenied ? (darkMode ? 'rgba(220, 38, 38, 0.1)' : '#fef2f2') : rowBg,
                            border: isDenied ? '1px solid #fca5a5' : cardBorder,
                            fontSize: 12,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Tag color={tagColor} style={{ fontSize: 10, fontWeight: 600, margin: 0, borderRadius: 6 }}>
                                {isDenied ? '403 DENIED' : log.category}
                              </Tag>
                              <strong style={{ color: textPrimary }}>{log.user}</strong>
                              <span style={{ fontSize: 10, color: textMuted }}>({log.userRole})</span>
                              {log.target && (
                                <Tag style={{ fontSize: 10, fontFamily: 'var(--font-mono)', margin: 0, borderRadius: 6 }}>
                                  {log.target}
                                </Tag>
                              )}
                            </div>
                            <span className="tabular-nums" style={{ fontSize: 10, color: textMuted }}>
                              {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                          </div>

                          <div
                            style={{
                              fontSize: 11,
                              color: isDenied ? '#dc2626' : textMuted,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {log.details || log.action}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 290, overflowY: 'auto' }}>
                {(analytics?.recentActivityFeed || []).length === 0 ? (
                  <EmptyState title="No recent incident activity" description="Scoped operational events will appear here." />
                ) : (
                  (analytics?.recentActivityFeed || []).map((act) => (
                    <div
                      key={act.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: rowBg,
                        border: cardBorder,
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <Tag
                          color={act.type === 'ESCALATION' ? 'red' : act.type === 'RESOLVED' ? 'green' : 'blue'}
                          style={{ margin: 0, borderRadius: 6, fontSize: 10, fontWeight: 600 }}
                        >
                          {act.type}
                        </Tag>
                        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#2563eb' }}>
                          {act.ticketKey}
                        </span>
                        <span style={{ color: textPrimary, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {act.message}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: textMuted, flexShrink: 0 }}>
                        <span>{act.user}</span>
                        <span>·</span>
                        <span className="tabular-nums">{act.timestamp}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card
            variant="borderless"
            style={{ background: cardBg, border: cardBorder, borderRadius: 12 }}
            styles={{ body: { padding: '20px 24px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: textPrimary }}>
                Severity & SLA Compliance Matrix
              </h3>
              <Tag color="green" className="tabular-nums" style={{ borderRadius: 6, fontWeight: 600 }}>
                {analytics?.slaPerformance?.complianceRate ?? 0}% SLA Compliance
              </Tag>
            </div>

            <Row gutter={[12, 12]}>
              {[
                {
                  label: 'P1 CRITICAL',
                  value: analytics?.kpis?.criticalOpen?.current ?? 0,
                  target: `${SLA_HOURS_BY_PRIORITY.CRITICAL}h SLA Target`,
                  priority: 'CRITICAL',
                  bg: darkMode ? 'rgba(220, 38, 38, 0.12)' : '#fef2f2',
                  border: '#fca5a5',
                  color: '#dc2626',
                },
                {
                  label: 'P2 HIGH',
                  value: highOpenCount,
                  target: `${SLA_HOURS_BY_PRIORITY.HIGH}h SLA Target`,
                  priority: 'HIGH',
                  bg: darkMode ? 'rgba(234, 88, 12, 0.12)' : '#fff7ed',
                  border: '#fdba74',
                  color: '#ea580c',
                },
                {
                  label: 'P3 MEDIUM',
                  value: mediumOpenCount,
                  target: `${SLA_HOURS_BY_PRIORITY.MEDIUM}h SLA Target`,
                  priority: 'MEDIUM',
                  bg: darkMode ? 'rgba(217, 119, 6, 0.12)' : '#fffbeb',
                  border: '#fcd34d',
                  color: '#d97706',
                },
                {
                  label: 'P4 LOW',
                  value: lowOpenCount,
                  target: `${SLA_HOURS_BY_PRIORITY.LOW}h SLA Target`,
                  priority: 'LOW',
                  bg: darkMode ? 'rgba(5, 150, 105, 0.12)' : '#f0fdf4',
                  border: '#86efac',
                  color: '#059669',
                },
              ].map((sev) => (
                <Col span={6} key={sev.priority}>
                  <div
                    onClick={() => triggerDrillDown({ priority: sev.priority }, 'priority', sev.priority)}
                    style={{
                      background: sev.bg,
                      border: `1px solid ${sev.border}`,
                      borderRadius: 10,
                      padding: '14px 10px',
                      textAlign: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: 11, color: sev.color, fontWeight: 700 }}>{sev.label}</div>
                    <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 700, color: sev.color, fontFamily: 'var(--font-mono)', marginTop: 4 }}>
                      {sev.value}
                    </div>
                    <span className="tabular-nums" style={{ fontSize: 10, color: textMuted }}>{sev.target}</span>
                  </div>
                </Col>
              ))}
            </Row>

            <div
              style={{
                marginTop: 16,
                padding: '12px 14px',
                borderRadius: 8,
                background: rowBg,
                border: cardBorder,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 12,
              }}
            >
              <div>
                <strong style={{ color: textPrimary, display: 'block' }}>Escalation Rate & SLA Monitoring</strong>
                <span className="tabular-nums" style={{ color: textMuted }}>
                  {analytics?.escalatedCount ?? 0} escalated cases ({analytics?.escalationRate ?? 0}% of scoped volume)
                </span>
              </div>
              <Tag color="blue" style={{ borderRadius: 6, margin: 0 }}>Policy Active</Tag>
            </div>
          </Card>
        </Col>
      </Row>

      {/* Quality & Backlog Health Row: CSAT Snapshot & Ticket Aging Buckets */}
      <Row gutter={[18, 18]}>
        <Col xs={24} lg={12}>
          <Card
            variant="borderless"
            style={{ background: cardBg, border: cardBorder, borderRadius: 12 }}
            styles={{ body: { padding: '20px 24px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div className="flex items-center gap-2">
                <Star size={18} className="text-amber-500" />
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: textPrimary }}>
                  Customer Satisfaction (CSAT) Overview
                </h3>
              </div>
              {onFilterSelect && (
                <Button
                  type="link"
                  size="small"
                  onClick={() => onFilterSelect('tab', 'analytics')}
                  style={{ padding: 0, fontWeight: 600, color: '#2563eb' }}
                >
                  Full CSAT Report
                </Button>
              )}
            </div>
            <Row gutter={[14, 14]}>
              <Col span={8}>
                <div style={{ background: rowBg, border: cardBorder, borderRadius: 10, padding: 12 }}>
                  <div style={{ fontSize: 11, color: textMuted }}>Mean Score</div>
                  <div className="tabular-nums text-2xl font-bold mt-1" style={{ color: '#d97706', fontFamily: 'var(--font-mono)' }}>
                    {Number(analytics?.csatSummary?.avgScore || 0).toFixed(2)} <span style={{ fontSize: 12, color: textMuted }}>/ 5</span>
                  </div>
                </div>
              </Col>
              <Col span={8}>
                <div style={{ background: rowBg, border: cardBorder, borderRadius: 10, padding: 12 }}>
                  <div style={{ fontSize: 11, color: textMuted }}>Satisfaction (4-5 Stars)</div>
                  <div className="tabular-nums text-2xl font-bold mt-1" style={{ color: '#059669', fontFamily: 'var(--font-mono)' }}>
                    {analytics?.csatSummary?.satisfactionRate ?? 0}%
                  </div>
                </div>
              </Col>
              <Col span={8}>
                <div style={{ background: rowBg, border: cardBorder, borderRadius: 10, padding: 12 }}>
                  <div style={{ fontSize: 11, color: textMuted }}>Verified Surveys</div>
                  <div className="tabular-nums text-2xl font-bold mt-1" style={{ color: textPrimary, fontFamily: 'var(--font-mono)' }}>
                    {analytics?.csatSummary?.totalResponses ?? 0}
                  </div>
                </div>
              </Col>
            </Row>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card
            variant="borderless"
            style={{ background: cardBg, border: cardBorder, borderRadius: 12 }}
            styles={{ body: { padding: '20px 24px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div className="flex items-center gap-2">
                <Timer size={18} className="text-blue-600" />
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: textPrimary }}>
                  Active Backlog Aging Distribution
                </h3>
              </div>
              <span style={{ fontSize: 11, color: textMuted }}>Unsolved tickets by elapsed age</span>
            </div>
            <Row gutter={[12, 12]}>
              {[
                { label: '< 24 Hours', val: analytics?.agingTickets?.under24h ?? 0, color: '#059669' },
                { label: '1 - 3 Days', val: analytics?.agingTickets?.days1to3 ?? 0, color: '#2563eb' },
                { label: '3 - 7 Days', val: analytics?.agingTickets?.days3to7 ?? 0, color: '#d97706' },
                { label: '> 7 Days', val: analytics?.agingTickets?.over7d ?? 0, color: '#dc2626' },
              ].map(bucket => (
                <Col span={6} key={bucket.label}>
                  <div style={{ background: rowBg, border: cardBorder, borderRadius: 10, padding: 12, textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: textMuted }}>{bucket.label}</div>
                    <div className="tabular-nums text-2xl font-bold mt-1" style={{ color: bucket.color, fontFamily: 'var(--font-mono)' }}>
                      {bucket.val}
                    </div>
                  </div>
                </Col>
              ))}
            </Row>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
