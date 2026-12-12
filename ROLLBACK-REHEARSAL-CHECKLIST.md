# Rollback Rehearsal Checklist — ITBOX Support Pro

## Scope
Pre-deployment and periodic disaster-recovery validation checklist using **local/self-hosted storage (`./uploads`, `./backups`), database snapshots, audit ledger, and monitoring services**. No external cloud object storage is used.

---

## Pre-Rehearsal Readiness
- [ ] Confirm target environment is **`sandbox`** or **`staging`** (never run destructive rehearsal simulations against `production`).
- [ ] Confirm `GET /api/system-health` returns baseline connectivity for Backend API, Frontend, Database, Local File System, Audit Service, Background Workers, Notifications, and Auth/RBAC.
- [ ] Verify free local disk space exceeds **20%** (`diskUsagePercent < 80%`) on `LOCAL_BACKUP_PATH` and `LOCAL_STORAGE_PATH`.
- [ ] Verify at least one recent local backup archive exists in `./backups` (`POST /api/system-health/backups`).
- [ ] Confirm `POST /api/system-health/backups/:id/verify` passes SHA-256 checksum parity, JSON schema validation, and isolated temp dry-run restoration.

## 12 Required Failure Scenarios
- [ ] `FAILED_DEPLOYMENT` — Failed application deployment rollout
- [ ] `INVALID_CONFIG` — Invalid runtime configuration or `.env` mismatch
- [ ] `DB_MIGRATION_FAILURE` — Database schema migration failure
- [ ] `DB_CORRUPTION` — Database corruption / tampered snapshot checksum
- [ ] `DISK_EXHAUSTION` — Local storage disk space exhaustion
- [ ] `BACKUP_FAILURE` — Missing or corrupted local backup archive
- [ ] `AUDIT_FAILURE` — Audit logging & processing queue failure
- [ ] `NOTIFICATION_FAILURE` — Webhook / alert notification outage
- [ ] `WORKER_FAILURE` — Background monitor worker stall/crash
- [ ] `NETWORK_INTERRUPTION` — Internal service & socket timeout
- [ ] `MID_PROCESS_RESTART` — Unexpected restart during active write
- [ ] `POST_DEPLOY_HEALTH_FAILURE` — Post-deploy readiness probe failure

## 14-Step Validation Gate (Per Rehearsal)
1. Detect running application version (`DETECT_VERSION`).
2. Capture pre-rehearsal baseline health snapshot (`HEALTH_SNAPSHOT`).
3. Verify local backup availability (`BACKUP_AVAILABILITY`).
4. Validate backup SHA-256 checksum & dry-run restore (`BACKUP_CHECKSUM_VERIFY`).
5. Capture active configuration & schema metadata (`CAPTURE_CONFIG_MIGRATION`).
6. Inject scenario fault strictly in isolated sandbox (`ISOLATED_STAGING_SIMULATION`).
7. Trigger rollback workflow (`TRIGGER_ROLLBACK`).
8. Restore baseline application & config snapshot (`RESTORE_APP_CONFIG`).
9. Validate database schema & record compatibility (`VALIDATE_DB_SCHEMA`).
10. Verify `./uploads` & `./backups` storage writability & path confinement (`VERIFY_LOCAL_STORAGE`).
11. Verify audit log continuity & append rehearsal audit record (`VERIFY_AUDIT_TRAIL`).
12. Confirm critical Auth, RBAC & ticket workflows (`CONFIRM_CRITICAL_WORKFLOWS`).
13. Measure and record RTO & RPO (`MEASURE_RTO_RPO`).
14. Persist structured rehearsal report & export evidence (`GENERATE_REHEARSAL_REPORT`).
