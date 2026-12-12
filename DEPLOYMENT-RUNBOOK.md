# ITBOX Support Pro — Deployment & Operations Runbook

## 1. Prerequisites
- **Runtime**: Node.js 20+ (`npm` 10+)
- **Port**: `3000` (Express API + Socket.IO + Vite/dist SPA served from a single origin)
- **Persistent Directories**: Writable local directories for `./uploads` (`LOCAL_STORAGE_PATH`) and `./backups` (`LOCAL_BACKUP_PATH`)

## 2. Environment Configuration
Copy `.env.example` to `.env` and configure production values:
- `JWT_SECRET`: High-entropy cryptographic signing secret (do not rely on ephemeral fallback secrets in production).
- `APP_URL`: Public HTTPS origin URL allowed by CORS policy.
- `VITE_ENABLE_ROLE_SWITCHER`: Leave unset or `false` in production so the dev role-switcher toolbar stays disabled.
- `HEALTH_POLL_INTERVAL_SECONDS` / `BACKUP_RETENTION_COUNT`: Tune monitoring and local backup retention intervals as needed.

## 3. Build & Start Commands
```bash
npm install
npm run lint          # Verify TypeScript compilation (tsc --noEmit)
npm run build         # Build production frontend bundle into ./dist
npm test              # Run 278-scenario RBAC & security suite
NODE_ENV=test npx tsx --test \
  server/__tests__/permissions.test.ts \
  server/__tests__/monitoring-recovery.test.ts \
  server/__tests__/enterprise-hardening.test.ts
NODE_ENV=production npm start
```

## 4. Post-Deploy Smoke Checks
1. `GET /api/health` returns `200 OK` with `"status": "ok"`.
2. `GET /uploads/nonexistent.png` without a Bearer token returns `401 Unauthorized`.
3. `POST /api/auth/login` issues a JWT and `GET /api/system-health` returns `200 OK` for `ADMIN` / `SUPER_ADMIN` / `AUDITOR`.
4. Trigger **Run Diagnostics** and **Create Backup + Verify** in the **System Health & DR** console (`AdminDashboard -> System Health & DR`).

## 5. Rollback & Recovery
Refer to [PRODUCTION-ROLLBACK-PROCEDURE.md](./PRODUCTION-ROLLBACK-PROCEDURE.md) and [DISASTER-RECOVERY-RUNBOOK.md](./DISASTER-RECOVERY-RUNBOOK.md) for backup SHA-256 verification and approval-gated rollback steps.
