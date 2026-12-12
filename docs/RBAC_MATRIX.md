# ITBOX Support Pro — Enterprise RBAC Matrix

## Overview
This document specifies the authoritative Role-Based Access Control (RBAC) permission matrix enforced across ITBOX Support Pro. All permissions are evaluated server-authoritatively at `server/middleware/rbac.ts` and mirrored synchronously in the client UI via `shared/rbac/permissions.ts`.

### Action Key
- **C**: Create
- **R**: Read
- **U**: Update
- **D**: Delete
- **A**: Assign
- **E**: Escalate
- **X**: Export
- **P**: Approve

---

## 1. Global Role × Resource Matrix

| Role \ Resource | TICKET | MESSAGE | USER | ASSET | INVOICE | PAYMENT | CONTRACT | CALL_LOG | WORK_ORDER | ATTACHMENT | AUTOMATION | AUDIT_LOG | REPORT | SETTINGS | DEPARTMENT | CUSTOMER |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **SUPER_ADMIN** | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P |
| **ADMIN** | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | C R U D A E X P | R U X | C R U D A E X P | C R U D A E X P |
| **FINANCE** | R X *(Read-only)* | R *(Read-only)* | — | — | C R U X P *(Global)* | C R U X P *(Global)* | C R U X P *(Global)* | — | — | R | — | R | R X | — | R | R X |
| **DEPT_MANAGER** | C R U A E X *(Own Dept)* | C R U | R U *(Own Dept)* | C R U D *(Own Dept)* | — | — | — | — | C R U A | C R | — | R | R X | — | R | R U |
| **AGENT_L2** | C R U E *(Own Dept)* | C R | — | R | — | — | — | — | R | C R | — | — | R | — | — | R |
| **AGENT_L1** | C R U *(Own / Unassigned)* | C R | — | R | — | — | — | — | R | C R | — | — | — | — | — | R |
| **FIELD_TECH** | R *(Linked Only)* | C R | — | R | — | — | — | — | R U *(Assigned)* | — | — | — | — | — | — | — |
| **CLIENT_ADMIN** | C R U *(Own Org)* | C R | R U *(Own Org)* | R *(Own Org)* | R *(Own Org)* | C R | R *(Own Org)* | — | — | C R | — | — | — | — | — | R *(Own Org)* |
| **CLIENT_USER** | C R U *(Own Only)* | C R | — | R *(Own Org)* | R *(Own Org)* | C R | — | — | — | C R | — | — | — | — | — | — |
| **TELEPHONY_OPERATOR** | — *(Denied)* | — | R | — | — | — | — | C R U | — | — | — | — | — | — | — | R |
| **AUDITOR** | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* | R X *(Global)* |
| **API_SERVICE** | R *(Token Scoped)* | — | R *(Token Scoped)* | R *(Token Scoped)* | — | — | R *(Token Scoped)* | C *(Webhooks)* | R *(Token Scoped)* | — | — | — | R *(Token Scoped)* | — | — | R *(Token Scoped)* |

---

## 2. Structural Guarantees & Invariants

1. **Server-Authoritative Enforcement:** Client-side guards only adjust UI visibility. Every HTTP endpoint parses the validated JWT, evaluates `PERMISSIONS[role][resource].includes(action)`, applies `resolveTicketScope()`, and runs post-fetch verification with `guardTicketAccess()`.
2. **Finance Ticket Isolation:** `FINANCE` has `TICKET: ['read']`. `POST /api/tickets`, `PATCH /api/tickets/:id`, and `POST /api/tickets/:id/messages` return HTTP 403 `FORBIDDEN` unconditionally.
3. **Telephony Operator Restriction:** `TELEPHONY_OPERATOR` has no entry under `TICKET`, completely blocking ticket creation and modification outside telephony intake.
4. **Auditor Read-Only Guarantee:** `AUDITOR` has zero write/update/delete permissions across any resource in the application. Any state change attempt returns 403 and writes to the audit log.
5. **IDOR Prevention:** Any out-of-scope query or direct ID access (`GET /api/tickets/:foreignId`) is rejected with 403 and audited in `accessLogs` with user ID, role, IP address, and timestamp.
