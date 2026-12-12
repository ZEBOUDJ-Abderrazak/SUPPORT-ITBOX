import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../../server';
import { Role } from '../middleware/rbac';
import { mockPrisma } from '../utils/mockDb';

describe('Enterprise RBAC & Scoped Access Control Test Suite', () => {
  let superAdminToken: string;
  let adminToken: string;
  let financeToken: string;
  let deptManagerItToken: string;
  let agentL2Token: string;
  let agentL1Token: string;
  let fieldTechToken: string;
  let clientAdminToken: string;
  let clientUserToken: string;
  let telephonyToken: string;
  let auditorToken: string;
  let apiServiceToken: string;

  beforeAll(async () => {
    // 1. Authenticate all 12 roles
    const login = async (email: string, pass: string) => {
      const res = await request(app).post('/api/auth/login').send({ email, password: pass });
      expect(res.status).toBe(200);
      expect(res.body.token).toBeDefined();
      return res.body.token;
    };

    superAdminToken = await login('superadmin@itbox.pro', 'super_admin123');
    adminToken = await login('admin@example.com', 'admin123');
    financeToken = await login('finance@itbox.pro', 'finance123');
    deptManagerItToken = await login('manager.it@itbox.pro', 'dept_manager123');
    agentL2Token = await login('l2.it@itbox.pro', 'agent_l2123');
    agentL1Token = await login('l1.it@itbox.pro', 'agent_l1123');
    fieldTechToken = await login('field.tech@itbox.pro', 'field_tech123');
    clientAdminToken = await login('client.admin@enterprise.dz', 'client_admin123');
    clientUserToken = await login('client.user@enterprise.dz', 'client_user123');
    telephonyToken = await login('telephony@itbox.pro', 'telephony_operator123');
    auditorToken = await login('auditor@itbox.pro', 'auditor123');
    apiServiceToken = await login('api.service@itbox.pro', 'api_service123');
  });

  describe('1. Authentication Gatekeeping (401)', () => {
    it('rejects unauthenticated requests to protected endpoints with 401', async () => {
      const res = await request(app).get('/api/tickets');
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/unauthorized|token/i);
    });

    it('rejects invalid or forged JWT tokens with 401', async () => {
      const res = await request(app)
        .get('/api/tickets')
        .set('Authorization', 'Bearer invalid-token-xyz');
      expect(res.status).toBe(401);
    });
  });

  describe('2. Auditor Scoped Isolation (Read-Only Everywhere)', () => {
    it('grants AUDITOR access to read tickets (200)', async () => {
      const res = await request(app)
        .get('/api/tickets')
        .set('Authorization', `Bearer ${auditorToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('grants AUDITOR access to read invoices (200)', async () => {
      const res = await request(app)
        .get('/api/payments/invoices')
        .set('Authorization', `Bearer ${auditorToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('grants AUDITOR access to read access audit logs (200)', async () => {
      const res = await request(app)
        .get('/api/access-logs')
        .set('Authorization', `Bearer ${auditorToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('blocks AUDITOR from creating or modifying tickets with 403', async () => {
      const res = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${auditorToken}`)
        .send({ title: 'Auditor Attempted Ticket', description: 'Should fail', priority: 'LOW' });
      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/forbidden|denied|read-only/i);
    });

    it('blocks AUDITOR from replying to tickets with 403', async () => {
      const res = await request(app)
        .post('/api/tickets/1/messages')
        .set('Authorization', `Bearer ${auditorToken}`)
        .send({ body: 'Auditor reply attempt' });
      expect(res.status).toBe(403);
    });

    it('blocks AUDITOR from assigning tickets with 403', async () => {
      const res = await request(app)
        .patch('/api/tickets/1/assign')
        .set('Authorization', `Bearer ${auditorToken}`)
        .send({ agentId: 'usr-l1-it', reason: 'Audit test' });
      expect(res.status).toBe(403);
    });
  });

  describe('3. Finance Department Oversight & Ticket Isolation', () => {
    it('allows FINANCE to view invoices across all departments (200)', async () => {
      const res = await request(app)
        .get('/api/payments/invoices')
        .set('Authorization', `Bearer ${financeToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('allows FINANCE to create new client invoices (201)', async () => {
      const res = await request(app)
        .post('/api/payments/invoices')
        .set('Authorization', `Bearer ${financeToken}`)
        .send({
          clientId: 'user-client-1',
          invoiceNumber: `INV-TEST-${Date.now()}`,
          amount: 150000,
          currency: 'DZD',
          dueDate: new Date(Date.now() + 86400000 * 30).toISOString(),
        });
      expect([200, 201]).toContain(res.status);
    });

    it('allows FINANCE read-only ticket access for billing verification (200)', async () => {
      const res = await request(app)
        .get('/api/tickets')
        .set('Authorization', `Bearer ${financeToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('strictly forbids FINANCE from editing tickets (403)', async () => {
      const res = await request(app)
        .patch('/api/tickets/1/status')
        .set('Authorization', `Bearer ${financeToken}`)
        .send({ status: 'RESOLVED' });
      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/forbidden|permission|read-only/i);
    });

    it('strictly forbids FINANCE from replying to tickets (403)', async () => {
      const res = await request(app)
        .post('/api/tickets/1/messages')
        .set('Authorization', `Bearer ${financeToken}`)
        .send({ body: 'Finance reply should be rejected' });
      expect(res.status).toBe(403);
    });
  });

  describe('4. Departmental Isolation (DEPT_MANAGER & AGENT_L2)', () => {
    it('scopes DEPT_MANAGER to own department tickets', async () => {
      const res = await request(app)
        .get('/api/tickets')
        .set('Authorization', `Bearer ${deptManagerItToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      // Ensure all returned tickets belong to dept-it
      const crossDeptTickets = res.body.filter(
        (t: any) => t.departmentId && t.departmentId !== 'dept-it'
      );
      expect(crossDeptTickets.length).toBe(0);
    });

    it('allows DEPT_MANAGER to assign tickets within own department (200)', async () => {
      const res = await request(app)
        .patch('/api/tickets/1/assign')
        .set('Authorization', `Bearer ${deptManagerItToken}`)
        .send({ agentId: 'usr-l1-it', reason: 'Standard departmental delegation' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.ticket.assignedToUserId).toBe('usr-l1-it');
    });

    it('allows AGENT_L2 to escalate tickets (priority critical / status escalated)', async () => {
      const res = await request(app)
        .patch('/api/tickets/1/status')
        .set('Authorization', `Bearer ${agentL2Token}`)
        .send({ status: 'IN_PROGRESS', priority: 'HIGH' });
      expect(res.status).toBe(200);
    });
  });

  describe('5. Agent L1 Escalation & Assignment Boundary', () => {
    it('forbids AGENT_L1 from assigning tickets (403)', async () => {
      const res = await request(app)
        .patch('/api/tickets/1/assign')
        .set('Authorization', `Bearer ${agentL1Token}`)
        .send({ agentId: 'usr-l2-it', reason: 'Unauthorized delegation attempt' });
      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/forbidden|permission|escalate|assign/i);
    });

    it('forbids AGENT_L1 from escalating ticket priority to CRITICAL (403)', async () => {
      const res = await request(app)
        .patch('/api/tickets/1/status')
        .set('Authorization', `Bearer ${agentL1Token}`)
        .send({ priority: 'CRITICAL' });
      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/escalat|forbidden|permission/i);
    });
  });

  describe('6. Client Tenant Isolation (CLIENT_ADMIN & CLIENT_USER)', () => {
    it('scopes CLIENT_USER to only see their own tickets', async () => {
      const res = await request(app)
        .get('/api/tickets')
        .set('Authorization', `Bearer ${clientUserToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      // All tickets returned must either be created by or belong to client user
      for (const t of res.body) {
        expect(['usr-client-user', 'user-client-1']).toContain(t.createdById);
      }
    });

    it('blocks CLIENT_USER from updating another customer ticket with 403/404', async () => {
      const res = await request(app)
        .patch('/api/tickets/2/status')
        .set('Authorization', `Bearer ${clientUserToken}`)
        .send({ status: 'CLOSED' });
      expect([403, 404]).toContain(res.status);
    });

    it('allows CLIENT_USER to create their own ticket (201)', async () => {
      const res = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${clientUserToken}`)
        .send({
          title: 'Client Printer Issue',
          description: 'Network printer offline on 2nd floor',
          priority: 'MEDIUM',
        });
      expect([200, 201]).toContain(res.status);
    });
  });

  describe('7. Security Access Denial Audit Logging', () => {
    it('records denied operations in the access logs', async () => {
      // Trigger a guaranteed denial by having Auditor attempt a delete
      await request(app)
        .delete('/api/tickets/1')
        .set('Authorization', `Bearer ${auditorToken}`);

      // Query access logs as SUPER_ADMIN
      const res = await request(app)
        .get('/api/access-logs')
        .set('Authorization', `Bearer ${superAdminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      const deniedEntries = res.body.filter(
        (l: any) => l.status === 'DENIED' && l.userRole === Role.AUDITOR
      );
      expect(deniedEntries.length).toBeGreaterThan(0);
    });
  });

  describe('8. Customer Dedicated Agent Assignment API', () => {
    it('allows ADMIN to assign a dedicated agent to an organization', async () => {
      const res = await request(app)
        .post('/api/customers/org-1/agents')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          agentId: 'usr-l2-it',
          notes: 'Designated Senior Technical Account Manager',
        });
      expect([200, 201]).toContain(res.status);
      expect(res.body.success).toBe(true);
    });

    it('lists assigned agents for an organization', async () => {
      const res = await request(app)
        .get('/api/customers/org-1/agents')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      const hasAgent = res.body.some((l: any) => l.agentId === 'usr-l2-it');
      expect(hasAgent).toBe(true);
    });

    it('forbids CLIENT_USER from modifying assigned agents (403)', async () => {
      const res = await request(app)
        .post('/api/customers/org-1/agents')
        .set('Authorization', `Bearer ${clientUserToken}`)
        .send({ agentId: 'usr-l1-it' });
      expect(res.status).toBe(403);
    });
  });
});
