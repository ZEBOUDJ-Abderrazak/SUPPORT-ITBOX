# ITBOX Support Pro — Assignment Workflows Architecture

This document describes the three authoritative assignment workflows supported by ITBOX Support Pro.

---

## Flow A: Direct Ticket Assignment (Super Admin / Dept Manager)

### Operational Rules
1. **Super Admin / Admin:** Can assign any ticket across any department to any active agent.
2. **Department Manager:** Can assign tickets belonging to their own department (`user.departmentId == ticket.departmentId`). Cross-department assignments are rejected with `403 CROSS_DEPT_ASSIGN_FORBIDDEN`.
3. **Agent Inactivity:** Assigning to an inactive/blocked agent returns `400 INVALID_AGENT`.
4. **Audit & Notification:** Writes an `Assignment` record, updates `tickets.assignedAgentId` + `assignedById` + `assignedAt`, writes an `auditLog`, and emits Socket.IO event `ticket:assigned` to `dept:<deptId>:tickets` and `user:<agentId>`.

### Sequence Diagram
```
Client / User            Dept Manager              Backend API                   Target Agent
     │                        │                         │                             │
     │── Creates Ticket ─────>│                         │                             │
     │                        │── PATCH /tickets/:id ──>│                             │
     │                        │   { agentId, reason }   │                             │
     │                        │                         │── Check Scope & Active ────┐│
     │                        │                         │   (Dept match required)    ││
     │                        │                         │<───────────────────────────┘│
     │                        │                         │── Update DB & AuditLog ────┐│
     │                        │                         │<───────────────────────────┘│
     │                        │<─ 200 { ok: true } ─────│                             │
     │                        │                         │── Socket: ticket:assigned ─>│
```

---

## Flow B: Dedicated Client-to-Agent Linkage (VIP Account Management)

### Operational Rules
1. **Configuration:** Admin associates a customer organization with a primary designated technical lead via `POST /api/customers/:orgId/agents`.
2. **Automatic Intake Routing:** When any employee of that customer organization creates a ticket without an explicit assignee, the server automatically queries `clientAgentLinks` for `isPrimary: true` and binds `assignedAgentId = link.agentId`.
3. **Real-time Dispatch:** Socket.IO notifies the designated account manager room (`user:<agentId>`) instantly.

### Sequence Diagram
```
Administrator             Customer Org (VIP)          Backend Engine             Dedicated Lead
     │                            │                         │                           │
     │── POST /customers/:orgId ─>│                         │                           │
     │   { agentId, isPrimary }   │                         │── Create Link in DB ─────┐│
     │                            │                         │<─────────────────────────┘│
     │<─ 201 Created ─────────────│                         │                           │
     │                            │                         │                           │
     │                            │── POST /api/tickets ───>│                           │
     │                            │   (New incident)        │── Check clientAgentLinks ┐│
     │                            │                         │   Auto-assign Agent L2   ││
     │                            │                         │<─────────────────────────┘│
     │                            │<─ 201 { assigned: L2 } ─│                           │
     │                            │                         │── Socket: ticket:new ────>│
```

---

## Flow C: Bulk Reassignment (Shift Handoffs & Offboarding)

### Operational Rules
1. **Execution:** Invoked via `POST /api/tickets/bulk-reassign` passing `{ fromAgentId, toAgentId, deptId, reason }`.
2. **Departmental Scoping:** Department Managers can only bulk reassign within their assigned department. Reassigning across departments returns `403 OUT_OF_SCOPE`.
3. **Atomic Execution:** All matching active tickets are reassigned, updating `assignedAgentId`, `assignedById`, and generating individual `Assignment` audit entries.
4. **Audit Trail:** Success is recorded in `mockDb.accessLogs` and returned in the JSON response with the exact count of affected tickets.

### Sequence Diagram
```
Support Manager           Backend API              Database              Old Agent       New Agent
      │                        │                       │                     │               │
      │── POST /bulk-reassign ─>│                       │                     │               │
      │   { from, to, dept }   │── Validate Dept Scope │                     │               │
      │                        │── Find Matching Rows ─>│                     │               │
      │                        │<─ Return Tickets ─────│                     │               │
      │                        │── Update Assignees ───>│                     │               │
      │                        │── Log Audit Trail ────>│                     │               │
      │<─ 200 { count: N } ────│                       │                     │               │
      │                        │── Socket Notification ───────────────────────┼──────────────>│
```
