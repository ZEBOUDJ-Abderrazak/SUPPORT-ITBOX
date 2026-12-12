# ITBOX Support Pro — Functional & Domain Defects

## 1. Ticket Lifecycle & Routing Defects

### FN-01 [P1]: Broken Executive KPI & Agent Chart Drill-Downs
- **Location:** `src/components/EnterpriseDashboard.tsx:323-329, 862`, `src/pages/AdminDashboard.tsx:3560-3585`, `src/components/TicketManagement.tsx:52-84`
- **Defect:** `EnterpriseDashboard` emits filter events such as `onFilterSelect('priority', 'CRITICAL')`, `onFilterSelect('slaStatus', 'BREACHED')`, `onFilterSelect('unassigned', 'true')`, and `onFilterSelect('agentId', agent.id)`. However, `AdminDashboard` only copies `value` into `ticketFilterPreset` as a status string (`initialStatus`), causing clicking "Critical Open" to filter tickets by `status === 'CRITICAL'` (0 matches) and ignoring agent/SLA/unassigned filters completely.
- **Fix:** Introduce a structured `TicketFilterPreset` object (`status`, `priority`, `slaStatus`, `unassignedOnly`, `assignedToUserId`, `organizationId`) passed from `EnterpriseDashboard` -> `AdminDashboard` -> `TicketManagement`, with reactive `useEffect` synchronization inside `TicketManagement`.

### FN-02 [P1]: Stale Cross-Department Assignee on Department Reassignment
- **Location:** `server/controllers/ticketController.ts` (`reassignDepartment`)
- **Defect:** Reassigning a ticket to `newDeptId` neither checks that `newDeptId` exists nor clears `assignedToUserId` when the currently assigned agent does not belong to the new department, leaving tickets assigned across incompatible departments. Additionally, department reassignment skips real-time Socket.IO broadcasts (`emitScopedTicketEvent`).
- **Fix:** Validate `newDeptId` against `prisma.department.findUnique`, clear `assignedToUserId` (and revert `ASSIGNED` status to `OPEN`) if the current agent belongs to a different department, record explicit audit context, and emit scoped Socket.IO updates.

### FN-03 [P1]: Lifecycle & SLA Defects in `updateTicket`
- **Location:** `server/controllers/ticketController.ts` (`updateTicket`)
- **Defect:**
  - Reopening a `COMPLETED`/`CLOSED`/`RESOLVED` ticket to `REOPENED` or `IN_PROGRESS` leaves a stale `completedAt` timestamp.
  - Escalating/changing `priority` does not recalculate `slaDeadline`.
  - Valid status strings are not validated against canonical ticket statuses.
  - Real-time `emitScopedTicketEvent` is not fired on status/priority updates.
- **Fix:** Validate status enum, clear `completedAt` on non-terminal statuses, set `completedAt` on terminal completion, recalculate `slaDeadline` on priority updates, and broadcast scoped socket updates.

---

## 2. SLA Definition & Status Consistency Defects

### FN-04 [P2]: Four Divergent SLA Target Maps & `RESOLVED` Status Omission
- **Locations:**
  - `server/controllers/ticketController.ts`: `CRITICAL: 1h, HIGH: 4h, MEDIUM: 12h, LOW: 24h`
  - `src/pages/AdminDashboard.tsx:554`: `1h / 4h / 24h / 48h`
  - `src/components/EnterpriseDashboard.tsx:1169-1214`: `1h / 4h / 8h / 24h`
  - `src/components/TicketManagement.tsx:1317`: `MEDIUM: 8h`
  - `src/pages/AdminDashboard.tsx:964` & `EnterpriseDashboard.tsx:1169-1214`: `RESOLVED` is omitted from terminal completion checks, causing resolved tickets to continue counting down and trigger SLA breach warnings.
- **Fix:** Standardize authoritative SLA durations (`CRITICAL: 1h, HIGH: 4h, MEDIUM: 12h, LOW: 24h`) in `shared/sla.ts` (consumed by both backend and frontend) and treat `RESOLVED`, `COMPLETED`, and `CLOSED` consistently as non-open terminal/resolved states for SLA deadline evaluation.

### FN-05 [P2]: Legacy Status Enums in `AdminDashboard.tsx`
- **Location:** `src/pages/AdminDashboard.tsx:104`
- **Defect:** Defines unused/mismatched status values (`PENDING`, `WAITING_CUSTOMER`, `CANCELLED`) instead of the backend's `PENDING_CUSTOMER`, `PENDING_VENDOR`, `COMPLETED`, `ESCALATED`, `REOPENED`.
- **Fix:** Remove duplicated type declarations from `AdminDashboard.tsx` and import canonical types from `src/types.ts`.

---

## 3. Financial, Analytics & Telemetry Integrity Defects

### FN-06 [P1]: Floating-Point Arithmetic, Mixed-Currency Aggregation & Duplicate Payments
- **Locations:** `server/api/payments.ts`, `server/api/contracts.ts`, `src/components/AdminPayments.tsx`, `src/components/ClientPayments.tsx`
- **Defects:**
  - Invoice and partial-payment math uses raw JS floats (`Number(amt)`), risking precision drift.
  - `GET /api/payments/stats` sums `DZD`, `USD`, and `EUR` invoices into a single raw total, while UI components hardcode `$` prefixes even for `DZD` invoices.
  - `POST /api/payments/invoices/:id/pay` lacks duplicate-payment protection on `PAID` invoices, overpayment guards, and `Idempotency-Key` support.
  - `contracts.ts` lacks numeric `NaN`/negative bounds validation, organization existence validation, and audit logging.
- **Fix:** Use integer minor-unit (cent) arithmetic on the server, group `/stats` totals by currency (`byCurrency`), enforce overpayment/already-paid/idempotency guards, validate contracts input & org ownership with audit logging, and format UI currency dynamically using `invoice.currency`.

### FN-07 [P2]: Fabricated Static KPI Fallbacks Across Dashboards
- **Locations:**
  - `src/components/EnterpriseDashboard.tsx:1152`: `|| 96` hardcoded SLA compliance fallback.
  - `src/components/EnterpriseDashboard.tsx`: hardcoded `"Rule #AUTO-01"` label.
  - `src/components/AutomationEngine.tsx:125`: hardcoded `"99.4%"` breach prevention rate.
  - `src/components/TelephonyCallCenter.tsx:224`: hardcoded `"3.5m"` average call duration instead of computing mean `durationSeconds` from loaded call logs.
  - `src/components/AssetRegister.tsx:237`: hardcoded `assets.length` as "Active Warranties" instead of evaluating `warrantyExpiry > now`.
- **Fix:** Replace every fabricated value with genuine calculations from live API records (displaying `0%` or `—` when zero samples exist).

### FN-08 [P2]: Skewed Analytics Period Comparison & Ignored Tenant Selector
- **Locations:** `server/api/analytics.ts:167-243`, `src/pages/AdminDashboard.tsx:3396-3458`
- **Defects:**
  - `analytics.ts` compares *all* open tickets (`openCurrent`) against only open tickets created inside the previous window (`openPrevious`), inflating trend percentages.
  - `analytics.ts` does not filter by `organizationId`, and `AdminDashboard.tsx` hardcodes fake tenants (`sonatrach`, `cevital`, `algerie_telecom`) whose selection has zero effect on API queries.
- **Fix:** Compute period-over-period open ticket deltas consistently using matching cohort windows, add optional `organizationId` filtering to `/api/analytics/dashboard` (respecting tenant scope), and populate the Tenant selector directly from `/api/customers`.
