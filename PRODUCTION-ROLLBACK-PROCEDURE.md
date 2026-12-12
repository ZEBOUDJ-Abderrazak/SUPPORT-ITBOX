# Production Rollback Procedure — ITBOX Support Pro

## Mandatory Safety Controls
1. **Never execute destructive rehearsal simulations against production.**
2. **Always require explicit Administrator (`ADMIN` / `SUPER_ADMIN`) approval** before production rollback cutover.
3. **Never delete or truncate audit logs** during rollback operations.
4. **Never trust backup file existence alone** — SHA-256 checksum verification + schema inspection + dry-run restore check must pass first.

## Step-by-Step Production Rollback

### Phase 1: Triage & Preflight
1. Freeze active deployments and notify stakeholders.
2. Capture diagnostic evidence via `GET /api/system-health/export?format=json` (or `System Health & DR -> JSON Export`).
3. Identify the target release tag/commit and matching verified local backup ID in `./backups`.
4. Run `POST /api/system-health/backups/:id/verify` and confirm `status === "VERIFIED"` and `checksumMatch === true`.

### Phase 2: Two-Step Approval Gate
1. Submit rollback request (`POST /api/system-health/rollback/request`) specifying `targetBackupId`, `targetEnvironment: "production"`, and operational justification (`reason`).
2. Secondary/Lead `ADMIN` or `SUPER_ADMIN` reviews request in **System Health & DR -> Rollback Rehearsal & Recovery** and enters exact confirmation phrase: `CONFIRM PRODUCTION ROLLBACK` (`POST /api/system-health/rollback/:id/approve`).
3. Confirm `executionReport.backupVerified === true` and `executionReport.auditTrailPreserved === true`.

### Phase 3: Restore & Post-Rollback Verification
1. Restore application artifact / checkout prior release tag and run `npm ci && npm run build`.
2. Restore environment configuration baseline (`PORT=3000`, verified `.env` without exposing secrets).
3. Restart service (`npm start`) and wait for readiness (`GET /api/health` + `GET /api/system-health`).
4. Run `POST /api/system-health/run-diagnostics` and confirm:
   - `overallStatus` is `HEALTHY`
   - `database.metrics.integrityVerified === true`
   - `localStorage.metrics.uploadsWritable === true && backupsWritable === true`
   - `auditService.status === 'HEALTHY'`
   - `authRbac.status === 'HEALTHY'`
5. Confirm authentication, ticket queue read/write, and RBAC boundary enforcement (`403` on unauthorized roles).
6. Resolve active incident alert with rollback reference ID and publish post-mortem summary.
