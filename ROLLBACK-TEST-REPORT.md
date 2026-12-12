# Rollback Rehearsal & Verification Report — ITBOX Support Pro

## Summary
This report tracks the verification methodology and latest automated rehearsal validation results for ITBOX Support Pro using local/self-hosted storage (`./uploads`, `./backups`), Express + Vite runtime, RBAC security policy, and System Health Monitor.

## Scope & Environment Boundaries
| Item | Status | Notes |
|---|---|---|
| AWS / S3 / External Cloud Storage | **Removed from scope** | Replaced entirely by `./server/utils/localStorage.ts` (`./uploads`, `./backups`) |
| Unit & API Integration Suite | **Automated in workspace** | Covers health checks, RBAC (`401`/`403`/`200`), backup tampering detection, SSRF webhook blocking, CSV escaping, 12 rehearsal scenarios |
| Isolated Sandbox 14-Step Rehearsals | **Automated in temp OS sandbox** | Executes non-destructively in `os.tmpdir()` without mutating production data |
| Live Multi-Node External Staging Cutover | **Not executed here** | Requires external staging host/database instance during pre-release CI/CD sign-off |

## Verified Capabilities
1. **Health State Classification**: Distinguishes `HEALTHY`, `DEGRADED`, `UNAVAILABLE`, `MISCONFIGURED`, and `UNKNOWN` across 9 subsystems (Backend API, Frontend Delivery, Database & Pool, Local File System, Local Backups, Audit Service, Background Workers, Notifications & Webhooks, Auth & RBAC).
2. **Backup Integrity Verification**: Verifies archive existence, readability, JSON schema validity, SHA-256 sidecar checksum parity, and isolated temporary dry-run restore — tampered backups are flagged `CORRUPTED`.
3. **Production Safety Controls**:
   - Production simulation requests (`environment: "production"`) are blocked with `403 SAFETY_GUARD_BLOCKED`.
   - Production rollback approval requires `ADMIN` or `SUPER_ADMIN` `APPROVE` permission + exact `"CONFIRM PRODUCTION ROLLBACK"` confirmation + preflight SHA-256 backup check.
4. **Alerting Controls**: Deduplicates active alerts within configurable cooldown (`ALERT_COOLDOWN_SECONDS`), escalates unacknowledged alerts after `ALERT_ESCALATION_MINUTES`, validates webhook targets against private/loopback SSRF ranges, and supports acknowledge/resolve audit trails.

## Pre-Production Staging Sign-Off Checklist
- [ ] Configure `DATABASE_URL` (PostgreSQL / SQLite) and run `npm run lint` + `npm run build`.
- [ ] Run automated RBAC & Monitoring/Recovery tests against staging database.
- [ ] Verify backup restore drill directly against staging PostgreSQL volume (`pg_restore` / Prisma verify).
- [ ] Verify alert webhook delivery to external HTTPS operations endpoint.
