# ITBOX Support Pro — Remediation Roadmap

## Phase 1: Security & Access Control Hardening (P0 / P1)
- [ ] **Authenticated Upload Streaming (`server.ts`, `server/utils/localStorage.ts`):** Replace public `express.static('/uploads')` with authenticated, scope-checked `GET /uploads/:filename` (and `/api/uploads/:filename`) + upload ownership tracking and `nosniff` headers.
- [ ] **XSS Elimination (`src/pages/AdminDashboard.tsx`):** Replace no-op `sanitizeHtml` with `DOMPurify.sanitize` and sanitize Knowledge Base HTML viewer.
- [ ] **Fail-Closed Tenant & Department Guards (`server/api/fieldService.ts`, `server/api/assets.ts`, `server/api/csat.ts`, `server/controllers/ticketController.ts`, `server/utils/mockDb.ts`):**
  - Fail closed in `fieldService.ts` when `organizationId` is missing and validate write references.
  - Allowlist `assets.ts` inputs and enforce org validation/scoping.
  - Require non-null matching `departmentId` in `claimTicket`.
  - Enforce `guardTicketAccess` + creator/org check on `csat.ts` reopen.
  - Remove `'org-1'` silent default in `mockDb.ts` `ticket.create`.
- [ ] **Append-Only Audit Trail & Admin Route Hardening (`server/api/admin.ts`, `server/controllers/ticketController.ts`):** Remove `auditLog.deleteMany` on user/ticket delete; enforce `authorize(Resource.USER, ...)`, `SUPER_ADMIN` protections, self-delete block, password validation without hardcoded fallback, and CORS allowlisting (`server.ts`).

## Phase 2: Lifecycle, SLA, Financial & Analytics Accuracy (P1 / P2)
- [ ] **Shared SLA Policy (`shared/sla.ts`):** Unify `CRITICAL (1h)`, `HIGH (4h)`, `MEDIUM (12h)`, `LOW (24h)` and include `RESOLVED`, `COMPLETED`, `CLOSED` in terminal SLA checks across client & server.
- [ ] **Ticket Lifecycle Integrity (`server/controllers/ticketController.ts`):** Validate status enum, clear `completedAt` on reopen, recalculate `slaDeadline` on priority escalation, clear stale cross-department assignee on `reassignDepartment`, and emit scoped Socket.IO events.
- [ ] **Financial Hardening (`server/api/payments.ts`, `server/api/contracts.ts`):** Integer minor-unit (cent) calculations, currency-grouped `/stats`, paid/overpay/`Idempotency-Key` guards, contract input validation + audit logging.
- [ ] **Analytics Accuracy (`server/api/analytics.ts`):** Consistent period-over-period cohort comparison for open tickets + real `organizationId` filtering.

## Phase 3: Shell Refactoring & Enterprise White UI Redesign (P2 / P3)
- [ ] **Monolith Cleanup (`src/pages/AdminDashboard.tsx`):** Remove dead renderers, duplicated types, `SYNAPS` strings, and `AI Co-Pilot` stub; wire real `/customers` organizations to Tenant filter; unify page filter bar.
- [ ] **White Enterprise Design System (`src/index.css`, `index.html`, `EnterpriseDashboard.tsx`, `TicketManagement.tsx`, `CommandPalette.tsx`):** Crisp `#FFFFFF` / `#F8FAFC` / `#0F172A` / `#2563EB` palette, `Plus Jakarta Sans` + `DM Sans` + `JetBrains Mono` (`tabular-nums`), zero emojis, zero `border-l-4`, zero decorative dots or pulsing badges.
- [ ] **Real KPIs & Structured Drill-Downs (`EnterpriseDashboard.tsx`, `TicketManagement.tsx`, `AutomationEngine.tsx`, `TelephonyCallCenter.tsx`, `AssetRegister.tsx`, `AdminPayments.tsx`, `ClientPayments.tsx`, `UsersDirectory.tsx`):** Wire structured `TicketFilterPreset` drill-downs, compute real call/warranty/SLA/automation metrics, fix currency formatting (`DZD`/`USD`/`EUR`), unify English copy, and gate `RoleSwitcherBar.tsx` cleanly to dev/demo mode.

## Phase 4: Automated Verification & Release Readiness
- [ ] **New Integration & Security Test Suite (`server/__tests__/enterprise-hardening.test.ts`):** Cover 12-step ticket lifecycle, cross-dept assignee clearing, reopen SLA reset, minor-unit payment math & idempotency, upload auth gating, IDOR/mass-assignment checks, analytics tenant filter, and immutable audit logs.
- [ ] **Full Regression, Live `curl` Verification & Docs:** Pass all existing + new tests, pass `compile_applet` + `lint_applet`, verify live endpoints on port `3000`, update `walkthrough.md` + `UI-UX-REPORT.md` + `RELEASE-NOTES.md` + `DEPLOYMENT-RUNBOOK.md` + `PRODUCTION-READINESS-CHECKLIST.md` + `README.md`, and package clean release ZIP.
