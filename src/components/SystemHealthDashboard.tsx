import React, { useState } from 'react';
import {
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  Activity,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  History,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { Role } from '../types';
import { ErrorState } from './ui/ErrorState';
import { EmptyState } from './ui/EmptyState';

const { Text, Title } = Typography;

type HealthStatus = 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE' | 'MISCONFIGURED' | 'UNKNOWN';

interface SystemHealthDashboardProps {
  darkMode?: boolean;
}

function StatusBadge({ status }: { status?: HealthStatus | string }) {
  const s = (status || 'UNKNOWN') as HealthStatus;
  if (s === 'HEALTHY') {
    return (
      <Tag color="success" className="inline-flex items-center gap-1 font-semibold m-0">
        <CheckCircle2 size={12} /> HEALTHY
      </Tag>
    );
  }
  if (s === 'DEGRADED') {
    return (
      <Tag color="warning" className="inline-flex items-center gap-1 font-semibold m-0">
        <AlertTriangle size={12} /> DEGRADED
      </Tag>
    );
  }
  if (s === 'MISCONFIGURED') {
    return (
      <Tag color="orange" className="inline-flex items-center gap-1 font-semibold m-0">
        <ShieldAlert size={12} /> MISCONFIGURED
      </Tag>
    );
  }
  if (s === 'UNAVAILABLE') {
    return (
      <Tag color="error" className="inline-flex items-center gap-1 font-semibold m-0">
        <XCircle size={12} /> UNAVAILABLE
      </Tag>
    );
  }
  return (
    <Tag color="default" className="inline-flex items-center gap-1 font-semibold m-0">
      UNKNOWN
    </Tag>
  );
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${Math.round((bytes / Math.pow(1024, idx)) * 100) / 100} ${units[idx]}`;
}

function formatDurationSeconds(sec: number): string {
  if (!sec || sec < 60) return `${sec || 0}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;
}

export const SystemHealthDashboard: React.FC<SystemHealthDashboardProps> = ({ darkMode = false }) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canOperate = user?.role === Role.SUPER_ADMIN || user?.role === Role.ADMIN;

  const [autoRefreshMs, setAutoRefreshMs] = useState<number>(30000);
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [historyLimit, setHistoryLimit] = useState<number>(48);
  const [selectedSubsystem, setSelectedSubsystem] = useState<any | null>(null);
  const [selectedScenario, setSelectedScenario] = useState<string>('FAILED_DEPLOYMENT');
  const [selectedEnv, setSelectedEnv] = useState<'sandbox' | 'staging'>('sandbox');
  const [selectedRehearsal, setSelectedRehearsal] = useState<any | null>(null);
  const [thresholdModalOpen, setThresholdModalOpen] = useState(false);
  const [rollbackModalOpen, setRollbackModalOpen] = useState(false);
  const [approvalModalReq, setApprovalModalReq] = useState<any | null>(null);
  const [confirmationPhrase, setConfirmationPhrase] = useState('');
  const [approvalNote, setApprovalNote] = useState('');
  const [thresholdForm] = Form.useForm();
  const [rollbackForm] = Form.useForm();

  const cardBg = darkMode ? '#131b2e' : '#ffffff';
  const borderColor = darkMode ? '#1e293b' : '#e2e8f0';
  const textPrimary = darkMode ? '#f1f5f9' : '#0f172a';
  const textMuted = darkMode ? '#94a3b8' : '#64748b';

  const {
    data: details,
    isLoading,
    isError,
    error,
    refetch: refetchDetails,
  } = useQuery({
    queryKey: ['system-health-details', serviceFilter],
    queryFn: async () => {
      const res = await api.get('/system-health/details', {
        params: { service: serviceFilter },
      });
      return res.data;
    },
    refetchInterval: autoRefreshMs || false,
  });

  const { data: historyData } = useQuery({
    queryKey: ['system-health-history', serviceFilter, historyLimit],
    queryFn: async () => {
      const res = await api.get('/system-health/history', {
        params: { service: serviceFilter, limit: historyLimit },
      });
      return res.data;
    },
    refetchInterval: autoRefreshMs || false,
  });

  const { data: backupsData, refetch: refetchBackups } = useQuery({
    queryKey: ['system-health-backups'],
    queryFn: async () => {
      const res = await api.get('/system-health/backups');
      return res.data;
    },
    refetchInterval: autoRefreshMs || false,
  });

  const { data: rehearsalsData, refetch: refetchRehearsals } = useQuery({
    queryKey: ['system-health-rehearsals'],
    queryFn: async () => {
      const res = await api.get('/system-health/rehearsals');
      return res.data;
    },
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['system-health-details'] });
    queryClient.invalidateQueries({ queryKey: ['system-health-history'] });
    queryClient.invalidateQueries({ queryKey: ['system-health-backups'] });
    queryClient.invalidateQueries({ queryKey: ['system-health-rehearsals'] });
  };

  const diagnosticsMutation = useMutation({
    mutationFn: async () => (await api.post('/system-health/run-diagnostics')).data,
    onSuccess: (data) => {
      message.success(`Diagnostics completed: ${data.overallStatus}`);
      invalidateAll();
    },
    onError: (err: any) => message.error(err?.response?.data?.error || 'Diagnostics run failed'),
  });

  const createBackupMutation = useMutation({
    mutationFn: async () => (await api.post('/system-health/backups')).data,
    onSuccess: (bkp) => {
      message.success(`Local backup ${bkp.id} created (${formatBytes(bkp.sizeBytes)})`);
      refetchBackups();
      refetchDetails();
    },
    onError: (err: any) => message.error(err?.response?.data?.error || 'Backup creation failed'),
  });

  const verifyBackupMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/system-health/backups/${id}/verify`)).data,
    onSuccess: (bkp) => {
      if (bkp.status === 'VERIFIED') {
        message.success(`Backup ${bkp.id} verified via SHA-256 & isolated dry-run restore`);
      } else {
        message.error(`Backup ${bkp.id} integrity check failed (${bkp.status})`);
      }
      refetchBackups();
      refetchDetails();
    },
    onError: (err: any) => message.error(err?.response?.data?.error || 'Backup verification failed'),
  });

  const runRehearsalMutation = useMutation({
    mutationFn: async () =>
      (await api.post('/system-health/rehearsals/run', { scenarioId: selectedScenario, environment: selectedEnv })).data,
    onSuccess: (rep) => {
      setSelectedRehearsal(rep);
      if (rep.status === 'PASSED') {
        message.success(`Rehearsal passed (14 steps, RTO ${rep.rtoMs}ms)`);
      } else {
        message.error(`Rehearsal reported failure — inspect step breakdown`);
      }
      refetchRehearsals();
      refetchBackups();
      refetchDetails();
    },
    onError: (err: any) => message.error(err?.response?.data?.error || 'Rehearsal run failed'),
  });

  const ackAlertMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/system-health/alerts/${id}/acknowledge`, {})).data,
    onSuccess: () => {
      message.success('Alert acknowledged');
      refetchDetails();
    },
    onError: (err: any) => message.error(err?.response?.data?.error || 'Failed to acknowledge alert'),
  });

  const resolveAlertMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/system-health/alerts/${id}/resolve`, {})).data,
    onSuccess: () => {
      message.success('Alert marked resolved');
      refetchDetails();
    },
    onError: (err: any) => message.error(err?.response?.data?.error || 'Failed to resolve alert'),
  });

  const saveThresholdsMutation = useMutation({
    mutationFn: async (vals: any) => (await api.put('/system-health/thresholds', vals)).data,
    onSuccess: () => {
      message.success('Monitoring thresholds updated');
      setThresholdModalOpen(false);
      refetchDetails();
    },
    onError: (err: any) => message.error(err?.response?.data?.error || 'Failed to update thresholds'),
  });

  const requestRollbackMutation = useMutation({
    mutationFn: async (vals: any) => (await api.post('/system-health/rollback/request', vals)).data,
    onSuccess: (reqRec) => {
      message.success(`Rollback request ${reqRec.id} logged for administrator approval`);
      setRollbackModalOpen(false);
      rollbackForm.resetFields();
      refetchRehearsals();
    },
    onError: (err: any) => message.error(err?.response?.data?.error || 'Rollback request rejected'),
  });

  const approveRollbackMutation = useMutation({
    mutationFn: async ({ id, approve }: { id: string; approve: boolean }) =>
      (await api.post(`/system-health/rollback/${id}/approve`, {
        confirmationPhrase,
        approve,
        notes: approvalNote,
      })).data,
    onSuccess: (res) => {
      message.success(`Rollback request ${res.id}: ${res.status}`);
      setApprovalModalReq(null);
      setConfirmationPhrase('');
      setApprovalNote('');
      refetchRehearsals();
    },
    onError: (err: any) => message.error(err?.response?.data?.error || 'Approval check failed'),
  });

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      const res = await api.get(`/system-health/export?format=${format}`, { responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `itbox-system-health-report.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      message.success(`Exported ${format.toUpperCase()} health & recovery report`);
    } catch {
      message.error('Failed to export report');
    }
  };

  if (isLoading && !details) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Spin size="large" />
        <Text type="secondary">Running live infrastructure and recovery probes...</Text>
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="System Health Telemetry Unavailable"
        message={(error as any)?.response?.data?.error || 'Unable to reach /api/system-health/details.'}
        onRetry={() => refetchDetails()}
      />
    );
  }

  const kpis = details?.kpis || {};
  const subsystems: any[] = Array.isArray(details?.subsystems) ? details.subsystems : [];
  const alerts: any[] = Array.isArray(details?.alerts) ? details.alerts : [];
  const backups: any[] = Array.isArray(backupsData?.backups) ? backupsData.backups : [];
  const rehearsals: any[] = Array.isArray(rehearsalsData?.rehearsals) ? rehearsalsData.rehearsals : [];
  const rollbackRequests: any[] = Array.isArray(rehearsalsData?.rollbackRequests) ? rehearsalsData.rollbackRequests : [];
  const scenarios: any[] = Array.isArray(rehearsalsData?.scenarios) ? rehearsalsData.scenarios : (details?.scenarios || []);
  const historyPoints: any[] = Array.isArray(historyData?.points) ? historyData.points : [];

  const activeAlerts = alerts.filter((a) => a.state !== 'RESOLVED');

  return (
    <div className="flex flex-col gap-5">
      {/* Control Toolbar */}
      <Card
        size="small"
        style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 12 }}
        styles={{ body: { padding: '14px 18px' } }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <StatusBadge status={details?.overallStatus} />
            <div>
              <div style={{ color: textPrimary, fontWeight: 700, fontSize: 15 }}>
                Platform Health, Backups & Disaster Recovery
              </div>
              <div className="tabular-nums" style={{ color: textMuted, fontSize: 12 }}>
                Last sampled: {details?.timestamp ? new Date(details.timestamp).toLocaleTimeString() : '—'} • Uptime:{' '}
                {formatDurationSeconds(kpis.uptimeSeconds || 0)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Select
              value={serviceFilter}
              onChange={setServiceFilter}
              style={{ width: 185 }}
              size="middle"
              options={[
                { label: 'All Subsystems', value: 'ALL' },
                { label: 'Backend API', value: 'backendApi' },
                { label: 'Frontend Delivery', value: 'frontend' },
                { label: 'Database & Pool', value: 'database' },
                { label: 'Local Storage & Disk', value: 'localStorage' },
                { label: 'Local Backups', value: 'backups' },
                { label: 'Audit Service', value: 'auditService' },
                { label: 'Background Workers', value: 'backgroundWorkers' },
                { label: 'Notifications', value: 'notifications' },
                { label: 'Auth & RBAC', value: 'authRbac' },
              ]}
            />

            <Select
              value={autoRefreshMs}
              onChange={setAutoRefreshMs}
              style={{ width: 130 }}
              size="middle"
              options={[
                { label: 'Auto: Off', value: 0 },
                { label: 'Auto: 15s', value: 15000 },
                { label: 'Auto: 30s', value: 30000 },
                { label: 'Auto: 60s', value: 60000 },
              ]}
            />

            <Button
              icon={<RefreshCw size={14} />}
              onClick={() => invalidateAll()}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              Refresh
            </Button>

            {canOperate && (
              <Button
                type="primary"
                icon={<Activity size={14} />}
                loading={diagnosticsMutation.isPending}
                onClick={() => diagnosticsMutation.mutate()}
                style={{ background: '#2563eb', borderColor: '#2563eb' }}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                Run Diagnostics
              </Button>
            )}

            <Button
              icon={<Download size={14} />}
              onClick={() => handleExport('csv')}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              CSV
            </Button>
            <Button
              icon={<Download size={14} />}
              onClick={() => handleExport('json')}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              JSON
            </Button>
          </div>
        </div>
      </Card>

      {/* Degraded / Alert Warning Banner */}
      {(details?.overallStatus === 'DEGRADED' || details?.overallStatus === 'UNAVAILABLE' || details?.overallStatus === 'MISCONFIGURED') && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900"
        >
          <div className="flex items-center gap-2.5 text-sm">
            <AlertTriangle size={17} className="text-amber-600 shrink-0" />
            <span>
              <strong>System Status {details.overallStatus}:</strong>{' '}
              {activeAlerts.length > 0
                ? `${activeAlerts.length} active operational alert(s) detected.`
                : 'One or more subsystems need verification (e.g., initial backup verification).'}
            </span>
          </div>
          {canOperate && backups.length === 0 && (
            <Button
              size="small"
              type="primary"
              loading={createBackupMutation.isPending}
              onClick={() => createBackupMutation.mutate()}
              style={{ background: '#2563eb' }}
              className="whitespace-nowrap shrink-0"
            >
              Create Baseline Backup Now
            </Button>
          )}
        </div>
      )}

      {/* Key Operational Metrics Row */}
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={8} lg={4}>
          <Card size="small" style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 12, height: '100%' }}>
            <div style={{ color: textMuted, fontSize: 12, fontWeight: 600 }}>API Latency (Avg / P95)</div>
            <div className="tabular-nums mt-1" style={{ color: textPrimary, fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
              {kpis.apiAvgLatencyMs ?? 0}ms
            </div>
            <div className="tabular-nums text-xs mt-1" style={{ color: textMuted }}>
              P95: {kpis.apiP95LatencyMs ?? 0}ms • {kpis.apiThroughputRpm ?? 0} rpm
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card size="small" style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 12, height: '100%' }}>
            <div style={{ color: textMuted, fontSize: 12, fontWeight: 600 }}>API 5xx Error Rate</div>
            <div
              className="tabular-nums mt-1"
              style={{
                color: (kpis.apiErrorRatePercent || 0) >= 2 ? '#dc2626' : textPrimary,
                fontSize: 22,
                fontWeight: 700,
                fontFamily: 'var(--font-mono)',
              }}
            >
              {kpis.apiErrorRatePercent ?? 0}%
            </div>
            <div className="tabular-nums text-xs mt-1" style={{ color: textMuted }}>
              Active Alerts: {kpis.activeAlertsCount ?? 0} ({kpis.criticalAlertsCount ?? 0} critical)
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card size="small" style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 12, height: '100%' }}>
            <div style={{ color: textMuted, fontSize: 12, fontWeight: 600 }}>Database Latency</div>
            <div className="tabular-nums mt-1" style={{ color: textPrimary, fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
              {kpis.dbLatencyMs ?? 0}ms
            </div>
            <div className="tabular-nums text-xs mt-1" style={{ color: textMuted }}>
              {kpis.dbRecordCount ?? 0} core records verified
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card size="small" style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 12, height: '100%' }}>
            <div style={{ color: textMuted, fontSize: 12, fontWeight: 600 }}>Local Disk Capacity</div>
            <div className="tabular-nums mt-1" style={{ color: textPrimary, fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
              {kpis.diskUsagePercent ?? 0}%
            </div>
            <Progress
              percent={Number(kpis.diskUsagePercent || 0)}
              showInfo={false}
              size="small"
              strokeColor={(kpis.diskUsagePercent || 0) >= 85 ? '#ef4444' : '#2563eb'}
            />
            <div className="tabular-nums text-xs" style={{ color: textMuted }}>
              Free: {formatBytes(kpis.diskFreeBytes || 0)}
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card size="small" style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 12, height: '100%' }}>
            <div style={{ color: textMuted, fontSize: 12, fontWeight: 600 }}>Backup & Recovery</div>
            <div className="tabular-nums mt-1" style={{ color: textPrimary, fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
              {kpis.backupSuccessRatePercent ?? 100}%
            </div>
            <div className="tabular-nums text-xs mt-1" style={{ color: textMuted }}>
              Backup: {kpis.lastBackupDurationMs ?? 0}ms • RTO: {kpis.lastRecoveryDurationMs ?? 0}ms
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card size="small" style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 12, height: '100%' }}>
            <div style={{ color: textMuted, fontSize: 12, fontWeight: 600 }}>Audit & Notifications</div>
            <div className="tabular-nums mt-1" style={{ color: textPrimary, fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
              {kpis.notificationDeliveryRatePercent ?? 100}%
            </div>
            <div className="tabular-nums text-xs mt-1" style={{ color: textMuted }}>
              Audit: {kpis.auditThroughputPerMin ?? 0}/min • Failed Jobs: {kpis.failedBackgroundJobs ?? 0}
            </div>
          </Card>
        </Col>
      </Row>

      {/* Main Operational Tabs */}
      <Card
        style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 12 }}
        styles={{ body: { padding: '16px 20px' } }}
      >
        <Tabs
          defaultActiveKey="subsystems"
          items={[
            {
              key: 'subsystems',
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <Activity size={14} /> Subsystems & Trends ({subsystems.length})
                </span>
              ),
              children: (
                <div className="flex flex-col gap-5">
                  {/* Subsystems Grid */}
                  <Row gutter={[16, 16]}>
                    {subsystems.map((sub) => (
                      <Col xs={24} sm={12} lg={8} key={sub.key}>
                        <Card
                          hoverable
                          size="small"
                          onClick={() => setSelectedSubsystem(sub)}
                          style={{
                            background: darkMode ? '#0f172a' : '#f8fafc',
                            border: `1px solid ${borderColor}`,
                            borderRadius: 10,
                            height: '100%',
                          }}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div style={{ fontWeight: 700, color: textPrimary, fontSize: 14 }}>{sub.name}</div>
                            <StatusBadge status={sub.status} />
                          </div>
                          <div style={{ color: textMuted, fontSize: 12, minHeight: 34 }}>{sub.message}</div>
                          <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-200/70 text-xs tabular-nums">
                            <span style={{ color: textMuted }}>{sub.category}</span>
                            <span style={{ color: textPrimary, fontWeight: 600 }}>{sub.latencyMs} ms</span>
                          </div>
                        </Card>
                      </Col>
                    ))}
                  </Row>

                  {/* Historical Trends */}
                  <Row gutter={[16, 16]}>
                    <Col xs={24} lg={14}>
                      <Card
                        size="small"
                        title={
                          <div className="flex items-center justify-between">
                            <span style={{ color: textPrimary }}>API & Database Latency Trend</span>
                            <Select
                              size="small"
                              value={historyLimit}
                              onChange={setHistoryLimit}
                              style={{ width: 120 }}
                              options={[
                                { label: 'Last 12 pts', value: 12 },
                                { label: 'Last 48 pts', value: 48 },
                                { label: 'Last 144 pts', value: 144 },
                              ]}
                            />
                          </div>
                        }
                        style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 10 }}
                      >
                        {historyPoints.length === 0 ? (
                          <EmptyState title="No historical samples yet" description="Run diagnostics or wait for the next 30s poll." />
                        ) : (
                          <div style={{ width: '100%', height: 240 }}>
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={historyPoints}>
                                <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#1e293b' : '#f1f5f9'} />
                                <XAxis
                                  dataKey="timestamp"
                                  tickFormatter={(v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  stroke={textMuted}
                                  fontSize={11}
                                />
                                <YAxis stroke={textMuted} fontSize={11} />
                                <RechartsTooltip labelFormatter={(v) => new Date(String(v)).toLocaleString()} />
                                <Legend />
                                <Line type="monotone" dataKey="apiAvgLatencyMs" name="API Avg (ms)" stroke="#2563eb" strokeWidth={2} dot={false} />
                                <Line type="monotone" dataKey="apiP95LatencyMs" name="API P95 (ms)" stroke="#7c3aed" strokeWidth={2} dot={false} />
                                <Line type="monotone" dataKey="dbLatencyMs" name="DB Latency (ms)" stroke="#10b981" strokeWidth={2} dot={false} />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </Card>
                    </Col>

                    <Col xs={24} lg={10}>
                      <Card
                        size="small"
                        title={<span style={{ color: textPrimary }}>Error Rate & Local Disk Usage (%)</span>}
                        style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 10 }}
                      >
                        {historyPoints.length === 0 ? (
                          <EmptyState title="No trend points yet" />
                        ) : (
                          <div style={{ width: '100%', height: 240 }}>
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={historyPoints}>
                                <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#1e293b' : '#f1f5f9'} />
                                <XAxis
                                  dataKey="timestamp"
                                  tickFormatter={(v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  stroke={textMuted}
                                  fontSize={11}
                                />
                                <YAxis stroke={textMuted} fontSize={11} />
                                <RechartsTooltip labelFormatter={(v) => new Date(String(v)).toLocaleString()} />
                                <Legend />
                                <Line type="monotone" dataKey="diskUsagePercent" name="Disk Usage (%)" stroke="#f59e0b" strokeWidth={2} dot={false} />
                                <Line type="monotone" dataKey="apiErrorRatePercent" name="Error Rate (%)" stroke="#ef4444" strokeWidth={2} dot={false} />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </Card>
                    </Col>
                  </Row>
                </div>
              ),
            },
            {
              key: 'alerts',
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle size={14} /> Alerts & Thresholds ({activeAlerts.length})
                </span>
              ),
              children: (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <Text type="secondary">
                      Threshold alerting with cooldown deduplication ({details?.thresholds?.alertCooldownSeconds || 300}s) and automatic escalation ({details?.thresholds?.escalationMinutes || 15}m).
                    </Text>
                    {canOperate && (
                      <Button
                        icon={<SlidersHorizontal size={14} />}
                        onClick={() => {
                          thresholdForm.setFieldsValue(details?.thresholds || {});
                          setThresholdModalOpen(true);
                        }}
                        className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                      >
                        Configure Thresholds & Webhook
                      </Button>
                    )}
                  </div>

                  <Table
                    rowKey="id"
                    dataSource={alerts}
                    locale={{ emptyText: <EmptyState title="No alerts recorded" description="All monitored thresholds are currently within healthy operating bounds." /> }}
                    pagination={{ pageSize: 8 }}
                    columns={[
                      {
                        title: 'Severity',
                        dataIndex: 'severity',
                        width: 110,
                        render: (sev: string) => (
                          <Tag color={sev === 'CRITICAL' ? 'error' : sev === 'WARNING' ? 'warning' : 'blue'}>{sev}</Tag>
                        ),
                      },
                      {
                        title: 'Alert',
                        key: 'title',
                        render: (_: any, r: any) => (
                          <div>
                            <div style={{ fontWeight: 600, color: textPrimary }}>{r.title}</div>
                            <div style={{ fontSize: 12, color: textMuted }}>{r.message}</div>
                          </div>
                        ),
                      },
                      {
                        title: 'State',
                        dataIndex: 'state',
                        width: 130,
                        render: (st: string) => (
                          <Tag color={st === 'RESOLVED' ? 'success' : st === 'ESCALATED' ? 'magenta' : st === 'ACKNOWLEDGED' ? 'blue' : 'orange'}>
                            {st}
                          </Tag>
                        ),
                      },
                      {
                        title: 'Count',
                        dataIndex: 'occurrences',
                        width: 80,
                        render: (v: number) => <span className="tabular-nums font-semibold">{v}</span>,
                      },
                      {
                        title: 'Last Triggered',
                        dataIndex: 'lastTriggeredAt',
                        width: 170,
                        render: (v: string) => <span className="tabular-nums text-xs">{new Date(v).toLocaleString()}</span>,
                      },
                      {
                        title: 'Actions',
                        key: 'actions',
                        width: 180,
                        render: (_: any, r: any) =>
                          canOperate && r.state !== 'RESOLVED' ? (
                            <Space size="small">
                              {r.state !== 'ACKNOWLEDGED' && (
                                <Button size="small" onClick={() => ackAlertMutation.mutate(r.id)}>
                                  Acknowledge
                                </Button>
                              )}
                              <Button size="small" type="primary" onClick={() => resolveAlertMutation.mutate(r.id)}>
                                Resolve
                              </Button>
                            </Space>
                          ) : (
                            <Text type="secondary" style={{ fontSize: 12 }}>{r.resolvedBy || '—'}</Text>
                          ),
                      },
                    ]}
                  />
                </div>
              ),
            },
            {
              key: 'backups',
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <Archive size={14} /> Local Backups & Verification ({backups.length})
                </span>
              ),
              children: (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <div style={{ fontWeight: 600, color: textPrimary }}>
                        Local Storage Path: <code>{details?.storageProbe?.backupDir || './backups'}</code>
                      </div>
                      <div style={{ fontSize: 12, color: textMuted }}>
                        Backups are written atomically with SHA-256 checksums and verified via schema inspection + isolated temp dry-run restoration.
                      </div>
                    </div>
                    {canOperate && (
                      <Button
                        type="primary"
                        icon={<HardDrive size={14} />}
                        loading={createBackupMutation.isPending}
                        onClick={() => createBackupMutation.mutate()}
                        style={{ background: '#2563eb' }}
                        className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                      >
                        Create Verified Snapshot
                      </Button>
                    )}
                  </div>

                  <Table
                    rowKey="id"
                    dataSource={backups}
                    locale={{ emptyText: <EmptyState title="No local backups created yet" description="Click 'Create Verified Snapshot' to create a checksummed local backup." /> }}
                    pagination={{ pageSize: 8 }}
                    columns={[
                      {
                        title: 'Backup ID',
                        dataIndex: 'id',
                        render: (id: string) => <code style={{ fontWeight: 600 }}>{id}</code>,
                      },
                      {
                        title: 'Status',
                        dataIndex: 'status',
                        render: (st: string) => (
                          <Tag color={st === 'VERIFIED' ? 'success' : st === 'CORRUPTED' || st === 'FAILED' ? 'error' : 'blue'}>
                            {st}
                          </Tag>
                        ),
                      },
                      {
                        title: 'SHA-256 Checksum',
                        dataIndex: 'checksumSha256',
                        render: (c: string) => <code className="text-xs">{c ? `${c.slice(0, 16)}...` : '—'}</code>,
                      },
                      {
                        title: 'Size',
                        dataIndex: 'sizeBytes',
                        render: (b: number) => <span className="tabular-nums">{formatBytes(b)}</span>,
                      },
                      {
                        title: 'Created At',
                        dataIndex: 'createdAt',
                        render: (d: string) => <span className="tabular-nums text-xs">{new Date(d).toLocaleString()}</span>,
                      },
                      {
                        title: 'Last Verified',
                        dataIndex: 'lastVerifiedAt',
                        render: (d: string | null) =>
                          d ? <span className="tabular-nums text-xs">{new Date(d).toLocaleString()}</span> : <Text type="secondary">Pending</Text>,
                      },
                      {
                        title: 'Actions',
                        key: 'actions',
                        render: (_: any, r: any) =>
                          canOperate && (
                            <Button
                              size="small"
                              loading={verifyBackupMutation.isPending}
                              onClick={() => verifyBackupMutation.mutate(r.id)}
                              className="whitespace-nowrap"
                            >
                              Verify & Dry-Run Restore
                            </Button>
                          ),
                      },
                    ]}
                  />
                </div>
              ),
            },
            {
              key: 'rehearsal',
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} /> Rollback Rehearsal & Recovery ({rehearsals.length})
                </span>
              ),
              children: (
                <div className="flex flex-col gap-5">
                  <Card
                    size="small"
                    style={{ background: darkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${borderColor}`, borderRadius: 10 }}
                  >
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div className="flex flex-wrap items-end gap-3 flex-1">
                        <div className="min-w-[260px] flex-1">
                          <div className="text-xs font-semibold mb-1" style={{ color: textMuted }}>
                            Rehearsal Failure Scenario (12 Scenarios)
                          </div>
                          <Select
                            value={selectedScenario}
                            onChange={setSelectedScenario}
                            style={{ width: '100%' }}
                            options={scenarios.map((s: any) => ({
                              label: `[${s.category}] ${s.name}`,
                              value: s.id,
                            }))}
                          />
                        </div>

                        <div style={{ width: 170 }}>
                          <div className="text-xs font-semibold mb-1" style={{ color: textMuted }}>
                            Isolated Target
                          </div>
                          <Select
                            value={selectedEnv}
                            onChange={setSelectedEnv}
                            style={{ width: '100%' }}
                            options={[
                              { label: 'Sandbox (Isolated)', value: 'sandbox' },
                              { label: 'Staging Simulation', value: 'staging' },
                            ]}
                          />
                        </div>
                      </div>

                      {canOperate && (
                        <div className="flex items-center gap-2 flex-wrap">
                          <Button
                            type="primary"
                            icon={<Play size={14} />}
                            loading={runRehearsalMutation.isPending}
                            onClick={() => runRehearsalMutation.mutate()}
                            style={{ background: '#2563eb' }}
                            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                          >
                            Execute 14-Step Rehearsal
                          </Button>
                          <Button
                            danger
                            icon={<History size={14} />}
                            onClick={() => setRollbackModalOpen(true)}
                            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                          >
                            Request Production Rollback
                          </Button>
                        </div>
                      )}
                    </div>
                  </Card>

                  {selectedRehearsal && (
                    <Card
                      size="small"
                      title={
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span>
                            Rehearsal Report: <code>{selectedRehearsal.id}</code> — {selectedRehearsal.scenarioName}
                          </span>
                          <Space>
                            <Tag color={selectedRehearsal.status === 'PASSED' ? 'success' : 'error'}>{selectedRehearsal.status}</Tag>
                            <Tag color="blue" className="tabular-nums">RTO: {selectedRehearsal.rtoMs}ms</Tag>
                            <Tag color="cyan" className="tabular-nums">RPO: {selectedRehearsal.rpoSeconds}s</Tag>
                          </Space>
                        </div>
                      }
                      style={{ background: cardBg, border: `1px solid ${borderColor}`, borderRadius: 10 }}
                    >
                      <Table
                        rowKey="stepNumber"
                        size="small"
                        pagination={false}
                        dataSource={selectedRehearsal.steps || []}
                        columns={[
                          { title: '#', dataIndex: 'stepNumber', width: 50 },
                          { title: 'Step', dataIndex: 'title', width: 280 },
                          {
                            title: 'Result',
                            dataIndex: 'status',
                            width: 100,
                            render: (st: string) => <Tag color={st === 'PASSED' ? 'success' : 'error'}>{st}</Tag>,
                          },
                          {
                            title: 'Duration',
                            dataIndex: 'durationMs',
                            width: 90,
                            render: (ms: number) => <span className="tabular-nums">{ms} ms</span>,
                          },
                          { title: 'Verification Evidence', dataIndex: 'evidence' },
                        ]}
                      />
                    </Card>
                  )}

                  <Row gutter={[16, 16]}>
                    <Col xs={24} lg={14}>
                      <Title level={5} style={{ color: textPrimary }}>Recent Rehearsal History</Title>
                      <Table
                        rowKey="id"
                        size="small"
                        dataSource={rehearsals}
                        locale={{ emptyText: <EmptyState title="No rehearsals executed yet" description="Select one of the 12 scenarios above to run a non-destructive 14-step validation." /> }}
                        pagination={{ pageSize: 5 }}
                        columns={[
                          { title: 'Scenario', dataIndex: 'scenarioName' },
                          {
                            title: 'Status',
                            dataIndex: 'status',
                            render: (st: string) => <Tag color={st === 'PASSED' ? 'success' : 'error'}>{st}</Tag>,
                          },
                          {
                            title: 'RTO / RPO',
                            key: 'rto',
                            render: (_: any, r: any) => (
                              <span className="tabular-nums text-xs">{r.rtoMs}ms / {r.rpoSeconds}s</span>
                            ),
                          },
                          {
                            title: 'Report',
                            key: 'view',
                            render: (_: any, r: any) => (
                              <Button size="small" type="link" onClick={() => setSelectedRehearsal(r)}>
                                Inspect 14 Steps
                              </Button>
                            ),
                          },
                        ]}
                      />
                    </Col>

                    <Col xs={24} lg={10}>
                      <Title level={5} style={{ color: textPrimary }}>Production Rollback Approval Queue</Title>
                      <Table
                        rowKey="id"
                        size="small"
                        dataSource={rollbackRequests}
                        locale={{ emptyText: <EmptyState title="No rollback approvals pending" /> }}
                        pagination={{ pageSize: 5 }}
                        columns={[
                          { title: 'Backup', dataIndex: 'targetBackupId', render: (v: string) => <code className="text-xs">{v}</code> },
                          {
                            title: 'Status',
                            dataIndex: 'status',
                            render: (st: string) => (
                              <Tag color={st === 'APPROVED_EXECUTED' ? 'success' : st === 'REJECTED' ? 'error' : 'warning'}>{st}</Tag>
                            ),
                          },
                          {
                            title: 'Action',
                            key: 'act',
                            render: (_: any, r: any) =>
                              canOperate && r.status === 'PENDING_APPROVAL' ? (
                                <Button size="small" type="primary" onClick={() => setApprovalModalReq(r)}>
                                  Review & Gate
                                </Button>
                              ) : (
                                <span className="text-xs" style={{ color: textMuted }}>{r.approvedBy || '—'}</span>
                              ),
                          },
                        ]}
                      />
                    </Col>
                  </Row>
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* Subsystem Drill-Down Drawer */}
      <Drawer
        title={selectedSubsystem ? `${selectedSubsystem.name} — Live Diagnostics` : 'Subsystem Diagnostics'}
        open={!!selectedSubsystem}
        onClose={() => setSelectedSubsystem(null)}
        width={540}
      >
        {selectedSubsystem && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <StatusBadge status={selectedSubsystem.status} />
              <span className="tabular-nums text-xs text-slate-500">
                Checked: {new Date(selectedSubsystem.checkedAt).toLocaleString()}
              </span>
            </div>
            <Card size="small">
              <div className="text-sm font-medium">{selectedSubsystem.message}</div>
              {selectedSubsystem.circuitState && (
                <div className="text-xs text-slate-500 mt-1">
                  Circuit Breaker: <strong>{selectedSubsystem.circuitState}</strong>
                </div>
              )}
            </Card>
            <Descriptions bordered size="small" column={1}>
              {Object.entries(selectedSubsystem.metrics || {}).map(([k, v]) => (
                <Descriptions.Item key={k} label={k}>
                  <code className="tabular-nums">{String(v ?? '—')}</code>
                </Descriptions.Item>
              ))}
            </Descriptions>
          </div>
        )}
      </Drawer>

      {/* Thresholds & Notification Modal */}
      <Modal
        title="Configure Monitoring Thresholds & Webhook"
        open={thresholdModalOpen}
        onCancel={() => setThresholdModalOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <Form form={thresholdForm} layout="vertical" onFinish={(vals) => saveThresholdsMutation.mutate(vals)}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="apiLatencyWarnMs" label="API Latency Warn (ms)" rules={[{ required: true }]}>
                <InputNumber min={10} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="apiLatencyCritMs" label="API Latency Crit (ms)" rules={[{ required: true }]}>
                <InputNumber min={10} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="diskUsageWarnPct" label="Disk Usage Warn (%)" rules={[{ required: true }]}>
                <InputNumber min={10} max={99} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="diskUsageCritPct" label="Disk Usage Crit (%)" rules={[{ required: true }]}>
                <InputNumber min={10} max={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="alertCooldownSeconds" label="Alert Cooldown (sec)" rules={[{ required: true }]}>
                <InputNumber min={10} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="backupMaxAgeHours" label="Max Backup Age (hrs)" rules={[{ required: true }]}>
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="webhookUrl" label="Alert Webhook URL (Public HTTPS/HTTP only; private IPs blocked)">
            <Input placeholder="https://hooks.example.com/itbox-alerts" />
          </Form.Item>
          <div className="flex justify-end gap-2 mt-4">
            <Button onClick={() => setThresholdModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={saveThresholdsMutation.isPending} style={{ background: '#2563eb' }}>
              Save Policy
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Request Production Rollback Modal */}
      <Modal
        title="Request Production Rollback (Explicit Approval Required)"
        open={rollbackModalOpen}
        onCancel={() => setRollbackModalOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <Form form={rollbackForm} layout="vertical" onFinish={(vals) => requestRollbackMutation.mutate(vals)}>
          <Form.Item name="targetBackupId" label="Target Local Backup Snapshot" rules={[{ required: true }]}>
            <Select
              placeholder="Select a backup snapshot"
              options={backups.map((b) => ({
                label: `${b.id} (${b.status}, ${formatBytes(b.sizeBytes)})`,
                value: b.id,
              }))}
            />
          </Form.Item>
          <Form.Item name="targetEnvironment" label="Target Environment" initialValue="production">
            <Select
              options={[
                { label: 'Production (Requires Dual Confirmation)', value: 'production' },
                { label: 'Staging', value: 'staging' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="reason"
            label="Operational Justification"
            rules={[{ required: true, min: 8, message: 'Provide a clear reason (min 8 characters)' }]}
          >
            <Input.TextArea rows={3} placeholder="Explain incident impact, failed release version, and verification plan..." />
          </Form.Item>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRollbackModalOpen(false)}>Cancel</Button>
            <Button type="primary" danger htmlType="submit" loading={requestRollbackMutation.isPending}>
              Submit Approval Request
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Production Rollback Approval Gate Modal */}
      <Modal
        title="Approve Production Rollback"
        open={!!approvalModalReq}
        onCancel={() => {
          setApprovalModalReq(null);
          setConfirmationPhrase('');
        }}
        footer={null}
        destroyOnHidden
      >
        {approvalModalReq && (
          <div className="flex flex-col gap-3">
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
              <strong>Explicit Production Gate:</strong> Rollback will verify SHA-256 integrity on{' '}
              <code>{approvalModalReq.targetBackupId}</code> before execution and preserve all audit logs.
            </div>
            <div>
              <div className="text-xs font-semibold mb-1">Type exact confirmation phrase: <code>CONFIRM PRODUCTION ROLLBACK</code></div>
              <Input
                value={confirmationPhrase}
                onChange={(e) => setConfirmationPhrase(e.target.value)}
                placeholder="CONFIRM PRODUCTION ROLLBACK"
              />
            </div>
            <div>
              <div className="text-xs font-semibold mb-1">Approver Notes</div>
              <Input.TextArea rows={2} value={approvalNote} onChange={(e) => setApprovalNote(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 mt-2">
              <Button
                onClick={() => approveRollbackMutation.mutate({ id: approvalModalReq.id, approve: false })}
                loading={approveRollbackMutation.isPending}
              >
                Reject
              </Button>
              <Button
                type="primary"
                danger
                disabled={confirmationPhrase !== 'CONFIRM PRODUCTION ROLLBACK'}
                loading={approveRollbackMutation.isPending}
                onClick={() => approveRollbackMutation.mutate({ id: approvalModalReq.id, approve: true })}
              >
                Approve & Run Preflight Rollback
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SystemHealthDashboard;
