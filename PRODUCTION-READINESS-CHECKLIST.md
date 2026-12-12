# ITBOX Support Pro — Production Readiness Checklist

## Security & Access Control
- [x] Server-authoritative RBAC enforced across all 13 roles (`shared/rbac/permissions.ts`).
- [x] Fail-closed scope enforcement when `departmentId` or `organizationId` is absent.
- [x] Authenticated, ownership-checked file serving for `/uploads/:filename` and `/api/uploads/:filename` with `X-Content-Type-Options: nosniff`.
- [x] Dynamic CORS policy (`corsOriginHandler`) replacing wildcard access.
- [x] Cryptographically random fallback password generation (`crypto.randomBytes`) on user provisioning; `ADMIN` blocked from creating `SUPER_ADMIN`.
- [x] HTML sanitization (`DOMPurify`) on rich descriptions and Knowledge Base content; CSV formula neutralization on ticket exports.
- [x] Append-only audit logs preserved across ticket deletion (`TICKET_DELETED`).

## Functional & Data Integrity
- [x] Canonical SLA targets (`1h`/`4h`/`12h`/`24h`) shared between backend and frontend (`shared/sla.ts`).
- [x] Stale assignees cleared and active tickets returned to `OPEN` on cross-department transfer.
- [x] Integer minor-unit payment arithmetic (`toCents`/`fromCents`), `Idempotency-Key` deduplication, and `byCurrency` aggregation.
- [x] `roleSwitcherBar` hidden in production unless `VITE_ENABLE_ROLE_SWITCHER=true`.

## Monitoring, DR & Verification
- [x] Local `./uploads` and `./backups` storage with SHA-256 checksum verification (zero cloud-storage dependencies).
- [x] `npm test` (278/278), `permissions.test.ts` (5/5), `monitoring-recovery.test.ts` (7/7), and `enterprise-hardening.test.ts` (3/3) passing.
- [x] TypeScript `tsc --noEmit` (`npm run lint`) and production `vite build` (`npm run build`) passing with 0 errors.
- [x] Live HTTP smoke verification verified on `http://localhost:3000`.
