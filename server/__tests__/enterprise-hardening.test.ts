import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../server';
import { prisma } from '../utils/prisma';

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `Expected 200 login for ${email}, got ${res.status}`);
  return res.body.token;
}

describe('Enterprise Hardening, Lifecycle, Billing & Security Verification', () => {
  it('enforces full ticket lifecycle, fail-closed claim/release, department reassignment clearing stale assignee, SLA escalation, CSAT reopen, and append-only audit logs', async () => {
    const adminToken = await loginAs('admin@example.com', 'admin123');
    const org2ClientToken = await loginAs('client2@example.com', 'client123');
    const org1ClientToken = await loginAs('client-user@itbox.pro', 'client_user123');
    const netL1Token = await loginAs('agent-l1@itbox.pro', 'agent_l1123');
    const cyberL1Token = await loginAs('cyber-l1@itbox.pro', 'agent_l1123');
    const cyberL2Token = await loginAs('cyber-l2@itbox.pro', 'agent_l2123');

    // 1. Org-2 Client creates an unassigned MEDIUM ticket with attachment in dept-network
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${org2ClientToken}`)
      .field('title', 'Hardening Lifecycle Test Ticket')
      .field('description', 'Core switch uplink packet loss investigation')
      .field('chosenDeptId', 'dept-network')
      .field('priority', 'MEDIUM')
      .attach('files', Buffer.from('diagnostic log sample'), 'switch-diag.txt');

    assert.equal(createRes.status, 201);
    const ticketId = createRes.body.id;
    assert.ok(createRes.body.slaDeadline, 'Expected slaDeadline to be populated on creation');

    const detailRes = await request(app)
      .get(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${org2ClientToken}`);
    assert.equal(detailRes.status, 200);
    assert.ok(Array.isArray(detailRes.body.attachments) && detailRes.body.attachments.length === 1);
    const uploadedFilename = detailRes.body.attachments[0].storagePath || detailRes.body.attachments[0].s3Path;
    assert.ok(uploadedFilename);

    // 2. Cyber L1 fails closed when attempting to claim a dept-network ticket
    const badClaim = await request(app)
      .patch(`/api/tickets/${ticketId}/claim`)
      .set('Authorization', `Bearer ${cyberL1Token}`);
    assert.equal(badClaim.status, 403);

    // 3. Network L1 claims and then releases the ticket
    const claimRes = await request(app)
      .patch(`/api/tickets/${ticketId}/claim`)
      .set('Authorization', `Bearer ${netL1Token}`);
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.body.ticket.assignedToUserId, 'user-agent-l1');
    assert.equal(claimRes.body.ticket.status, 'IN_PROGRESS');

    const releaseRes = await request(app)
      .patch(`/api/tickets/${ticketId}/release`)
      .set('Authorization', `Bearer ${netL1Token}`)
      .send({ reason: 'Requires Cyber firewall inspection' });
    assert.equal(releaseRes.status, 200);
    assert.equal(releaseRes.body.ticket.assignedToUserId, null);
    assert.equal(releaseRes.body.ticket.status, 'OPEN');

    // Network L1 reclaims, then Admin reassigns department -> stale assignee cleared & status OPEN
    await request(app)
      .patch(`/api/tickets/${ticketId}/claim`)
      .set('Authorization', `Bearer ${netL1Token}`);

    const reassignRes = await request(app)
      .patch(`/api/tickets/${ticketId}/department`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ newDeptId: 'dept-cybersec' });
    assert.equal(reassignRes.status, 200);
    assert.equal(reassignRes.body.assignedDeptId, 'dept-cybersec');
    assert.equal(reassignRes.body.assignedToUserId, null);
    assert.equal(reassignRes.body.status, 'OPEN');

    // 4. Escalate priority to CRITICAL and verify SLA deadline tightens to ~1h from createdAt
    const prevDeadlineMs = new Date(reassignRes.body.slaDeadline).getTime();
    const escalateRes = await request(app)
      .put(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'CRITICAL' });
    assert.equal(escalateRes.status, 200);
    assert.equal(escalateRes.body.priority, 'CRITICAL');
    const newDeadlineMs = new Date(escalateRes.body.slaDeadline).getTime();
    assert.ok(newDeadlineMs < prevDeadlineMs, 'CRITICAL SLA deadline must be earlier than MEDIUM deadline');

    // 5. Cyber L2 resolves the ticket
    const resolveRes = await request(app)
      .patch(`/api/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${cyberL2Token}`)
      .send({ status: 'COMPLETED' });
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.body.status, 'COMPLETED');
    assert.ok(resolveRes.body.completedAt, 'completedAt must be recorded on resolution');

    // 6. Client submits 2-star CSAT and triggers reopen -> clears completedAt and sets status OPEN
    const csatRes = await request(app)
      .post('/api/csat')
      .set('Authorization', `Bearer ${org2ClientToken}`)
      .send({ ticketId, rating: 2, comment: 'Packet drops returned after patch', tags: ['Needs Follow-Up'] });
    assert.equal(csatRes.status, 201);

    const reopenRes = await request(app)
      .post(`/api/csat/${csatRes.body.id}/reopen`)
      .set('Authorization', `Bearer ${org2ClientToken}`)
      .send({ reason: 'Issue reoccurred' });
    assert.equal(reopenRes.status, 200);
    assert.equal(reopenRes.body.ticket.status, 'REOPENED');
    assert.equal(reopenRes.body.ticket.completedAt, null);

    // 7. Protected attachment access enforcement (401 unauth, 403 cross-tenant, 200 owner)
    const unauthUpload = await request(app).get(`/uploads/${uploadedFilename}`);
    assert.equal(unauthUpload.status, 401);

    const crossTenantUpload = await request(app)
      .get(`/uploads/${uploadedFilename}`)
      .set('Authorization', `Bearer ${org1ClientToken}`);
    assert.equal(crossTenantUpload.status, 403);

    const ownerUpload = await request(app)
      .get(`/uploads/${uploadedFilename}`)
      .set('Authorization', `Bearer ${org2ClientToken}`);
    assert.equal(ownerUpload.status, 200);
    assert.equal(ownerUpload.headers['x-content-type-options'], 'nosniff');

    // 8. Admin deletes ticket -> append-only auditLog retains deletion record
    const delRes = await request(app)
      .delete(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(delRes.status, 200);

    const auditEntries = await (prisma as any).auditLog.findMany({ where: { ticketId: Number(ticketId) } });
    assert.ok(
      auditEntries.some((a: any) => a.action === 'TICKET_DELETED'),
      'Expected append-only TICKET_DELETED audit record to persist after ticket deletion'
    );

    // Clean up local test upload artifact
    const fs = await import('fs');
    const path = await import('path');
    const candidate = path.join(process.cwd(), 'uploads', uploadedFilename);
    if (fs.existsSync(candidate)) fs.unlinkSync(candidate);
  });

  it('enforces minor-unit payment arithmetic, idempotency keys, overpayment/double-pay rejection, and byCurrency stats', async () => {
    const financeToken = await loginAs('finance@itbox.pro', 'finance123');
    const clientAdminToken = await loginAs('client@example.com', 'client_admin123');

    const invRes = await request(app)
      .post('/api/payments/invoices')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({
        amount: 300.3,
        currency: 'USD',
        clientId: 'user-client-1',
        dueDate: new Date(Date.now() + 7 * 86400000).toISOString(),
        description: 'Decimal precision test invoice',
      });
    assert.equal(invRes.status, 201);
    const invoiceId = invRes.body.id;

    // Partial payment with floating-point tricky decimal (100.10 of 300.30 -> 200.20 left)
    const pay1 = await request(app)
      .post(`/api/payments/invoices/${invoiceId}/pay`)
      .set('Authorization', `Bearer ${clientAdminToken}`)
      .set('Idempotency-Key', 'pay-idem-alpha')
      .send({ amount: 100.1, method: 'BANK_TRANSFER' });
    assert.equal(pay1.status, 201);
    assert.equal(pay1.body.totalPaid, 100.1);
    assert.equal(pay1.body.remainingBalance, 200.2);

    // Replay same Idempotency-Key -> returns 200 without double-charging
    const pay1Replay = await request(app)
      .post(`/api/payments/invoices/${invoiceId}/pay`)
      .set('Authorization', `Bearer ${clientAdminToken}`)
      .set('Idempotency-Key', 'pay-idem-alpha')
      .send({ amount: 100.1, method: 'BANK_TRANSFER' });
    assert.equal(pay1Replay.status, 200);
    assert.equal(pay1Replay.body.remainingBalance, 200.2);

    // Overpayment attempt -> 400
    const overpay = await request(app)
      .post(`/api/payments/invoices/${invoiceId}/pay`)
      .set('Authorization', `Bearer ${clientAdminToken}`)
      .send({ amount: 250.0, method: 'BANK_TRANSFER' });
    assert.equal(overpay.status, 400);
    assert.ok(String(overpay.body.error).includes('OVERPAYMENT_NOT_ALLOWED'));

    // Exact remaining balance -> PAID
    const settle = await request(app)
      .post(`/api/payments/invoices/${invoiceId}/pay`)
      .set('Authorization', `Bearer ${clientAdminToken}`)
      .send({ amount: 200.2, method: 'BANK_TRANSFER' });
    assert.equal(settle.status, 201);
    assert.equal(settle.body.remainingBalance, 0);

    // Subsequent payment attempt -> 409 INVOICE_ALREADY_PAID
    const doublePay = await request(app)
      .post(`/api/payments/invoices/${invoiceId}/pay`)
      .set('Authorization', `Bearer ${clientAdminToken}`)
      .send({ amount: 10, method: 'CASH' });
    assert.equal(doublePay.status, 409);
    assert.ok(String(doublePay.body.error).includes('INVOICE_ALREADY_PAID'));

    // Stats include USD currency breakdown
    const statsRes = await request(app)
      .get('/api/payments/stats')
      .set('Authorization', `Bearer ${financeToken}`);
    assert.equal(statsRes.status, 200);
    assert.ok(statsRes.body.byCurrency?.USD, 'Expected USD breakdown in payment stats');
    assert.ok(statsRes.body.byCurrency.USD.paidAmount >= 300.3);
  });

  it('prevents cross-tenant creation/updates on field-service/assets, blocks ADMIN -> SUPER_ADMIN elevation, and scopes analytics safely', async () => {
    const adminToken = await loginAs('admin@example.com', 'admin123');
    const clientAdminOrg1Token = await loginAs('client@example.com', 'client_admin123');

    // Cross-org work order creation blocked
    const badWorkOrder = await request(app)
      .post('/api/field-service')
      .set('Authorization', `Bearer ${clientAdminOrg1Token}`)
      .send({ organizationId: 'org-2', purpose: 'Cross-tenant probe' });
    assert.equal(badWorkOrder.status, 403);

    // Negative billableHours rejected
    const badHours = await request(app)
      .post('/api/field-service')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ organizationId: 'org-1', purpose: 'UPS check', billableHours: -5 });
    assert.equal(badHours.status, 400);

    // Cross-org asset creation blocked
    const badAsset = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${clientAdminOrg1Token}`)
      .send({ assetTag: 'BAD-999', name: 'Rogue Asset', organizationId: 'org-2' });
    assert.equal(badAsset.status, 403);

    // ADMIN cannot provision SUPER_ADMIN
    const badUser = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'rogue-super@itbox.pro', fullName: 'Rogue', role: 'SUPER_ADMIN' });
    assert.equal(badUser.status, 403);

    // Analytics organizationId filter works for ADMIN and cannot bypass scope for CLIENT_ADMIN
    const adminOrg1Analytics = await request(app)
      .get('/api/analytics/dashboard?organizationId=org-1')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminOrg1Analytics.status, 200);
    assert.ok(adminOrg1Analytics.body.kpis);

    const clientOrg2Attempt = await request(app)
      .get('/api/analytics/dashboard?organizationId=org-2')
      .set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert.equal(clientOrg2Attempt.status, 200);
    assert.equal(clientOrg2Attempt.body.kpis.openTickets.current, 0);
  });
});
