import crypto from 'crypto';
import net from 'net';
import { prisma } from '../utils/prisma';

export type AlertSeverity = 'CRITICAL' | 'WARNING' | 'INFO';
export type AlertState = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | 'ESCALATED';

export interface MonitoringThresholds {
  apiLatencyWarnMs: number;
  apiLatencyCritMs: number;
  errorRateWarnPct: number;
  errorRateCritPct: number;
  diskUsageWarnPct: number;
  diskUsageCritPct: number;
  dbLatencyWarnMs: number;
  dbLatencyCritMs: number;
  backupMaxAgeHours: number;
  auditQueueWarnCount: number;
  alertCooldownSeconds: number;
  escalationMinutes: number;
  webhookUrl: string;
  notificationEmail: string;
}

export interface SystemAlert {
  id: string;
  fingerprint: string;
  subsystem: string;
  severity: AlertSeverity;
  state: AlertState;
  title: string;
  message: string;
  metricValue: number | string;
  thresholdValue: number | string;
  occurrences: number;
  firstTriggeredAt: string;
  lastTriggeredAt: string;
  cooldownUntil: string;
  acknowledgedBy?: string | null;
  acknowledgedAt?: string | null;
  acknowledgementNote?: string | null;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
  escalatedAt?: string | null;
  notificationSent: boolean;
}

export interface NotificationDeliveryStats {
  totalDispatched: number;
  delivered: number;
  failed: number;
  deliveryRatePercent: number;
  lastAttemptAt: string | null;
  lastError: string | null;
}

const DEFAULT_THRESHOLDS: MonitoringThresholds = {
  apiLatencyWarnMs: Number(process.env.MONITOR_API_LATENCY_WARN_MS || 400),
  apiLatencyCritMs: Number(process.env.MONITOR_API_LATENCY_CRIT_MS || 1200),
  errorRateWarnPct: Number(process.env.MONITOR_ERROR_RATE_WARN_PCT || 2),
  errorRateCritPct: Number(process.env.MONITOR_ERROR_RATE_CRIT_PCT || 5),
  diskUsageWarnPct: Number(process.env.MONITOR_DISK_WARN_PCT || 80),
  diskUsageCritPct: Number(process.env.MONITOR_DISK_CRIT_PCT || 92),
  dbLatencyWarnMs: Number(process.env.MONITOR_DB_LATENCY_WARN_MS || 200),
  dbLatencyCritMs: Number(process.env.MONITOR_DB_LATENCY_CRIT_MS || 800),
  backupMaxAgeHours: Number(process.env.BACKUP_MAX_AGE_HOURS || 24),
  auditQueueWarnCount: Number(process.env.AUDIT_QUEUE_WARN_COUNT || 25),
  alertCooldownSeconds: Number(process.env.ALERT_COOLDOWN_SECONDS || 300),
  escalationMinutes: Number(process.env.ALERT_ESCALATION_MINUTES || 15),
  webhookUrl: process.env.MONITOR_WEBHOOK_URL || '',
  notificationEmail: process.env.MONITOR_NOTIFICATION_EMAIL || 'sre-alerts@itbox.local',
};

let activeThresholds: MonitoringThresholds = { ...DEFAULT_THRESHOLDS };
const alertsStore: SystemAlert[] = [];
const notificationStats: NotificationDeliveryStats = {
  totalDispatched: 0,
  delivered: 0,
  failed: 0,
  deliveryRatePercent: 100,
  lastAttemptAt: null,
  lastError: null,
};

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '::1' ||
    lower === '[::1]' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 127) return true;
    if (parts[0] === 10) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 0) return true;
  }
  if (net.isIPv6(lower)) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

export function validateWebhookUrl(rawUrl: string): { valid: boolean; reason?: string } {
  if (!rawUrl || !rawUrl.trim()) return { valid: true }; // empty means disabled
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, reason: 'Webhook URL must use http or https protocol' };
    }
    if (isPrivateOrLoopbackHost(parsed.hostname)) {
      return { valid: false, reason: 'Webhook target host is a restricted private or loopback address' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Webhook URL format is invalid' };
  }
}

export function getThresholds(): MonitoringThresholds {
  return { ...activeThresholds };
}

export function updateThresholds(patch: Partial<MonitoringThresholds>): MonitoringThresholds {
  if (patch.webhookUrl !== undefined) {
    const check = validateWebhookUrl(patch.webhookUrl);
    if (!check.valid) {
      throw new Error(check.reason || 'Invalid webhook URL');
    }
  }

  const numericKeys: Array<keyof MonitoringThresholds> = [
    'apiLatencyWarnMs',
    'apiLatencyCritMs',
    'errorRateWarnPct',
    'errorRateCritPct',
    'diskUsageWarnPct',
    'diskUsageCritPct',
    'dbLatencyWarnMs',
    'dbLatencyCritMs',
    'backupMaxAgeHours',
    'auditQueueWarnCount',
    'alertCooldownSeconds',
    'escalationMinutes',
  ];

  const updated: MonitoringThresholds = { ...activeThresholds };
  for (const k of numericKeys) {
    if (patch[k] !== undefined) {
      const val = Number(patch[k]);
      if (!Number.isFinite(val) || val < 0) {
        throw new Error(`Invalid numeric threshold for ${String(k)}`);
      }
      (updated as any)[k] = val;
    }
  }
  if (patch.webhookUrl !== undefined) updated.webhookUrl = String(patch.webhookUrl).trim();
  if (patch.notificationEmail !== undefined) updated.notificationEmail = String(patch.notificationEmail).trim();

  activeThresholds = updated;
  return getThresholds();
}

async function dispatchAlertNotification(alert: SystemAlert): Promise<void> {
  notificationStats.totalDispatched += 1;
  notificationStats.lastAttemptAt = new Date().toISOString();

  if (activeThresholds.webhookUrl) {
    const check = validateWebhookUrl(activeThresholds.webhookUrl);
    if (!check.valid) {
      notificationStats.failed += 1;
      notificationStats.lastError = check.reason || 'Blocked webhook target';
      recalcRate();
      return;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(activeThresholds.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertId: alert.id,
          severity: alert.severity,
          subsystem: alert.subsystem,
          title: alert.title,
          message: alert.message,
          triggeredAt: alert.lastTriggeredAt,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) {
        throw new Error(`Webhook responded with HTTP ${res.status}`);
      }
      notificationStats.delivered += 1;
      alert.notificationSent = true;
    } catch (err: any) {
      notificationStats.failed += 1;
      notificationStats.lastError = err?.message || 'Webhook dispatch failed';
    }
  } else {
    // Recorded to internal audit / operations channel
    notificationStats.delivered += 1;
    alert.notificationSent = true;
  }
  recalcRate();
}

function recalcRate() {
  if (notificationStats.totalDispatched === 0) {
    notificationStats.deliveryRatePercent = 100;
  } else {
    notificationStats.deliveryRatePercent =
      Math.round((notificationStats.delivered / notificationStats.totalDispatched) * 1000) / 10;
  }
}

export function getNotificationStats(): NotificationDeliveryStats {
  return { ...notificationStats };
}

export interface AlertCandidate {
  fingerprint: string;
  subsystem: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  metricValue: number | string;
  thresholdValue: number | string;
}

export async function evaluateAlertCandidates(candidates: AlertCandidate[], io?: any): Promise<SystemAlert[]> {
  const now = Date.now();
  const cooldownMs = activeThresholds.alertCooldownSeconds * 1000;
  const escalationMs = activeThresholds.escalationMinutes * 60 * 1000;
  const activeFingerprints = new Set(candidates.map((c) => c.fingerprint));
  const newlyTriggered: SystemAlert[] = [];

  for (const candidate of candidates) {
    const existing = alertsStore.find(
      (a) => a.fingerprint === candidate.fingerprint && a.state !== 'RESOLVED'
    );

    if (existing) {
      existing.occurrences += 1;
      existing.metricValue = candidate.metricValue;
      existing.thresholdValue = candidate.thresholdValue;
      existing.lastTriggeredAt = new Date(now).toISOString();
      if (candidate.severity === 'CRITICAL' && existing.severity !== 'CRITICAL') {
        existing.severity = 'CRITICAL';
      }

      // Escalation rule: active unacknowledged alert beyond escalation window
      const ageMs = now - new Date(existing.firstTriggeredAt).getTime();
      if (existing.state === 'ACTIVE' && ageMs >= escalationMs) {
        existing.state = 'ESCALATED';
        existing.escalatedAt = new Date(now).toISOString();
      }

      // Cooldown deduplication for re-notification
      if (now >= new Date(existing.cooldownUntil).getTime()) {
        existing.cooldownUntil = new Date(now + cooldownMs).toISOString();
        await dispatchAlertNotification(existing);
      }
    } else {
      const created: SystemAlert = {
        id: `alt-${crypto.randomUUID().slice(0, 8)}`,
        fingerprint: candidate.fingerprint,
        subsystem: candidate.subsystem,
        severity: candidate.severity,
        state: 'ACTIVE',
        title: candidate.title,
        message: candidate.message,
        metricValue: candidate.metricValue,
        thresholdValue: candidate.thresholdValue,
        occurrences: 1,
        firstTriggeredAt: new Date(now).toISOString(),
        lastTriggeredAt: new Date(now).toISOString(),
        cooldownUntil: new Date(now + cooldownMs).toISOString(),
        notificationSent: false,
      };
      alertsStore.unshift(created);
      if (alertsStore.length > 200) alertsStore.pop();
      await dispatchAlertNotification(created);
      newlyTriggered.push(created);

      await (prisma as any).auditLog.create({
        data: {
          ticketId: 0,
          action: 'SYSTEM_ALERT_TRIGGERED',
          oldValue: null,
          newValue: JSON.stringify({
            alertId: created.id,
            subsystem: created.subsystem,
            severity: created.severity,
            title: created.title,
          }),
          performedBy: 'system-monitor',
        },
      }).catch(() => {});

      if (io) {
        io.to('staff:global:tickets').emit('system:alert', created);
      }
    }
  }

  // Auto-resolve alerts whose condition cleared and are not escalated
  for (const alert of alertsStore) {
    if (alert.state === 'ACTIVE' && !activeFingerprints.has(alert.fingerprint)) {
      alert.state = 'RESOLVED';
      alert.resolvedBy = 'system-monitor-auto';
      alert.resolvedAt = new Date(now).toISOString();
      alert.resolutionNote = 'Condition returned within configured threshold';
    }
  }

  return newlyTriggered;
}

export function listAlerts(stateFilter?: string): SystemAlert[] {
  if (!stateFilter || stateFilter === 'ALL') return [...alertsStore];
  return alertsStore.filter((a) => a.state === stateFilter);
}

export async function acknowledgeAlert(
  alertId: string,
  actor: { id: string; email?: string; fullName?: string },
  note?: string
): Promise<SystemAlert | null> {
  const alert = alertsStore.find((a) => a.id === alertId);
  if (!alert) return null;
  if (alert.state !== 'RESOLVED') {
    alert.state = 'ACKNOWLEDGED';
  }
  alert.acknowledgedBy = actor.fullName || actor.email || actor.id;
  alert.acknowledgedAt = new Date().toISOString();
  alert.acknowledgementNote = note || 'Acknowledged by operations team';

  await (prisma as any).auditLog.create({
    data: {
      ticketId: 0,
      action: 'SYSTEM_ALERT_ACKNOWLEDGED',
      oldValue: null,
      newValue: JSON.stringify({ alertId, note: alert.acknowledgementNote }),
      performedBy: actor.id,
    },
  }).catch(() => {});

  return alert;
}

export async function resolveAlert(
  alertId: string,
  actor: { id: string; email?: string; fullName?: string },
  note?: string
): Promise<SystemAlert | null> {
  const alert = alertsStore.find((a) => a.id === alertId);
  if (!alert) return null;
  alert.state = 'RESOLVED';
  alert.resolvedBy = actor.fullName || actor.email || actor.id;
  alert.resolvedAt = new Date().toISOString();
  alert.resolutionNote = note || 'Marked resolved by administrator';

  await (prisma as any).auditLog.create({
    data: {
      ticketId: 0,
      action: 'SYSTEM_ALERT_RESOLVED',
      oldValue: null,
      newValue: JSON.stringify({ alertId, note: alert.resolutionNote }),
      performedBy: actor.id,
    },
  }).catch(() => {});

  return alert;
}

export function createManualAlertForTest(candidate: AlertCandidate): SystemAlert {
  const now = new Date().toISOString();
  const item: SystemAlert = {
    id: `alt-${crypto.randomUUID().slice(0, 8)}`,
    fingerprint: candidate.fingerprint,
    subsystem: candidate.subsystem,
    severity: candidate.severity,
    state: 'ACTIVE',
    title: candidate.title,
    message: candidate.message,
    metricValue: candidate.metricValue,
    thresholdValue: candidate.thresholdValue,
    occurrences: 1,
    firstTriggeredAt: now,
    lastTriggeredAt: now,
    cooldownUntil: new Date(Date.now() + 60_000).toISOString(),
    notificationSent: true,
  };
  alertsStore.unshift(item);
  return item;
}

export function resetAlertingForTests(): void {
  activeThresholds = { ...DEFAULT_THRESHOLDS };
  alertsStore.length = 0;
  notificationStats.totalDispatched = 0;
  notificationStats.delivered = 0;
  notificationStats.failed = 0;
  notificationStats.deliveryRatePercent = 100;
  notificationStats.lastAttemptAt = null;
  notificationStats.lastError = null;
}
