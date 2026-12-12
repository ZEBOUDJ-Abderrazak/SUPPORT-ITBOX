# ITBOX Support Pro — Architecture Review

## 1. System Topology

ITBOX Support Pro is structured as a single-repository Express + React TypeScript SPA served via Vite in development (`server.ts` mounting `vite.middlewares` on port `3000`) and static bundle serving in production:

- **Shared Domain & RBAC Contracts (`shared/rbac/*`):** Defines 13 roles (`SUPER_ADMIN`, `ADMIN`, `FINANCE`, `DEPT_MANAGER`, `AGENT_L2`, `AGENT_L1`, `FIELD_TECH`, `CLIENT_ADMIN`, `CLIENT_USER`, `TELEPHONY_OPERATOR`, `AUDITOR`, `API_SERVICE`, plus `CLIENT` alias), 16 resources, 8 actions, and the global `PERMISSIONS` capability matrix.
- **API & Controller Layer (`server/api/*`, `server/controllers/ticketController.ts`):** Express routers protected by JWT authentication (`authMiddleware`), RBAC checks (`authorize`, `authorizeAny`), and row-level scope builders (`resolveTicketScope`, `guardTicketAccess`).
- **Persistence Abstraction (`server/utils/prisma.ts`, `server/utils/mockDb.ts`):** Dual-mode data layer backed by PostgreSQL/Prisma when `DATABASE_URL` is configured, or an in-memory relational simulation (`mockDb.ts`, 2,381 lines) when running standalone/test mode.
- **Real-Time Transport (`server/socket/rooms.ts`):** Socket.IO server organizing subscribers into scoped rooms (`org:<orgId>:tickets`, `dept:<deptId>:tickets`, `user:<userId>:notifications`, `admin:global`).
- **Local Storage & SRE Subsystems (`server/utils/localStorage.ts`, `server/services/{systemHealthService,backupRecoveryService,telemetryCollector,alertingService}.ts`):** Self-hosted attachment storage (`./uploads`), local backup snapshots and rollback rehearsal (`./backups`), telemetry aggregation, and alert threshold evaluation.
- **Frontend SPA (`src/pages/*`, `src/components/*`, `src/services/api.ts`):** React 18 + Tailwind CSS + Axios client + React Query.

---

## 2. Structural Strengths

1. **Single Authoritative RBAC Matrix:** Keeping roles, resources, and permissions in `shared/rbac/` enables synchronous capability checks on both the Express API and React UI (`usePermission.ts`, `RequirePermission.tsx`).
2. **Scoped Real-Time Rooms:** Socket.IO rooms avoid global event broadcasts for ticket mutations when `emitScopedTicketEvent` is invoked.
3. **Self-Contained SRE & DR Pipeline:** `systemHealthService.ts` and `backupRecoveryService.ts` execute live probe checks, filesystem disk probes, and non-destructive rollback rehearsal against isolated staging copies without external cloud dependencies.

---

## 3. Architectural Bottlenecks & Risks

### 3.1 Monolithic Admin Container (`src/pages/AdminDashboard.tsx`)
- **Observation:** At 4,411 lines, `AdminDashboard.tsx` houses the authenticated shell, header, sidebar, knowledge base drawer, theme context hooks, legacy duplicate tables (`renderTicketsQueue`, `renderUserManagement`, `renderKanbanBoard`), duplicated TypeScript interfaces (`Ticket`, `User`, `Department`, `TicketStatus`), and embedded legacy diagnostic state (`synaps-*`, `AI Co-Pilot`).
- **Impact:** Increases bundle maintenance risk, creates state drift between `AdminDashboard.tsx` and dedicated modules (`TicketManagement.tsx`, `UsersDirectory.tsx`), and caused prior runtime errors when API envelopes changed.

### 3.2 Split Governance Between `server/api/admin.ts` and `server/api/users.ts`
- **Observation:** Both routers expose `/users` management endpoints with diverging validation, password handling, role checks, and audit behavior. `admin.ts` relies on coarse `adminOnly` middleware instead of granular `authorize(Resource.USER, Action.*)`.
- **Impact:** Policy changes applied to `users.ts` do not protect `admin.ts`, creating privilege escalation and audit-consistency gaps.

### 3.3 Static File Exposure Bypassing RBAC (`server.ts:90`)
- **Observation:** Uploaded ticket attachments and payment receipts stored in `./uploads` are mounted directly via `app.use('/uploads', express.static(uploadsDir))`, completely bypassing JWT verification and tenant/ticket scoping.
- **Impact:** Any unauthenticated party guessing or enumerating filenames can read confidential client attachments and payment receipts.

### 3.4 Inconsistent Domain Constants Across Client & Server
- **Observation:** SLA response targets, ticket status enums, and tenant lists are redefined independently in `ticketController.ts`, `AdminDashboard.tsx`, `EnterpriseDashboard.tsx`, and `TicketManagement.tsx`.
- **Impact:** SLA compliance badges and executive KPIs disagree with server deadlines; `AdminDashboard.tsx` hardcodes non-existent tenant IDs (`sonatrach`, `cevital`, `algerie_telecom`) instead of reading `/api/customers`.

### 3.5 `mockDb` Query & Tenant Fallback Behavior (`server/utils/mockDb.ts`)
- **Observation:** `ticket.create` falls back to `'org-1'` when `organizationId` is omitted (`mockDb.ts:1957`), while deleting records in `admin.ts` and `ticketController.ts` executes `auditLog.deleteMany` on historical logs.
- **Impact:** Unscoped or internal tickets risk silently attaching to Atlas Logistics (`org-1`), and user/ticket deletions erase compliance history.

---

## 4. Target Architecture

- **Centralized Shared Domain Constants (`shared/sla.ts` / `src/types.ts`):** Single SLA matrix (`CRITICAL: 1h, HIGH: 4h, MEDIUM: 12h, LOW: 24h`) and unified `TicketFilterPreset` contract.
- **Authenticated Attachment Proxy (`GET /uploads/:filename` + `/api/uploads/:filename`):** Token-verified, scope-checked file streaming with `Content-Security-Policy: sandbox` and `X-Content-Type-Options: nosniff`.
- **Append-Only Audit Trail:** Retain all `auditLog` entries across entity deletions, logging explicit archival/deletion events.
- **Clean Modular Shell:** Thin `AdminDashboard.tsx` orchestrator delegating to focused feature modules, unified filter context (including real `/api/customers` tenant selector), and pure white Enterprise SaaS UI.
