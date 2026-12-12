# ITBOX Support Pro — Release Notes (Enterprise Hardening & SaaS Redesign)

## Highlights
- **Server-Authoritative RBAC & Protected Uploads**: Enforced JWT + ownership verification on `/uploads/:filename` and `/api/uploads/:filename`, live `/api/admin/permissions` updates, and fail-closed tenant/department boundaries across all APIs and Socket.IO rooms.
- **Canonical SLA & Ticket Lifecycle**: Unified priority-based SLA windows (`1h` Critical, `4h` High, `12h` Medium, `24h` Low) in `shared/sla.ts`, cleared stale assignees upon cross-department transfer, and preserved append-only audit trail entries on ticket deletion.
- **Financial Precision & Multi-Currency Billing**: Migrated invoice settlement calculations to integer minor units (`toCents`/`fromCents`), added `Idempotency-Key` duplicate protection, rejected overpayments/settled invoices (`400`/`409`), and added currency-grouped statistics (`byCurrency`).
- **Pure White Enterprise UI/UX**: Rebuilt the admin shell, executive dashboard drill-downs, client portal, ticket queues, payment consoles, CRM, CMDB, and user directory in a cohesive `#FFFFFF` / `#F8FAFC` design system with `DOMPurify` sanitization and authenticated attachment previews.
- **Operational Monitoring & DR**: Live 9-subsystem health checks, SHA-256 local backup verification, and 12-scenario rollback rehearsals without external cloud storage dependencies.

## Verification Summary
- Automated RBAC & security regression suite (`npm test`): **278 / 278 passed**.
- Permissions, monitoring/DR, and enterprise hardening suites: **15 / 15 passed**.
- TypeScript check (`npm run lint`) and Vite build (`npm run build`): **0 errors**.
