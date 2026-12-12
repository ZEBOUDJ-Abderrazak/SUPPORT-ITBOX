# ITBOX Support Pro — Enterprise IT & OT Service Management

Full-stack Enterprise IT/OT Ticketing, Server-Authoritative RBAC Governance, Protected Local Attachment Storage, Multi-Currency Billing, Live System Health Monitoring, and Disaster Recovery platform built with React, TypeScript, Ant Design, Tailwind CSS, Recharts, Express, and Socket.IO.

## Architecture Overview
- **Frontend (`src/`)**: React 18 + Vite + TypeScript + Ant Design + TanStack Query + Recharts SPA featuring a pure white enterprise SaaS shell, executive KPI drill-downs, role-scoped operations queues, Customer CRM, CMDB & Field Dispatch, Billing Console, CSAT analytics, Live Role Permissions Matrix, and **System Health & DR** (`src/components/SystemHealthDashboard.tsx`).
- **Backend (`server.ts`, `server/`, `shared/`)**: Express + Socket.IO server on port `3000` with 13-role server-authoritative RBAC (`shared/rbac/`), canonical SLA contracts (`shared/sla.ts`), append-only global audit logging, authenticated local file/backup storage (`server/utils/localStorage.ts`), live telemetry (`server/services/systemHealthService.ts`), threshold alerting (`server/services/alertingService.ts`), and 12-scenario rollback rehearsal validation (`server/services/backupRecoveryService.ts`).
- **Self-Hosted Local Storage**: All attachments (`./uploads`) and SHA-256 verified backups (`./backups`) stay local with path-traversal confinement and authenticated ownership checks. No external cloud storage dependencies are used.

## Quick Start & Verification Commands
```bash
npm install
cp .env.example .env
npm run dev          # Express + Vite dev server on http://localhost:3000
npm run lint         # TypeScript check (tsc --noEmit)
npm run build        # Production Vite client bundle
npm test             # 278-scenario RBAC & security regression suite
NODE_ENV=test npx tsx --test \
  server/__tests__/permissions.test.ts \
  server/__tests__/monitoring-recovery.test.ts \
  server/__tests__/enterprise-hardening.test.ts
```

## Documentation Index
- **Audit & Architecture**: [AUDIT-REPORT.md](./AUDIT-REPORT.md), [ARCHITECTURE-REVIEW.md](./ARCHITECTURE-REVIEW.md), [SECURITY-FINDINGS.md](./SECURITY-FINDINGS.md), [FUNCTIONAL-DEFECTS.md](./FUNCTIONAL-DEFECTS.md), [UI-UX-REVIEW.md](./UI-UX-REVIEW.md), [TECHNICAL-DEBT.md](./TECHNICAL-DEBT.md), [REMEDIATION-ROADMAP.md](./REMEDIATION-ROADMAP.md)
- **Implementation & UI/UX**: [walkthrough.md](./walkthrough.md), [UI-UX-REPORT.md](./UI-UX-REPORT.md), [RELEASE-NOTES.md](./RELEASE-NOTES.md)
- **Operations & DR**: [DEPLOYMENT-RUNBOOK.md](./DEPLOYMENT-RUNBOOK.md), [PRODUCTION-READINESS-CHECKLIST.md](./PRODUCTION-READINESS-CHECKLIST.md), [ROLLBACK-REHEARSAL-CHECKLIST.md](./ROLLBACK-REHEARSAL-CHECKLIST.md), [DISASTER-RECOVERY-RUNBOOK.md](./DISASTER-RECOVERY-RUNBOOK.md), [PRODUCTION-ROLLBACK-PROCEDURE.md](./PRODUCTION-ROLLBACK-PROCEDURE.md), [ROLLBACK-TEST-REPORT.md](./ROLLBACK-TEST-REPORT.md)
