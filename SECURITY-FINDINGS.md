# ITBOX Support Pro — Security Findings & Remediation Specification

**Classification:** Internal Engineering Security Review  
**Scope:** Authentication, RBAC, Tenant Isolation, File Handling, XSS, Financial Integrity, Audit Immutability, Dependencies

---

## 1. Critical & High Findings (P0 / P1)

### SEC-01 [P0]: Unauthenticated Static Exposure of Sensitive Uploads
- **Location:** `server.ts:90` (`app.use('/uploads', express.static(uploadsDir))`)
- **Risk:** All ticket attachments and invoice payment receipts saved via `POST /api/upload-image` (`AdminPayments.tsx`, `ClientPayments.tsx`, `RichTextEditor.tsx`) are served publicly over HTTP without a JWT token or ticket/organization ownership verification.
- **Proof of Concept:** `curl -i http://localhost:3000/uploads/<filename>` returns `200 OK` with file contents without an `Authorization` header.
- **Remediation:** Remove `express.static(uploadsDir)` from `/uploads`. Mount an authenticated `GET /uploads/:filename` (and `/api/uploads/:filename`) handler protected by `authMiddleware`, verify path canonicalization via `resolveSafeUploadPath`, enforce tenant/ticket/invoice ownership checks, and serve with `X-Content-Type-Options: nosniff`. Update frontend preview/download actions to fetch files using the authenticated API client.

### SEC-02 [P0]: Stored Cross-Site Scripting in Knowledge Base & No-Op Sanitizer
- **Location:** `src/pages/AdminDashboard.tsx:906-908` (`sanitizeHtml` returns raw `html || ''`), `AdminDashboard.tsx:2876` (`dangerouslySetInnerHTML={{ __html: viewingArticle.content }}`), `AdminDashboard.tsx:3957-3959`
- **Risk:** `sanitizeHtml` performs no sanitization, and Knowledge Base article bodies bypass even that helper when rendered inside the article viewer drawer, allowing embedded scripts or event-handler attributes (`<img onerror=...>`) in stored articles or ticket descriptions to execute in an administrator's browser.
- **Remediation:** Replace `sanitizeHtml` with `DOMPurify.sanitize(...)` and wrap every `dangerouslySetInnerHTML` sink (including Knowledge Base article content) with `DOMPurify.sanitize`.

### SEC-03 [P0]: Fail-Open Cross-Tenant IDOR in Field Service & Silent `'org-1'` Fallback
- **Location:** `server/api/fieldService.ts:17-20`; `server/utils/mockDb.ts:1957`
- **Risk:**
  1. In `fieldService.ts`, if `CLIENT_ADMIN` or `CLIENT_USER` lacks `user.organizationId`, `where` remains `{}` and returns work orders across all organizations. Write endpoints also omit validation verifying that `ticketId`, `organizationId`, and `technicianId` belong to valid authorized scopes.
  2. In `mockDb.ts:1957`, `ticket.create` falls back to `data.organizationId || 'org-1'`, silently attaching org-less tickets to Atlas Logistics (`org-1`).
- **Remediation:** Fail closed in `fieldService.ts` (`if (!user.organizationId) return res.json([]);`), enforce organization/ticket scope checks on `POST` and `PATCH/PUT`, and remove `'org-1'` fallback in `mockDb.ts` (default to `null` unless creator belongs to an organization).

### SEC-04 [P0]: Destructive Audit Log Erasure on Entity Deletion
- **Location:** `server/api/admin.ts:153`; `server/controllers/ticketController.ts:685`
- **Risk:** Deleting a user or ticket executes `prisma.auditLog.deleteMany(...)`, destroying historical accountability and forensic evidence of actions performed by or against that entity.
- **Remediation:** Remove all `auditLog.deleteMany` calls from entity deletion flows. Record immutable `USER_DELETED` / `TICKET_DELETED` audit entries instead so audit trails remain strictly append-only.

### SEC-05 [P1]: Fail-Open Department Guard in `claimTicket`
- **Location:** `server/controllers/ticketController.ts:725`
- **Risk:** `if (!isAdmin && ticketDept && userDept && ticketDept !== userDept)` skips the check when an agent has `departmentId === null`, allowing an unscoped agent to claim tickets belonging to other departments.
- **Remediation:** Fail closed: non-admin agents must have a non-null `userDept`, and if `ticketDept` is set, `ticketDept === userDept` is mandatory (`403 FORBIDDEN` otherwise).

### SEC-06 [P1]: Mass Assignment & Missing Org Validation in Assets API
- **Location:** `server/api/assets.ts:33, 46`
- **Risk:** `POST /api/assets` and `PUT /api/assets/:id` forward raw `req.body` directly to persistence without field allowlisting, allowing injection of unintended columns (`id`, `createdAt`, arbitrary `organizationId`), and omit validation checking whether the target organization exists or is within caller scope.
- **Remediation:** Extract an explicit allowlist (`name`, `assetTag`, `type`, `status`, `serialNumber`, `ipAddress`, `location`, `organizationId`, `warrantyExpiry`, `notes`), validate `organizationId` existence, and enforce tenant scope for non-global roles.

### SEC-07 [P1]: Duplicated & Under-Validated User Governance in `server/api/admin.ts`
- **Location:** `server/api/admin.ts:75-165`
- **Risk:** `admin.ts` duplicates user CRUD under `adminOnly` instead of `authorize(Resource.USER, ...)`, falls back to hardcoded password `'itbox2026!'` when omitted (`admin.ts:93`, `users.ts:115`), skips email/role validation, allows an `ADMIN` to modify/delete `SUPER_ADMIN` accounts or delete themselves, and skips syncing `agentLevel`.
- **Remediation:** Enforce `authorize(Resource.USER, Action.*)`, reject missing/weak passwords on explicit creation (or require explicit password input without shared static secret fallback), block `ADMIN` from modifying/deleting `SUPER_ADMIN` or self-deleting, validate role against `Role`, and keep `agentLevel` synchronized.

### SEC-08 [P1]: Fail-Open Tenant Guard on CSAT Low-Rating Reopen
- **Location:** `server/api/csat.ts:253`
- **Risk:** `if (user.organizationId && ticket.organizationId !== user.organizationId)` bypasses organization isolation if a client user record lacks `organizationId`, and `CLIENT_USER` is not verified to be the ticket creator before reopening.
- **Remediation:** Apply `guardTicketAccess(user, ticket, 'update')` and enforce strict `organizationId` match (failing closed when missing) plus `createdById === user.id` for `CLIENT_USER`.

### SEC-09 [P1]: Permissive CORS Wildcard Configuration
- **Location:** `server.ts:43, 55` (`cors()`, Socket.IO `cors: { origin: '*' }`)
- **Risk:** Accepting arbitrary cross-origin requests weakens defense-in-depth against browser-initiated cross-site interactions and Socket.IO connections from untrusted origins.
- **Remediation:** Restrict Express and Socket.IO CORS via a dynamic origin allowlist matching same-origin, configured `APP_URL`, `localhost:3000`, and controlled preview origins.

---

## 2. Medium Findings (P2)

### SEC-10 [P2]: Always-On Role Switcher with Embedded Demo Passwords in Client UI
- **Location:** `src/App.tsx:62`, `src/components/RoleSwitcherBar.tsx`
- **Risk:** `RoleSwitcherBar` embeds credential presets for all 15 accounts and renders unconditionally across all pages, cluttering the production enterprise shell and exposing demo credential shortcuts in non-dev views.
- **Remediation:** Gate quick-switch simulation behind dev/sandbox mode (`import.meta.env.DEV` or explicit `VITE_ENABLE_DEMO_SWITCHER=true`) inside a collapsible QA utility drawer rather than a persistent global header banner.

### SEC-11 [P2]: Client-Supplied `slaStatus` Accepted in `updateTicket`
- **Location:** `server/controllers/ticketController.ts` (`updateTicket`)
- **Risk:** Allows API callers with ticket update permission to overwrite server-computed `slaStatus` (`ON_TRACK` / `BREACHED`) directly.
- **Remediation:** Compute SLA deadlines and breach state server-side only; strip `slaStatus` from arbitrary client payloads unless triggered by controlled lifecycle transitions.

---

## 3. Dependency Vulnerability Audit (`bun audit`)

Running `bun audit` surfaced **19 advisories** (7 high, 11 moderate, 1 low):
- **Direct packages:**
  - `dompurify@3.4.17` (moderate/high XSS sanitizer advisories fixed in newer patch/minor releases — candidate for safe patch check).
  - `vite@5.4.21` (6 moderate, 1 low, 1 high Windows-only `launch-editor` advisory).
- **Transitive packages:**
  - `engine.io@6.6.11` (via `socket.io`), `ws@8.21.3` (via `socket.io` / `jsdom`), `follow-redirects@1.16.1` (via `axios`), `@remix-run/router` (via `react-router-dom`), `esbuild` (via `vite`/`tsx`).
- **Action Plan:** Upgrade `dompurify` if compatible without breaking build; schedule planned major-version migration (`vite` v6+, `react-router-dom` v7+) in a dedicated dependency maintenance window (documented in `TECHNICAL-DEBT.md`).
