# Disaster Recovery Runbook — ITBOX Support Pro

## 1. Recovery Objectives
- **RTO (Recovery Time Objective)**: `<= 5 minutes` for application & config rollback; `<= 15 minutes` for full database + local storage restore.
- **RPO (Recovery Point Objective)**: `<= 15 minutes` via scheduled/pre-change verified snapshots in `LOCAL_BACKUP_PATH` (`./backups`).

## 2. Health States Reference
| State | Meaning | Immediate Operator Action |
|---|---|---|
| `HEALTHY` | Subsystem responsive within thresholds | Continue standard monitoring |
| `DEGRADED` | Elevated latency, error rate, disk >80%, or unverified backup | Inspect Subsystem Drawer & Alerts tab |
| `MISCONFIGURED` | Invalid webhook URL, weak/missing JWT secret, or RBAC gap | Correct configuration and re-run diagnostics |
| `UNAVAILABLE` | Connectivity failure, unwritable disk, or stopped worker | Trigger Incident Response & check recovery steps below |
| `UNKNOWN` | Probe not yet collected | Run `POST /api/system-health/run-diagnostics` |

## 3. Incident Response Playbooks

### A. Database Connectivity / Integrity Incident
1. Inspect `database` subsystem via `GET /api/system-health/details`.
2. Check if DB backend is SQL (`DATABASE_URL`) or in-memory store (`mockDb`).
3. Verify latest backup archive using `POST /api/system-health/backups/:id/verify` — never restore an unverified archive.
4. Follow `PRODUCTION-ROLLBACK-PROCEDURE.md` to restore validated dataset snapshot.

### B. Local Storage / Disk Exhaustion Incident
1. Check `localStorage` probe (`diskUsagePercent`, `uploadsWritable`, `backupsWritable`).
2. Prune temporary files and verify `BACKUP_RETENTION_COUNT` retention policy.
3. Confirm `./uploads` and `./backups` directory permissions (`0750` or writable by app UID).

### C. Background Worker / Audit Queue Failure
1. Inspect `backgroundWorkers` and `auditService` subsystems.
2. Verify `workerStatus.running === true` and recent `lastHeartbeatAt`.
3. Trigger `POST /api/system-health/run-diagnostics` to verify audit ledger writability before clearing operational alert.

### D. Notification Webhook Failure
1. Review `alerts` and `notifications` delivery rate.
2. Verify `MONITOR_WEBHOOK_URL` uses public HTTPS (private/loopback IPs are blocked for SSRF protection).
3. Escalate manually via incident channel if delivery rate drops below 90%.
