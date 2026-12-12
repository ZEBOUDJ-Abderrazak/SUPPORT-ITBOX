import { Router, Response } from 'express';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';
import {
  getHealthHistory,
  runSystemHealthCheck,
} from '../services/systemHealthService';
import {
  acknowledgeAlert,
  getThresholds,
  listAlerts,
  resolveAlert,
  updateThresholds,
} from '../services/alertingService';
import {
  approveProductionRollback,
  createLocalBackup,
  getBackupMetrics,
  listBackups,
  listRehearsals,
  listRollbackRequests,
  REHEARSAL_SCENARIOS,
  RehearsalScenarioId,
  requestProductionRollback,
  runRollbackRehearsal,
  verifyBackupIntegrity,
} from '../services/backupRecoveryService';
import { getLocalStorageHealth } from '../utils/localStorage';

const router = Router();

router.use(authenticate);

function csvEscape(val: any): string {
  let str = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function requireAdminMutation(req: AuthenticatedRequest, res: Response, action: Action): boolean {
  const role = req.user?.role;
  if (role !== Role.SUPER_ADMIN && role !== Role.ADMIN) {
    auditDenial(req.user, Resource.SETTINGS, action, req, null, 'Administrator privilege required for monitoring/recovery mutation');
    res.status(403).json({ error: 'FORBIDDEN: Only ADMIN or SUPER_ADMIN may execute monitoring or recovery actions' });
    return false;
  }
  return true;
}

// GET /api/system-health — Overview status + key operational metrics
router.get('/', authorize(Resource.SETTINGS, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const io = req.app.get('io');
    const snapshot = await runSystemHealthCheck({ io, recordHistory: false, triggerAlerts: true });
    const backupMetrics = getBackupMetrics();
    res.json({
      snapshotId: snapshot.snapshotId,
      timestamp: snapshot.timestamp,
      overallStatus: snapshot.overallStatus,
      kpis: snapshot.kpis,
      lastSuccessfulBackupAt: backupMetrics.lastSuccessfulBackupAt,
      lastRecoveryTestAt: backupMetrics.lastRecoveryTestAt,
      subsystemsSummary: Object.values(snapshot.subsystems).map((s) => ({
        key: s.key,
        name: s.name,
        category: s.category,
        status: s.status,
        latencyMs: s.latencyMs,
        message: s.message,
      })),
    });
  } catch (err: any) {
    res.status(503).json({
      overallStatus: 'UNAVAILABLE',
      error: 'System health check execution failed',
    });
  }
});

// GET /api/system-health/details — Full subsystem breakdown, alerts, backups, workers & thresholds
router.get('/details', authorize(Resource.SETTINGS, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const io = req.app.get('io');
    const snapshot = await runSystemHealthCheck({ io, recordHistory: false, triggerAlerts: true });
    const serviceFilter = typeof req.query.service === 'string' ? req.query.service : 'ALL';

    const subsystemsList = Object.values(snapshot.subsystems).filter((s) =>
      serviceFilter === 'ALL' ? true : s.key === serviceFilter
    );

    res.json({
      snapshotId: snapshot.snapshotId,
      timestamp: snapshot.timestamp,
      overallStatus: snapshot.overallStatus,
      kpis: snapshot.kpis,
      subsystems: subsystemsList,
      subsystemsMap: snapshot.subsystems,
      workerStatus: snapshot.workerStatus,
      storageProbe: getLocalStorageHealth(),
      backupMetrics: getBackupMetrics(),
      thresholds: getThresholds(),
      alerts: listAlerts(),
      scenarios: REHEARSAL_SCENARIOS,
      recentErrors: snapshot.recentErrors,
    });
  } catch (err: any) {
    res.status(503).json({
      overallStatus: 'UNAVAILABLE',
      error: 'Failed to collect detailed system health metrics',
    });
  }
});

// GET /api/system-health/history — Historical health time-series
router.get('/history', authorize(Resource.SETTINGS, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = Math.min(288, Math.max(1, Number(req.query.limit || 60)));
    const service = typeof req.query.service === 'string' ? req.query.service : 'ALL';
    const io = req.app.get('io');
    if (getHealthHistory(1).length === 0) {
      await runSystemHealthCheck({ io, recordHistory: true, triggerAlerts: false });
    }
    res.json({
      service,
      count: getHealthHistory(limit, service).length,
      points: getHealthHistory(limit, service),
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve system health history' });
  }
});

// POST /api/system-health/run-diagnostics — On-demand live diagnostic collection
router.post('/run-diagnostics', authorize(Resource.SETTINGS, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  if (!requireAdminMutation(req, res, Action.UPDATE)) return;
  try {
    const io = req.app.get('io');
    const snapshot = await runSystemHealthCheck({ io, recordHistory: true, triggerAlerts: true });
    auditSuccess(req.user, Resource.SETTINGS, Action.UPDATE, req, 'run-diagnostics');
    res.json(snapshot);
  } catch (err: any) {
    res.status(503).json({
      overallStatus: 'UNAVAILABLE',
      error: 'Diagnostic run failed',
    });
  }
});

// Alerts endpoints
router.get('/alerts', authorize(Resource.SETTINGS, Action.READ), (req: AuthenticatedRequest, res: Response) => {
  const state = typeof req.query.state === 'string' ? req.query.state : 'ALL';
  res.json(listAlerts(state));
});

router.post('/alerts/:id/acknowledge', authorize(Resource.SETTINGS, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  if (!requireAdminMutation(req, res, Action.UPDATE)) return;
  const alert = await acknowledgeAlert(req.params.id, req.user, req.body?.note);
  if (!alert) return res.status(404).json({ error: 'Alert not found' });
  auditSuccess(req.user, Resource.SETTINGS, Action.UPDATE, req, alert.id);
  res.json(alert);
});

router.post('/alerts/:id/resolve', authorize(Resource.SETTINGS, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  if (!requireAdminMutation(req, res, Action.UPDATE)) return;
  const alert = await resolveAlert(req.params.id, req.user, req.body?.note);
  if (!alert) return res.status(404).json({ error: 'Alert not found' });
  auditSuccess(req.user, Resource.SETTINGS, Action.UPDATE, req, alert.id);
  res.json(alert);
});

router.put('/thresholds', authorize(Resource.SETTINGS, Action.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  if (!requireAdminMutation(req, res, Action.UPDATE)) return;
  try {
    const updated = updateThresholds(req.body || {});
    auditSuccess(req.user, Resource.SETTINGS, Action.UPDATE, req, 'monitoring-thresholds');
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Invalid threshold update' });
  }
});

// Backups & verification endpoints (local filesystem only)
router.get('/backups', authorize(Resource.SETTINGS, Action.READ), (_req: AuthenticatedRequest, res: Response) => {
  res.json({
    metrics: getBackupMetrics(),
    backups: listBackups(),
  });
});

router.post('/backups', authorize(Resource.SETTINGS, Action.CREATE), async (req: AuthenticatedRequest, res: Response) => {
  if (!requireAdminMutation(req, res, Action.CREATE)) return;
  try {
    const backup = await createLocalBackup(req.user);
    auditSuccess(req.user, Resource.SETTINGS, Action.CREATE, req, backup.id);
    res.status(201).json(backup);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Backup creation failed' });
  }
});

router.post('/backups/:id/verify', authorize(Resource.SETTINGS, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  if (!requireAdminMutation(req, res, Action.UPDATE)) return;
  try {
    const verified = await verifyBackupIntegrity(req.params.id, req.user);
    auditSuccess(req.user, Resource.SETTINGS, Action.UPDATE, req, verified.id);
    res.json(verified);
  } catch (err: any) {
    res.status(404).json({ error: err?.message || 'Backup verification failed' });
  }
});

// Rollback Rehearsal & Production Approval Gate
router.get('/rehearsals', authorize(Resource.SETTINGS, Action.READ), (_req: AuthenticatedRequest, res: Response) => {
  res.json({
    scenarios: REHEARSAL_SCENARIOS,
    rehearsals: listRehearsals(),
    rollbackRequests: listRollbackRequests(),
  });
});

router.post('/rehearsals/run', authorize(Resource.SETTINGS, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  if (!requireAdminMutation(req, res, Action.UPDATE)) return;
  try {
    const { scenarioId, environment } = req.body || {};
    if (!scenarioId) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: scenarioId is required' });
    }
    const io = req.app.get('io');
    const report = await runRollbackRehearsal({
      scenarioId: scenarioId as RehearsalScenarioId,
      environment: environment || 'sandbox',
      actor: req.user,
      captureHealthSnapshot: () => runSystemHealthCheck({ io, recordHistory: false, triggerAlerts: false }),
    });
    auditSuccess(req.user, Resource.SETTINGS, Action.UPDATE, req, report.id);
    res.status(201).json(report);
  } catch (err: any) {
    const msg = err?.message || 'Rehearsal execution failed';
    if (msg.startsWith('SAFETY_GUARD_BLOCKED')) {
      auditDenial(req.user, Resource.SETTINGS, Action.UPDATE, req, 'production-simulation', msg);
      return res.status(403).json({ error: msg });
    }
    return res.status(400).json({ error: msg });
  }
});

router.post('/rollback/request', authorize(Resource.SETTINGS, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  if (!requireAdminMutation(req, res, Action.UPDATE)) return;
  try {
    const { targetBackupId, reason, targetEnvironment } = req.body || {};
    const requestRecord = await requestProductionRollback(req.user, {
      targetBackupId,
      reason,
      targetEnvironment,
    });
    auditSuccess(req.user, Resource.SETTINGS, Action.UPDATE, req, requestRecord.id);
    res.status(201).json(requestRecord);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Rollback request invalid' });
  }
});

router.post('/rollback/:id/approve', authorize(Resource.SETTINGS, Action.APPROVE), async (req: AuthenticatedRequest, res: Response) => {
  if (!requireAdminMutation(req, res, Action.APPROVE)) return;
  try {
    const { confirmationPhrase, approve = true, notes } = req.body || {};
    const result = await approveProductionRollback(req.user, req.params.id, {
      confirmationPhrase,
      approve: Boolean(approve),
      notes,
    });
    auditSuccess(req.user, Resource.SETTINGS, Action.APPROVE, req, result.id);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Rollback approval failed' });
  }
});

// Export report in CSV or JSON
router.get('/export', authorize(Resource.SETTINGS, Action.EXPORT), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const format = String(req.query.format || 'json').toLowerCase();
    const io = req.app.get('io');
    const snapshot = await runSystemHealthCheck({ io, recordHistory: false, triggerAlerts: false });
    const rehearsals = listRehearsals();
    const backups = listBackups();
    const alerts = listAlerts();

    auditSuccess(req.user, Resource.SETTINGS, Action.EXPORT, req, `export-${format}`);

    if (format === 'csv') {
      const header = ['Section', 'Identifier', 'Status', 'LatencyMs', 'Details', 'Timestamp'].join(',');
      const subRows = Object.values(snapshot.subsystems).map((s) =>
        [
          csvEscape('SUBSYSTEM'),
          csvEscape(s.name),
          csvEscape(s.status),
          csvEscape(s.latencyMs),
          csvEscape(s.message),
          csvEscape(s.checkedAt),
        ].join(',')
      );
      const alertRows = alerts.map((a) =>
        [
          csvEscape('ALERT'),
          csvEscape(`${a.severity}:${a.title}`),
          csvEscape(a.state),
          csvEscape(a.metricValue),
          csvEscape(a.message),
          csvEscape(a.lastTriggeredAt),
        ].join(',')
      );
      const rehRows = rehearsals.map((r) =>
        [
          csvEscape('REHEARSAL'),
          csvEscape(r.scenarioName),
          csvEscape(r.status),
          csvEscape(r.rtoMs),
          csvEscape(r.summary),
          csvEscape(r.completedAt),
        ].join(',')
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="itbox-system-health-report.csv"');
      return res.send([header, ...subRows, ...alertRows, ...rehRows].join('\n'));
    }

    res.setHeader('Content-Disposition', 'attachment; filename="itbox-system-health-report.json"');
    return res.json({
      exportedAt: new Date().toISOString(),
      snapshot,
      alerts,
      backups,
      rehearsals,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to export system health report' });
  }
});

export default router;
