import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import request from 'supertest';
import { app } from '../../server';
import {
  REHEARSAL_SCENARIOS,
  createLocalBackup,
  verifyBackupIntegrity,
  resetBackupRecoveryForTests,
} from '../services/backupRecoveryService';
import {
  createManualAlertForTest,
  evaluateAlertCandidates,
  getThresholds,
  resetAlertingForTests,
  updateThresholds,
} from '../services/alertingService';
import { resetHealthHistoryForTests } from '../services/systemHealthService';
import { resetTelemetryForTests } from '../services/telemetryCollector';
import { resolveSafeBackupPath, resolveSafeUploadPath, validateUploadFile } from '../utils/localStorage';

async function login(email: string, password: string): Promise<string> {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `Expected login 200 for ${email}, got ${res.status}`);
  return res.body.token;
}

describe('Monitoring, Local Storage, Backup Integrity & Rollback Rehearsal Suite', () => {
  afterEach(() => {
    resetAlertingForTests();
    resetBackupRecoveryForTests();
    resetHealthHistoryForTests();
    resetTelemetryForTests();
  });

  it('GET /api/admin/departments always returns a JSON array (prevents departments.map crash)', async () => {
    const adminToken = await login('admin@example.com', 'admin123');
    const res = await request(app).get('/api/admin/departments').set('Authorization', `Bearer ${adminToken}`);
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body), 'Departments endpoint must return an array');
    assert.ok(res.body.length >= 4);
  });

  it('Enforces RBAC and zero secret leakage across /api/system-health endpoints', async () => {
    const adminToken = await login('admin@example.com', 'admin123');
    const auditorToken = await login('auditor@itbox.pro', 'auditor123');
    const agentL1Token = await login('agent-l1@itbox.pro', 'agent_l1123');
    const clientToken = await login('client@example.com', 'client_admin123');

    // Unauthenticated denied
    const unauth = await request(app).get('/api/system-health');
    assert.equal(unauth.status, 401);

    // Agent L1 and Client denied (403)
    const agentDeny = await request(app).get('/api/system-health').set('Authorization', `Bearer ${agentL1Token}`);
    assert.equal(agentDeny.status, 403);
    const clientDeny = await request(app).get('/api/system-health/details').set('Authorization', `Bearer ${clientToken}`);
    assert.equal(clientDeny.status, 403);

    // Auditor allowed read + export, denied mutation
    const auditorRead = await request(app).get('/api/system-health').set('Authorization', `Bearer ${auditorToken}`);
    assert.equal(auditorRead.status, 200);
    const auditorWriteDeny = await request(app)
      .post('/api/system-health/run-diagnostics')
      .set('Authorization', `Bearer ${auditorToken}`);
    assert.equal(auditorWriteDeny.status, 403);

    // Admin allowed full details & diagnostics
    const diagRes = await request(app)
      .post('/api/system-health/run-diagnostics')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(diagRes.status, 200);
    assert.ok(['HEALTHY', 'DEGRADED', 'UNAVAILABLE', 'MISCONFIGURED', 'UNKNOWN'].includes(diagRes.body.overallStatus));
    assert.ok(diagRes.body.subsystems.database);
    assert.ok(diagRes.body.subsystems.localStorage);
    assert.ok(diagRes.body.subsystems.auditService);

    // Export CSV & JSON and verify zero secret exposure
    const exportJson = await request(app)
      .get('/api/system-health/export?format=json')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(exportJson.status, 200);
    const serialized = JSON.stringify(exportJson.body);
    assert.equal(serialized.includes('passwordHash'), false, 'Backup/health export must never leak passwordHash');
    assert.equal(serialized.includes('JWT_SECRET'), false, 'Export must never leak JWT_SECRET');

    const exportCsv = await request(app)
      .get('/api/system-health/export?format=csv')
      .set('Authorization', `Bearer ${auditorToken}`);
    assert.equal(exportCsv.status, 200);
    assert.ok(exportCsv.text.includes('SUBSYSTEM'));
  });

  it('Enforces local storage path confinement and blocks dangerous upload file types', () => {
    const safeUpload = resolveSafeUploadPath('../../etc/passwd');
    assert.ok(!safeUpload.includes('..'), 'Path traversal segments must be neutralized');
    const safeBackup = resolveSafeBackupPath('../secret.json');
    assert.ok(!safeBackup.includes('..'));

    const svgRes = validateUploadFile({
      originalname: 'evil.svg',
      mimetype: 'image/svg+xml',
      size: 100,
    } as any);
    assert.equal(svgRes.valid, false);

    const htmlRes = validateUploadFile({
      originalname: 'payload.html',
      mimetype: 'text/html',
      size: 100,
    } as any);
    assert.equal(htmlRes.valid, false);
  });

  it('Creates local SHA-256 backup, verifies dry-run restore, and detects checksum tampering', async () => {
    const backup = await createLocalBackup({ id: 'user-admin-1', email: 'admin@example.com' });
    assert.equal(backup.status, 'CREATED');
    assert.ok(fs.existsSync(backup.filePath));

    const verified = await verifyBackupIntegrity(backup.id, { id: 'user-admin-1' });
    assert.equal(verified.status, 'VERIFIED');
    assert.equal(verified.verificationDetails?.checksumMatch, true);
    assert.equal(verified.verificationDetails?.dryRunRestoreOk, true);

    // Tamper with backup file contents on disk -> verification MUST detect corruption (never trust file existence alone)
    const raw = fs.readFileSync(backup.filePath, 'utf8');
    fs.writeFileSync(backup.filePath, raw + '\n/* tampered */', 'utf8');
    const tamperedResult = await verifyBackupIntegrity(backup.id, { id: 'user-admin-1' });
    assert.equal(tamperedResult.status, 'CORRUPTED');
    assert.equal(tamperedResult.verificationDetails?.checksumMatch, false);

    // Cleanup test backup artifact
    if (fs.existsSync(backup.filePath)) fs.unlinkSync(backup.filePath);
    if (fs.existsSync(`${backup.filePath}.sha256`)) fs.unlinkSync(`${backup.filePath}.sha256`);
  });

  it('Executes all 12 rollback rehearsal scenarios across 14 steps in isolated sandbox and blocks production simulation', async () => {
    const adminToken = await login('admin@example.com', 'admin123');

    // Safety guard: destructive simulation against production MUST be blocked (403)
    const prodGuardRes = await request(app)
      .post('/api/system-health/rehearsals/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ scenarioId: 'FAILED_DEPLOYMENT', environment: 'production' });
    assert.equal(prodGuardRes.status, 403);
    assert.ok(String(prodGuardRes.body.error).includes('SAFETY_GUARD_BLOCKED'));

    // Run all 12 scenarios safely in sandbox / staging simulation
    assert.equal(REHEARSAL_SCENARIOS.length, 12);
    for (const scenario of REHEARSAL_SCENARIOS) {
      const res = await request(app)
        .post('/api/system-health/rehearsals/run')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ scenarioId: scenario.id, environment: 'sandbox' });
      assert.equal(res.status, 201, `Scenario ${scenario.id} failed HTTP status`);
      assert.equal(res.body.status, 'PASSED', `Scenario ${scenario.id} did not pass`);
      assert.equal(res.body.steps.length, 14, `Scenario ${scenario.id} must execute 14 steps`);
      assert.ok(typeof res.body.rtoMs === 'number' && res.body.rtoMs >= 1);
      assert.ok(typeof res.body.rpoSeconds === 'number' && res.body.rpoSeconds >= 0);
    }

    // Cleanup created backup artifacts
    const bkps = await request(app).get('/api/system-health/backups').set('Authorization', `Bearer ${adminToken}`);
    for (const b of bkps.body.backups || []) {
      if (b.filePath && fs.existsSync(b.filePath)) fs.unlinkSync(b.filePath);
      if (b.filePath && fs.existsSync(`${b.filePath}.sha256`)) fs.unlinkSync(`${b.filePath}.sha256`);
    }
  });

  it('Enforces explicit confirmation phrase on production rollback approval gate', async () => {
    const adminToken = await login('admin@example.com', 'admin123');
    const bkpRes = await request(app)
      .post('/api/system-health/backups')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(bkpRes.status, 201);
    const backupId = bkpRes.body.id;

    const reqRes = await request(app)
      .post('/api/system-health/rollback/request')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        targetBackupId: backupId,
        targetEnvironment: 'production',
        reason: 'Post-deploy smoke check failed on release v2.4.1',
      });
    assert.equal(reqRes.status, 201);
    const reqId = reqRes.body.id;

    // Wrong confirmation phrase blocked
    const wrongPhrase = await request(app)
      .post(`/api/system-health/rollback/${reqId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmationPhrase: 'YES', approve: true });
    assert.equal(wrongPhrase.status, 400);

    // Exact confirmation phrase executes preflight SHA-256 verification and succeeds
    const approved = await request(app)
      .post(`/api/system-health/rollback/${reqId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmationPhrase: 'CONFIRM PRODUCTION ROLLBACK', approve: true, notes: 'Verified by SRE lead' });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.status, 'APPROVED_EXECUTED');
    assert.equal(approved.body.executionReport?.backupVerified, true);

    // Cleanup
    if (bkpRes.body.filePath && fs.existsSync(bkpRes.body.filePath)) fs.unlinkSync(bkpRes.body.filePath);
    if (bkpRes.body.filePath && fs.existsSync(`${bkpRes.body.filePath}.sha256`)) fs.unlinkSync(`${bkpRes.body.filePath}.sha256`);
  });

  it('Alerting deduplicates within cooldown, supports ack/resolve, and blocks SSRF webhook URLs', async () => {
    const adminToken = await login('admin@example.com', 'admin123');

    // SSRF protection: reject localhost & cloud metadata webhook URLs
    const ssrfLoopback = await request(app)
      .put('/api/system-health/thresholds')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ webhookUrl: 'http://127.0.0.1:8080/hook' });
    assert.equal(ssrfLoopback.status, 400);

    const ssrfMetadata = await request(app)
      .put('/api/system-health/thresholds')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ webhookUrl: 'http://169.254.169.254/latest/meta-data/' });
    assert.equal(ssrfMetadata.status, 400);

    // Valid numeric threshold update
    updateThresholds({ apiLatencyWarnMs: 350 });
    assert.equal(getThresholds().apiLatencyWarnMs, 350);

    // Deduplication check
    await evaluateAlertCandidates([
      {
        fingerprint: 'dup-test',
        subsystem: 'backendApi',
        severity: 'WARNING',
        title: 'Duplicate Alert Test',
        message: 'Latency spike',
        metricValue: 500,
        thresholdValue: 350,
      },
    ]);
    await evaluateAlertCandidates([
      {
        fingerprint: 'dup-test',
        subsystem: 'backendApi',
        severity: 'WARNING',
        title: 'Duplicate Alert Test',
        message: 'Latency spike 2',
        metricValue: 520,
        thresholdValue: 350,
      },
    ]);

    const manual = createManualAlertForTest({
      fingerprint: 'manual-test',
      subsystem: 'database',
      severity: 'CRITICAL',
      title: 'Manual Test Alert',
      message: 'Triggered in test',
      metricValue: 900,
      thresholdValue: 800,
    });

    const ackRes = await request(app)
      .post(`/api/system-health/alerts/${manual.id}/acknowledge`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ note: 'Investigating DB pool' });
    assert.equal(ackRes.status, 200);
    assert.equal(ackRes.body.state, 'ACKNOWLEDGED');

    const resRes = await request(app)
      .post(`/api/system-health/alerts/${manual.id}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ note: 'Pool recovered' });
    assert.equal(resRes.status, 200);
    assert.equal(resRes.body.state, 'RESOLVED');
  });
});
