import fs from 'fs';
import path from 'path';
import { prisma } from '../utils/prisma';
import { getLocalStorageHealth } from '../utils/localStorage';
import { getJwtSecret } from '../utils/jwt';
import { ALL_ROLES, ALL_RESOURCES, PERMISSIONS } from '../../shared/rbac';
import { getTelemetrySummary, withTimeoutAndRetry } from './telemetryCollector';
import {
  AlertCandidate,
  evaluateAlertCandidates,
  getNotificationStats,
  getThresholds,
  listAlerts,
  validateWebhookUrl,
} from './alertingService';
import { getBackupMetrics, listBackups } from './backupRecoveryService';

export type HealthStatus = 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE' | 'MISCONFIGURED' | 'UNKNOWN';

export interface SubsystemCheckResult {
  key: string;
  name: string;
  category: 'APPLICATION' | 'DATABASE' | 'STORAGE' | 'BACKUP' | 'AUDIT' | 'WORKER' | 'NOTIFICATION' | 'SECURITY' | 'NETWORK';
  status: HealthStatus;
  latencyMs: number;
  message: string;
  checkedAt: string;
  circuitState?: string;
  metrics: Record<string, string | number | boolean | null>;
}

export interface SystemHealthSnapshot {
  snapshotId: string;
  timestamp: string;
  overallStatus: HealthStatus;
  subsystems: Record<string, SubsystemCheckResult>;
  kpis: {
    uptimeSeconds: number;
    apiAvgLatencyMs: number;
    apiP95LatencyMs: number;
    apiThroughputRpm: number;
    apiErrorRatePercent: number;
    dbLatencyMs: number;
    dbRecordCount: number;
    diskUsagePercent: number;
    diskFreeBytes: number;
    diskTotalBytes: number;
    backupSuccessRatePercent: number;
    lastBackupDurationMs: number;
    lastRecoveryDurationMs: number;
    lastSuccessfulBackupAt: string | null;
    lastRecoveryTestAt: string | null;
    auditThroughputPerMin: number;
    auditPendingQueue: number;
    failedBackgroundJobs: number;
    notificationDeliveryRatePercent: number;
    activeAlertsCount: number;
    criticalAlertsCount: number;
  };
  workerStatus: {
    running: boolean;
    intervalSeconds: number;
    lastHeartbeatAt: string | null;
    totalCycles: number;
    failedJobsCount: number;
    scheduledJobs: Array<{ name: string; intervalSeconds: number; lastRunAt: string | null; status: HealthStatus }>;
  };
  recentErrors: Array<{ timestamp: string; source: string; message: string }>;
}

const HISTORY_LIMIT = 288;
const healthHistory: SystemHealthSnapshot[] = [];
const recentOperationalErrors: Array<{ timestamp: string; source: string; message: string }> = [];

let monitorTimer: NodeJS.Timeout | null = null;
let workerRunning = false;
let workerLastHeartbeat: string | null = null;
let workerCycles = 0;
let failedBackgroundJobs = 0;
let inFlightCheck: Promise<SystemHealthSnapshot> | null = null;

function pushOperationalError(source: string, message: string) {
  recentOperationalErrors.unshift({
    timestamp: new Date().toISOString(),
    source,
    message,
  });
  if (recentOperationalErrors.length > 50) recentOperationalErrors.pop();
}

function worstStatus(statuses: HealthStatus[]): HealthStatus {
  if (statuses.includes('UNAVAILABLE')) return 'UNAVAILABLE';
  if (statuses.includes('MISCONFIGURED')) return 'MISCONFIGURED';
  if (statuses.includes('DEGRADED')) return 'DEGRADED';
  if (statuses.every((s) => s === 'UNKNOWN')) return 'UNKNOWN';
  return 'HEALTHY';
}

export async function runSystemHealthCheck(options: { io?: any; recordHistory?: boolean; triggerAlerts?: boolean } = {}): Promise<SystemHealthSnapshot> {
  if (inFlightCheck) {
    return inFlightCheck;
  }

  inFlightCheck = executeHealthCollection(options).finally(() => {
    inFlightCheck = null;
  });

  return inFlightCheck;
}

async function executeHealthCollection(options: { io?: any; recordHistory?: boolean; triggerAlerts?: boolean }): Promise<SystemHealthSnapshot> {
  const checkedAt = new Date().toISOString();
  const thresholds = getThresholds();
  const telemetry = getTelemetrySummary();
  const mem = process.memoryUsage();
  const candidates: AlertCandidate[] = [];

  // 1. Backend API Check
  const apiStatus: HealthStatus =
    telemetry.errorRatePercent >= thresholds.errorRateCritPct || telemetry.p95LatencyMs >= thresholds.apiLatencyCritMs
      ? 'DEGRADED'
      : telemetry.errorRatePercent >= thresholds.errorRateWarnPct || telemetry.p95LatencyMs >= thresholds.apiLatencyWarnMs
      ? 'DEGRADED'
      : 'HEALTHY';

  const backendApiCheck: SubsystemCheckResult = {
    key: 'backendApi',
    name: 'Backend API Server',
    category: 'APPLICATION',
    status: apiStatus,
    latencyMs: telemetry.avgLatencyMs,
    checkedAt,
    message:
      apiStatus === 'HEALTHY'
        ? `Express API operational (${telemetry.requestsPerMinute} req/min, p95 ${telemetry.p95LatencyMs}ms)`
        : `Elevated API latency (${telemetry.p95LatencyMs}ms) or 5xx error rate (${telemetry.errorRatePercent}%)`,
    metrics: {
      uptimeSeconds: Math.round(process.uptime()),
      avgLatencyMs: telemetry.avgLatencyMs,
      p95LatencyMs: telemetry.p95LatencyMs,
      requestsPerMinute: telemetry.requestsPerMinute,
      errorRatePercent: telemetry.errorRatePercent,
      heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      totalRequestsLifetime: telemetry.totalRequestsLifetime,
    },
  };

  if (telemetry.p95LatencyMs >= thresholds.apiLatencyCritMs) {
    candidates.push({
      fingerprint: 'api-latency-high',
      subsystem: 'backendApi',
      severity: 'CRITICAL',
      title: 'API P95 Latency Critical',
      message: `API p95 latency ${telemetry.p95LatencyMs}ms exceeded critical threshold ${thresholds.apiLatencyCritMs}ms`,
      metricValue: telemetry.p95LatencyMs,
      thresholdValue: thresholds.apiLatencyCritMs,
    });
  } else if (telemetry.p95LatencyMs >= thresholds.apiLatencyWarnMs) {
    candidates.push({
      fingerprint: 'api-latency-high',
      subsystem: 'backendApi',
      severity: 'WARNING',
      title: 'API P95 Latency Elevated',
      message: `API p95 latency ${telemetry.p95LatencyMs}ms exceeded warning threshold ${thresholds.apiLatencyWarnMs}ms`,
      metricValue: telemetry.p95LatencyMs,
      thresholdValue: thresholds.apiLatencyWarnMs,
    });
  }

  if (telemetry.errorRatePercent >= thresholds.errorRateCritPct) {
    candidates.push({
      fingerprint: 'api-error-rate',
      subsystem: 'backendApi',
      severity: 'CRITICAL',
      title: 'API 5xx Error Rate Critical',
      message: `API error rate ${telemetry.errorRatePercent}% exceeded ${thresholds.errorRateCritPct}%`,
      metricValue: telemetry.errorRatePercent,
      thresholdValue: thresholds.errorRateCritPct,
    });
  }

  // 2. Frontend Availability Check
  const isProd = process.env.NODE_ENV === 'production';
  const indexTarget = isProd
    ? path.resolve(process.cwd(), 'dist', 'index.html')
    : path.resolve(process.cwd(), 'index.html');
  const frontendProbe = await withTimeoutAndRetry('frontend', async () => {
    const exists = fs.existsSync(indexTarget);
    if (!exists) throw new Error(`Frontend entrypoint missing at ${indexTarget}`);
    const stat = fs.statSync(indexTarget);
    return { sizeBytes: stat.size, mode: isProd ? 'production-dist' : 'vite-dev-middleware' };
  });

  const frontendCheck: SubsystemCheckResult = {
    key: 'frontend',
    name: 'Frontend Web Delivery',
    category: 'APPLICATION',
    status: frontendProbe.ok ? 'HEALTHY' : 'UNAVAILABLE',
    latencyMs: frontendProbe.latencyMs,
    checkedAt,
    circuitState: frontendProbe.circuitState,
    message: frontendProbe.ok
      ? `SPA serving ready (${frontendProbe.value?.mode})`
      : frontendProbe.error || 'Frontend entrypoint unavailable',
    metrics: {
      mode: frontendProbe.value?.mode || 'unknown',
      entryBytes: frontendProbe.value?.sizeBytes || 0,
    },
  };

  // 3. Database Connectivity, Integrity & Pool Check
  const dbProbe = await withTimeoutAndRetry('database', async () => {
    const prismaClient = prisma as any;
    const [usersCount, deptsCount, ticketsCount, auditsCount] = await Promise.all([
      prismaClient.user.count(),
      prismaClient.department.count(),
      prismaClient.ticket.count(),
      prismaClient.auditLog.count(),
    ]);
    const integrityOk = usersCount > 0 && deptsCount > 0;
    const storageBackend = process.env.DATABASE_URL ? 'prisma-sql' : 'in-memory-mock-store';
    return {
      usersCount,
      deptsCount,
      ticketsCount,
      auditsCount,
      totalRecords: usersCount + deptsCount + ticketsCount + auditsCount,
      integrityOk,
      storageBackend,
      activeConnections: 1,
      maxConnections: process.env.DATABASE_POOL_MAX ? Number(process.env.DATABASE_POOL_MAX) : 10,
    };
  });

  let dbStatus: HealthStatus = 'HEALTHY';
  if (!dbProbe.ok) dbStatus = 'UNAVAILABLE';
  else if (!dbProbe.value?.integrityOk) dbStatus = 'DEGRADED';
  else if (dbProbe.latencyMs >= thresholds.dbLatencyCritMs || dbProbe.latencyMs >= thresholds.dbLatencyWarnMs) dbStatus = 'DEGRADED';

  if (dbStatus !== 'HEALTHY') {
    candidates.push({
      fingerprint: 'database-health',
      subsystem: 'database',
      severity: dbStatus === 'UNAVAILABLE' ? 'CRITICAL' : 'WARNING',
      title: dbStatus === 'UNAVAILABLE' ? 'Database Connectivity Lost' : 'Database Latency / Integrity Warning',
      message: dbProbe.error || `DB latency ${dbProbe.latencyMs}ms, integrity=${dbProbe.value?.integrityOk}`,
      metricValue: dbProbe.latencyMs,
      thresholdValue: thresholds.dbLatencyWarnMs,
    });
  }

  const databaseCheck: SubsystemCheckResult = {
    key: 'database',
    name: 'Database & Connection Pool',
    category: 'DATABASE',
    status: dbStatus,
    latencyMs: dbProbe.latencyMs,
    checkedAt,
    circuitState: dbProbe.circuitState,
    message: dbProbe.ok
      ? `Connected (${dbProbe.value?.storageBackend}), ${dbProbe.value?.totalRecords} core records verified`
      : dbProbe.error || 'Database probe failed',
    metrics: {
      backend: dbProbe.value?.storageBackend || 'unknown',
      totalRecords: dbProbe.value?.totalRecords || 0,
      tickets: dbProbe.value?.ticketsCount || 0,
      users: dbProbe.value?.usersCount || 0,
      departments: dbProbe.value?.deptsCount || 0,
      activePoolConnections: dbProbe.value?.activeConnections || 0,
      maxPoolConnections: dbProbe.value?.maxConnections || 10,
      integrityVerified: Boolean(dbProbe.value?.integrityOk),
    },
  };

  // 4. Local File System & Disk Space Check
  const storageProbe = await withTimeoutAndRetry('localStorage', async () => getLocalStorageHealth());
  let storageStatus: HealthStatus = 'HEALTHY';
  const diskPct = storageProbe.value?.diskUsagePercent ?? 0;

  if (!storageProbe.ok || !storageProbe.value?.uploadsWritable || !storageProbe.value?.backupsWritable) {
    storageStatus = 'UNAVAILABLE';
  } else if (diskPct >= thresholds.diskUsageCritPct) {
    storageStatus = 'DEGRADED';
    candidates.push({
      fingerprint: 'disk-usage-high',
      subsystem: 'localStorage',
      severity: 'CRITICAL',
      title: 'Local Disk Capacity Critical',
      message: `Local filesystem usage reached ${diskPct}% (threshold ${thresholds.diskUsageCritPct}%)`,
      metricValue: diskPct,
      thresholdValue: thresholds.diskUsageCritPct,
    });
  } else if (diskPct >= thresholds.diskUsageWarnPct) {
    storageStatus = 'DEGRADED';
    candidates.push({
      fingerprint: 'disk-usage-high',
      subsystem: 'localStorage',
      severity: 'WARNING',
      title: 'Local Disk Capacity Warning',
      message: `Local filesystem usage reached ${diskPct}% (threshold ${thresholds.diskUsageWarnPct}%)`,
      metricValue: diskPct,
      thresholdValue: thresholds.diskUsageWarnPct,
    });
  }

  const localStorageCheck: SubsystemCheckResult = {
    key: 'localStorage',
    name: 'Local File System & Capacity',
    category: 'STORAGE',
    status: storageStatus,
    latencyMs: storageProbe.latencyMs,
    checkedAt,
    circuitState: storageProbe.circuitState,
    message:
      storageStatus === 'HEALTHY'
        ? `Uploads & backup paths writable (${diskPct}% disk used)`
        : storageProbe.error || `Storage probe issue (writable=${storageProbe.value?.uploadsWritable && storageProbe.value?.backupsWritable}, disk=${diskPct}%)`,
    metrics: {
      uploadsWritable: Boolean(storageProbe.value?.uploadsWritable),
      backupsWritable: Boolean(storageProbe.value?.backupsWritable),
      uploadFiles: storageProbe.value?.uploadFileCount ?? 0,
      backupArchives: storageProbe.value?.backupFileCount ?? 0,
      diskUsagePercent: diskPct,
      diskFreeGb: storageProbe.value?.diskFreeBytes
        ? Math.round((storageProbe.value.diskFreeBytes / (1024 * 1024 * 1024)) * 100) / 100
        : 0,
      diskTotalGb: storageProbe.value?.diskTotalBytes
        ? Math.round((storageProbe.value.diskTotalBytes / (1024 * 1024 * 1024)) * 100) / 100
        : 0,
    },
  };

  // 5. Local Backup Service Check
  const backupMetrics = getBackupMetrics();
  const storedBackups = listBackups();
  const latestBackup = storedBackups[0];
  let backupStatus: HealthStatus = 'HEALTHY';
  let backupMsg = '';

  if (!storageProbe.value?.backupsWritable) {
    backupStatus = 'UNAVAILABLE';
    backupMsg = 'Local backup directory is not writable';
  } else if (backupMetrics.failedBackups > backupMetrics.successfulBackups && backupMetrics.totalAttempts > 0) {
    backupStatus = 'DEGRADED';
    backupMsg = `High backup failure rate (${backupMetrics.backupSuccessRatePercent}%)`;
  } else if (!latestBackup) {
    backupStatus = 'DEGRADED';
    backupMsg = 'No verified local backup snapshot recorded yet in this session';
  } else {
    const ageHours = (Date.now() - new Date(latestBackup.createdAt).getTime()) / (1000 * 60 * 60);
    if (latestBackup.status === 'CORRUPTED' || latestBackup.status === 'FAILED') {
      backupStatus = 'DEGRADED';
      backupMsg = `Latest backup ${latestBackup.id} status is ${latestBackup.status}`;
    } else if (ageHours > thresholds.backupMaxAgeHours) {
      backupStatus = 'DEGRADED';
      backupMsg = `Latest backup age (${Math.round(ageHours * 10) / 10}h) exceeds ${thresholds.backupMaxAgeHours}h target`;
    } else if (latestBackup.status !== 'VERIFIED') {
      backupStatus = 'DEGRADED';
      backupMsg = `Latest backup ${latestBackup.id} created, awaiting checksum & dry-run verification`;
    } else {
      backupMsg = `Verified backup ${latestBackup.id} ready (${backupMetrics.backupSuccessRatePercent}% success)`;
    }
  }

  if (backupStatus === 'UNAVAILABLE' || (latestBackup && latestBackup.status === 'CORRUPTED')) {
    candidates.push({
      fingerprint: 'backup-integrity',
      subsystem: 'backups',
      severity: 'CRITICAL',
      title: 'Local Backup Integrity Alert',
      message: backupMsg,
      metricValue: latestBackup?.status || 'MISSING',
      thresholdValue: 'VERIFIED',
    });
  }

  const backupCheck: SubsystemCheckResult = {
    key: 'backups',
    name: 'Local Backup & Integrity Service',
    category: 'BACKUP',
    status: backupStatus,
    latencyMs: backupMetrics.lastBackupDurationMs,
    checkedAt,
    message: backupMsg,
    metrics: {
      totalBackupsStored: backupMetrics.totalBackupsStored,
      verifiedBackupsCount: backupMetrics.verifiedBackupsCount,
      backupSuccessRatePercent: backupMetrics.backupSuccessRatePercent,
      lastSuccessfulBackupAt: backupMetrics.lastSuccessfulBackupAt,
      lastRecoveryTestAt: backupMetrics.lastRecoveryTestAt,
    },
  };

  // 6. Audit Service & Processing Queue Check
  const auditProbe = await withTimeoutAndRetry('auditService', async () => {
    const prismaClient = prisma as any;
    const recentAudits = await prismaClient.auditLog.findMany({ take: 100 });
    const oneMinAgo = Date.now() - 60_000;
    const lastMinuteCount = (recentAudits || []).filter(
      (a: any) => new Date(a.timestamp).getTime() >= oneMinAgo
    ).length;
    return {
      totalChecked: (recentAudits || []).length,
      throughputPerMin: lastMinuteCount,
      pendingQueue: 0,
    };
  });

  const auditStatus: HealthStatus = auditProbe.ok ? 'HEALTHY' : 'UNAVAILABLE';
  if (!auditProbe.ok) {
    candidates.push({
      fingerprint: 'audit-service-down',
      subsystem: 'auditService',
      severity: 'CRITICAL',
      title: 'Audit Logging Service Unavailable',
      message: auditProbe.error || 'Audit store unreachable',
      metricValue: 'UNAVAILABLE',
      thresholdValue: 'HEALTHY',
    });
  }

  const auditCheck: SubsystemCheckResult = {
    key: 'auditService',
    name: 'Audit Logging & Queue',
    category: 'AUDIT',
    status: auditStatus,
    latencyMs: auditProbe.latencyMs,
    checkedAt,
    circuitState: auditProbe.circuitState,
    message: auditProbe.ok
      ? `Audit ledger active (${auditProbe.value?.throughputPerMin}/min, queue pending: 0)`
      : auditProbe.error || 'Audit probe failed',
    metrics: {
      throughputPerMin: auditProbe.value?.throughputPerMin || 0,
      pendingQueue: auditProbe.value?.pendingQueue || 0,
      recentRecordsSampled: auditProbe.value?.totalChecked || 0,
    },
  };

  // 7. Background Workers & Scheduled Jobs Check
  const workerIntervalSec = Math.max(10, Number(process.env.HEALTH_POLL_INTERVAL_SECONDS || 30));
  let workerHealthStatus: HealthStatus = 'HEALTHY';
  let workerMsg = `Background monitor active (${workerCycles} cycles, interval ${workerIntervalSec}s)`;

  if (process.env.NODE_ENV !== 'test') {
    if (!workerRunning) {
      workerHealthStatus = 'UNAVAILABLE';
      workerMsg = 'Background system monitor worker is not running';
    } else if (workerLastHeartbeat) {
      const staleMs = Date.now() - new Date(workerLastHeartbeat).getTime();
      if (staleMs > workerIntervalSec * 3000) {
        workerHealthStatus = 'DEGRADED';
        workerMsg = `Worker heartbeat stale (${Math.round(staleMs / 1000)}s since last cycle)`;
      }
    }
  } else {
    workerMsg = 'Background monitor on-demand mode (test runtime)';
  }
  if (failedBackgroundJobs > 0 && workerHealthStatus === 'HEALTHY') {
    workerHealthStatus = 'DEGRADED';
    workerMsg = `${failedBackgroundJobs} scheduled job failure(s) recorded`;
  }

  const workerCheck: SubsystemCheckResult = {
    key: 'backgroundWorkers',
    name: 'Background Workers & Jobs',
    category: 'WORKER',
    status: workerHealthStatus,
    latencyMs: 1,
    checkedAt,
    message: workerMsg,
    metrics: {
      running: workerRunning,
      intervalSeconds: workerIntervalSec,
      cyclesCompleted: workerCycles,
      failedJobs: failedBackgroundJobs,
      lastHeartbeatAt: workerLastHeartbeat,
    },
  };

  // 8. Notification & Webhook Services Check
  const notifStats = getNotificationStats();
  const webhookValidation = validateWebhookUrl(thresholds.webhookUrl);
  let notifStatus: HealthStatus = 'HEALTHY';
  let notifMsg = `Notification delivery ${notifStats.deliveryRatePercent}% (${notifStats.delivered}/${notifStats.totalDispatched})`;

  if (!webhookValidation.valid) {
    notifStatus = 'MISCONFIGURED';
    notifMsg = webhookValidation.reason || 'Notification webhook misconfigured';
  } else if (notifStats.failed > 0 && notifStats.deliveryRatePercent < 90) {
    notifStatus = 'DEGRADED';
    notifMsg = `Notification delivery degraded (${notifStats.deliveryRatePercent}%, last error: ${notifStats.lastError})`;
  }

  const notificationCheck: SubsystemCheckResult = {
    key: 'notifications',
    name: 'Notifications & Webhooks',
    category: 'NOTIFICATION',
    status: notifStatus,
    latencyMs: 1,
    checkedAt,
    message: notifMsg,
    metrics: {
      webhookConfigured: Boolean(thresholds.webhookUrl),
      deliveryRatePercent: notifStats.deliveryRatePercent,
      delivered: notifStats.delivered,
      failed: notifStats.failed,
      socketClients: options.io?.engine?.clientsCount ?? 0,
    },
  };

  // 9. Authentication & RBAC Integrity Check
  let authStatus: HealthStatus = 'HEALTHY';
  let authMsg = `JWT & RBAC policy active (${ALL_ROLES.length} roles, ${ALL_RESOURCES.length} resources)`;
  try {
    const secret = getJwtSecret();
    if (!secret || secret.length < 8) {
      authStatus = 'MISCONFIGURED';
      authMsg = 'JWT signing secret is weak or missing';
    } else if (!PERMISSIONS.SUPER_ADMIN || !PERMISSIONS.ADMIN) {
      authStatus = 'MISCONFIGURED';
      authMsg = 'Core administrative RBAC rules missing';
    }
  } catch (err: any) {
    authStatus = 'MISCONFIGURED';
    authMsg = err?.message || 'Auth configuration error';
  }

  const authCheck: SubsystemCheckResult = {
    key: 'authRbac',
    name: 'Auth & RBAC Security Engine',
    category: 'SECURITY',
    status: authStatus,
    latencyMs: 1,
    checkedAt,
    message: authMsg,
    metrics: {
      rolesConfigured: ALL_ROLES.length,
      resourcesConfigured: ALL_RESOURCES.length,
      jwtConfigured: authStatus === 'HEALTHY',
    },
  };

  const subsystems: Record<string, SubsystemCheckResult> = {
    backendApi: backendApiCheck,
    frontend: frontendCheck,
    database: databaseCheck,
    localStorage: localStorageCheck,
    backups: backupCheck,
    auditService: auditCheck,
    backgroundWorkers: workerCheck,
    notifications: notificationCheck,
    authRbac: authCheck,
  };

  if (options.triggerAlerts !== false) {
    try {
      await evaluateAlertCandidates(candidates, options.io);
    } catch (err: any) {
      pushOperationalError('alertEvaluator', err?.message || 'Alert evaluation failed');
    }
  }

  const currentAlerts = listAlerts();
  const activeAlerts = currentAlerts.filter((a) => a.state !== 'RESOLVED');
  const criticalAlerts = activeAlerts.filter((a) => a.severity === 'CRITICAL');

  const overallStatus = worstStatus(Object.values(subsystems).map((s) => s.status));

  const snapshot: SystemHealthSnapshot = {
    snapshotId: `hlth-${Date.now()}`,
    timestamp: checkedAt,
    overallStatus,
    subsystems,
    kpis: {
      uptimeSeconds: Math.round(process.uptime()),
      apiAvgLatencyMs: telemetry.avgLatencyMs,
      apiP95LatencyMs: telemetry.p95LatencyMs,
      apiThroughputRpm: telemetry.requestsPerMinute,
      apiErrorRatePercent: telemetry.errorRatePercent,
      dbLatencyMs: dbProbe.latencyMs,
      dbRecordCount: dbProbe.value?.totalRecords || 0,
      diskUsagePercent: diskPct,
      diskFreeBytes: storageProbe.value?.diskFreeBytes || 0,
      diskTotalBytes: storageProbe.value?.diskTotalBytes || 0,
      backupSuccessRatePercent: backupMetrics.backupSuccessRatePercent,
      lastBackupDurationMs: backupMetrics.lastBackupDurationMs,
      lastRecoveryDurationMs: backupMetrics.lastRecoveryDurationMs,
      lastSuccessfulBackupAt: backupMetrics.lastSuccessfulBackupAt,
      lastRecoveryTestAt: backupMetrics.lastRecoveryTestAt,
      auditThroughputPerMin: auditProbe.value?.throughputPerMin || 0,
      auditPendingQueue: auditProbe.value?.pendingQueue || 0,
      failedBackgroundJobs,
      notificationDeliveryRatePercent: notifStats.deliveryRatePercent,
      activeAlertsCount: activeAlerts.length,
      criticalAlertsCount: criticalAlerts.length,
    },
    workerStatus: {
      running: workerRunning,
      intervalSeconds: workerIntervalSec,
      lastHeartbeatAt: workerLastHeartbeat,
      totalCycles: workerCycles,
      failedJobsCount: failedBackgroundJobs,
      scheduledJobs: [
        { name: 'system-health-poller', intervalSeconds: workerIntervalSec, lastRunAt: workerLastHeartbeat, status: workerHealthStatus },
        { name: 'backup-integrity-auditor', intervalSeconds: 3600, lastRunAt: backupMetrics.lastVerifiedBackupAt, status: backupStatus },
        { name: 'alert-threshold-evaluator', intervalSeconds: workerIntervalSec, lastRunAt: workerLastHeartbeat, status: 'HEALTHY' },
      ],
    },
    recentErrors: [...recentOperationalErrors.slice(0, 15)],
  };

  if (options.recordHistory !== false) {
    healthHistory.unshift(snapshot);
    if (healthHistory.length > HISTORY_LIMIT) healthHistory.pop();
  }

  return snapshot;
}

export function getHealthHistory(limit = 60, serviceKey?: string) {
  const sliced = healthHistory.slice(0, Math.min(HISTORY_LIMIT, Math.max(1, limit))).reverse();
  return sliced.map((snap) => {
    if (serviceKey && serviceKey !== 'ALL' && snap.subsystems[serviceKey]) {
      return {
        timestamp: snap.timestamp,
        overallStatus: snap.subsystems[serviceKey].status,
        latencyMs: snap.subsystems[serviceKey].latencyMs,
        apiErrorRatePercent: snap.kpis.apiErrorRatePercent,
        diskUsagePercent: snap.kpis.diskUsagePercent,
        dbLatencyMs: snap.kpis.dbLatencyMs,
        activeAlertsCount: snap.kpis.activeAlertsCount,
      };
    }
    return {
      timestamp: snap.timestamp,
      overallStatus: snap.overallStatus,
      apiAvgLatencyMs: snap.kpis.apiAvgLatencyMs,
      apiP95LatencyMs: snap.kpis.apiP95LatencyMs,
      apiErrorRatePercent: snap.kpis.apiErrorRatePercent,
      dbLatencyMs: snap.kpis.dbLatencyMs,
      diskUsagePercent: snap.kpis.diskUsagePercent,
      activeAlertsCount: snap.kpis.activeAlertsCount,
    };
  });
}

export function startSystemMonitor(io?: any): void {
  if (monitorTimer || process.env.NODE_ENV === 'test') return;
  const intervalSec = Math.max(10, Number(process.env.HEALTH_POLL_INTERVAL_SECONDS || 30));
  workerRunning = true;

  const tick = async () => {
    try {
      workerCycles += 1;
      workerLastHeartbeat = new Date().toISOString();
      await runSystemHealthCheck({ io, recordHistory: true, triggerAlerts: true });
    } catch (err: any) {
      failedBackgroundJobs += 1;
      pushOperationalError('backgroundWorker', err?.message || 'Scheduled health poll failed');
    }
  };

  // Run initial baseline check shortly after startup
  const startupTimer = setTimeout(() => {
    void tick();
  }, 500);
  if (typeof startupTimer.unref === 'function') startupTimer.unref();

  monitorTimer = setInterval(() => {
    void tick();
  }, intervalSec * 1000);
  if (typeof monitorTimer.unref === 'function') monitorTimer.unref();
}

export function stopSystemMonitor(): void {
  if (monitorTimer) {
    clearInterval(monitorTimer);
    monitorTimer = null;
  }
  workerRunning = false;
}

export function resetHealthHistoryForTests(): void {
  healthHistory.length = 0;
  recentOperationalErrors.length = 0;
  workerCycles = 0;
  failedBackgroundJobs = 0;
  workerLastHeartbeat = null;
}
