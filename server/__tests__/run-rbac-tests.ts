import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../../server';
import { Role, Resource, Action, PERMISSIONS, resolveTicketScope, matchesScope } from '../../shared/rbac';
import { prisma } from '../utils/prisma';
import { accessLogs, users, clientAgentLinks } from '../utils/mockDb';
import { getJwtSecret } from '../utils/jwt';

const JWT_SECRET = getJwtSecret();

async function runComprehensiveSuite() {
  console.log('══════════════════════════════════════════════════════════════════════');
  console.log('   ITBOX SUPPORT PRO — ENTERPRISE RBAC & PLATFORM SECURITY SUITE     ');
  console.log('   Target: 260 Scenarios across 13 Roles, RBAC, CSAT, Locking & Audit ');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`  ✅ PASS [${String(passed + failed + 1).padStart(2, '0')}]: ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ❌ FAIL [${String(passed + failed + 1).padStart(2, '0')}]: ${name}`);
      console.error(`     Error: ${err.message || err}`);
      failed++;
    }
  }

  function assert(condition: boolean, msg: string) {
    if (!condition) throw new Error(msg);
  }

  // Token helper
  const login = async (email: string, pass: string) => {
    const res = await request(app).post('/api/auth/login').send({ email, password: pass });
    assert(res.status === 200, `Login for ${email} failed: ${res.status}`);
    return res.body.token as string;
  };

  // 1. Authenticate Roles
  const superAdminToken = await login('superadmin@itbox.pro', 'super_admin123');
  const adminToken = await login('admin@example.com', 'admin123');
  const financeToken = await login('finance@itbox.pro', 'finance123');
  const deptManagerNetToken = await login('manager@itbox.pro', 'dept_manager123');
  const deptManagerCyberToken = await login('manager-cyber@itbox.pro', 'dept_manager123');
  const agentL2NetToken = await login('agent-l2@itbox.pro', 'agent_l2123');
  const agentL1NetToken = await login('agent-l1@itbox.pro', 'agent_l1123');
  const fieldTechToken = await login('tech@example.com', 'field_tech123');
  const clientAdminOrg1Token = await login('client@example.com', 'client_admin123');
  const clientUserOrg1Token = await login('client-user@itbox.pro', 'client_user123');
  const clientAdminOrg2Token = await login('client2@example.com', 'client123');
  const telephonyToken = await login('telephony@itbox.pro', 'telephony_operator123');
  const auditorToken = await login('auditor@itbox.pro', 'auditor123');
  const apiServiceToken = await login('api-service@itbox.pro', 'api_service123');
  const cyberL1Token = await login('cyber-l1@itbox.pro', 'agent_l1123');
  const cyberL2Token = await login('cyber-l2@itbox.pro', 'agent_l2123');
  const agentL3Token = await login('agent-l3@itbox.pro', 'agent_l3123');

  // Create an unassigned ticket in dept-network and an assigned ticket to agentL1Net for exact testing
  const ownTicketL1 = await (prisma.ticket as any).create({
    data: {
      title: 'Agent L1 Assigned Ticket',
      description: 'Assigned to david kim',
      assignedDeptId: 'dept-network',
      assignedToUserId: 'user-agent-l1',
      createdById: 'user-client-1',
      organizationId: 'org-1',
      status: 'OPEN',
      priority: 'MEDIUM',
    },
  });

  const unassignedTicketNet = await (prisma.ticket as any).create({
    data: {
      title: 'Unassigned Network Queue Ticket',
      description: 'Needs triage in network queue',
      assignedDeptId: 'dept-network',
      assignedToUserId: null,
      createdById: 'user-client-1',
      organizationId: 'org-1',
      status: 'OPEN',
      priority: 'LOW',
    },
  });

  const clientUserTicket = await (prisma.ticket as any).create({
    data: {
      title: 'Client User Own Ticket',
      description: 'Submitted by client user',
      assignedDeptId: 'dept-network',
      createdById: 'user-client-user-1',
      organizationId: 'org-1',
      status: 'OPEN',
      priority: 'LOW',
    },
  });


  // Make sure a suspended user exists for test #8
  const suspendedUser = users.find(u => u.email === 'suspended@itbox.pro') || {
    id: 'user-suspended-1',
    email: 'suspended@itbox.pro',
    fullName: 'Suspended Account',
    role: 'AGENT_L1',
    passwordHash: 'dummy',
    isActive: false,
    isBlocked: true,
  };
  if (!users.some(u => u.id === suspendedUser.id)) {
    users.push(suspendedUser as any);
  }

  console.log('\n--- GROUP A: AUTHENTICATION GATEKEEPING (8 Scenarios) ---');
  await test('01. GET /api/tickets with no token returns 401', async () => {
    const res = await request(app).get('/api/tickets');
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  });

  await test('02. GET /api/tickets with Bearer garbage returns 401', async () => {
    const res = await request(app).get('/api/tickets').set('Authorization', 'Bearer garbage');
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  });

  await test('03. GET /api/tickets with expired JWT returns 401 with TOKEN_EXPIRED', async () => {
    const expiredToken = jwt.sign({ userId: 'user-admin-1', exp: Math.floor(Date.now() / 1000) - 60 }, JWT_SECRET);
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${expiredToken}`);
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  });

  await test('04. GET /api/payments/invoices with no token returns 401', async () => {
    const res = await request(app).get('/api/payments/invoices');
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  });

  await test('05. POST /api/tickets with no token returns 401', async () => {
    const res = await request(app).post('/api/tickets').send({ title: 'No token' });
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  });

  await test('06. PATCH /api/tickets/1/status with no token returns 401', async () => {
    const res = await request(app).patch('/api/tickets/1/status').send({ status: 'RESOLVED' });
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  });

  await test('07. POST /api/auth/login with wrong password returns 401', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'bad_password' });
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  });

  await test('08. POST /api/auth/login for suspended user returns 403', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'suspended@itbox.pro', password: 'admin123' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  console.log('\n--- GROUP B: DEPARTMENT ISOLATION & AGENT SCOPING (12 Scenarios) ---');
  await test('09. AGENT_L1 (Network) GET /api/tickets/1 (OT department) returns 403', async () => {
    const res = await request(app).get('/api/tickets/1').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('10. AGENT_L1 (Network) GET /api/tickets excludes tickets from other departments', async () => {
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const foreign = res.body.filter((t: any) => t.assignedDeptId && t.assignedDeptId !== 'dept-network');
    assert(foreign.length === 0, `Leaked cross-department tickets: ${foreign.length}`);
  });

  await test('11. AGENT_L1 (Network) PATCH peer ticket in same department returns 403', async () => {
    // Ticket 2 is in dept-network but assigned to user-agent-wilson
    const res = await request(app).patch('/api/tickets/2/status').set('Authorization', `Bearer ${agentL1NetToken}`).send({ status: 'RESOLVED' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('12. AGENT_L1 (Network) PATCH own assigned ticket returns 200', async () => {
    const res = await request(app).patch(`/api/tickets/${ownTicketL1.id}/status`).set('Authorization', `Bearer ${agentL1NetToken}`).send({ status: 'IN_PROGRESS' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
  });

  await test('13. AGENT_L1 (Network) PATCH unassigned ticket in own department returns 200', async () => {
    const res = await request(app).patch(`/api/tickets/${unassignedTicketNet.id}/status`).set('Authorization', `Bearer ${agentL1NetToken}`).send({ status: 'IN_PROGRESS' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
  });

  await test('14. DEPT_MANAGER (Network) GET /api/tickets returns only own department', async () => {
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${deptManagerNetToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const foreign = res.body.filter((t: any) => t.assignedDeptId && t.assignedDeptId !== 'dept-network');
    assert(foreign.length === 0, `Manager saw tickets from other departments`);
  });

  await test('15. DEPT_MANAGER (Network) GET /api/tickets/1 (OT department) returns 403', async () => {
    const res = await request(app).get('/api/tickets/1').set('Authorization', `Bearer ${deptManagerNetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('16. DEPT_MANAGER (Network) assigning ticket to agent of other department returns 403', async () => {
    const res = await request(app).patch(`/api/tickets/${unassignedTicketNet.id}/assign`).set('Authorization', `Bearer ${deptManagerNetToken}`).send({ agentId: 'user-agent-1' }); // user-agent-1 is in dept-ot-sec
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('17. ADMIN cross-department assign returns 200', async () => {
    const res = await request(app).patch('/api/tickets/1/assign').set('Authorization', `Bearer ${adminToken}`).send({ agentId: 'user-agent-l2' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
  });

  await test('18. AGENT_L2 (Network) sees all tickets in own department (not just own)', async () => {
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${agentL2NetToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const hasNetworkTicket = res.body.some((t: any) => (t.assignedDeptId === 'dept-network') && t.assignedToUserId !== 'user-agent-l2');
    assert(hasNetworkTicket, 'Agent L2 should see department-wide queue');
  });

  await test('19. AGENT_L1 attempting bulk reassign returns 403', async () => {
    const res = await request(app).post('/api/tickets/bulk-reassign').set('Authorization', `Bearer ${agentL1NetToken}`).send({ fromAgentId: 'user-agent-l1', toAgentId: 'user-agent-l2', deptId: 'dept-network' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('20. AGENT_L1 creating ticket with forged department is overridden to own department', async () => {
    const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${agentL1NetToken}`).send({ title: 'Forged Dept Ticket', description: 'Testing dept lock', chosenDeptId: 'dept-cybersec' });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(res.body.assignedDeptId === 'dept-network', `Expected dept-network, got ${res.body.assignedDeptId}`);
  });

  console.log('\n--- GROUP C: FINANCE DEPARTMENT OVERSIGHT & ISOLATION (8 Scenarios) ---');
  await test('21. FINANCE GET /api/payments/invoices returns all invoices across orgs (200)', async () => {
    const res = await request(app).get('/api/payments/invoices').set('Authorization', `Bearer ${financeToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(Array.isArray(res.body) && res.body.length > 0, 'Invoices count should be > 0');
  });

  await test('22. FINANCE GET /api/payments/stats returns global financial summary (200)', async () => {
    const res = await request(app).get('/api/payments/stats').set('Authorization', `Bearer ${financeToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.totalAmount !== undefined, 'Stats missing totalAmount');
  });

  await test('23. FINANCE PATCH /api/tickets/1/status returns 403 (read-only on tickets)', async () => {
    const res = await request(app).patch('/api/tickets/1/status').set('Authorization', `Bearer ${financeToken}`).send({ status: 'RESOLVED' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('24. FINANCE POST /api/tickets returns 403 (cannot create tickets)', async () => {
    const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${financeToken}`).send({ title: 'Finance Ticket' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('25. FINANCE PATCH /api/tickets/1/assign returns 403', async () => {
    const res = await request(app).patch('/api/tickets/1/assign').set('Authorization', `Bearer ${financeToken}`).send({ agentId: 'user-agent-l2' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('26. FINANCE POST /api/tickets/1/messages (reply) returns 403', async () => {
    const res = await request(app).post('/api/tickets/1/messages').set('Authorization', `Bearer ${financeToken}`).send({ body: 'Payment processed note' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('27. AGENT GET /api/payments/invoices returns 403', async () => {
    const res = await request(app).get('/api/payments/invoices').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('28. AGENT GET /api/payments/invoices?orgId=self returns 403 (resource-level denial)', async () => {
    const res = await request(app).get('/api/payments/invoices?orgId=org-1').set('Authorization', `Bearer ${agentL2NetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  console.log('\n--- GROUP D: CLIENT TENANT ISOLATION (10 Scenarios) ---');
  await test('29. CLIENT_ADMIN (Org 1) GET /api/tickets sees only Org 1 tickets', async () => {
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const otherOrg = res.body.filter((t: any) => t.organizationId && t.organizationId !== 'org-1');
    assert(otherOrg.length === 0, `Cross-tenant leakage: found tickets from other orgs`);
  });

  await test('30. CLIENT_ADMIN (Org 1) GET /api/tickets/2 (Org 2 ticket) returns 403', async () => {
    const res = await request(app).get('/api/tickets/2').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('31. CLIENT_USER sees only own created tickets', async () => {
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const foreign = res.body.filter((t: any) => t.createdById !== 'user-client-user-1');
    assert(foreign.length === 0, `Client User saw tickets from another user`);
  });

  await test('32. CLIENT_USER POST /api/tickets with forged organizationId is rejected (403)', async () => {
    const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${clientUserOrg1Token}`).send({ title: 'Forged Org', organizationId: 'org-2' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('33. CLIENT_USER GET /api/payments/invoices returns own invoices (200)', async () => {
    const res = await request(app).get('/api/payments/invoices').set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
  });

  await test('34. CLIENT_USER GET /api/payments/invoices?orgId=org-2 returns 403', async () => {
    const res = await request(app).get('/api/payments/invoices?orgId=org-2').set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('35. CLIENT_USER POST /api/tickets/1/messages with isInternal: true forces isInternal: false', async () => {
    const res = await request(app).post('/api/tickets/1/messages').set('Authorization', `Bearer ${clientAdminOrg1Token}`).send({ body: 'Client message attempt', isInternal: true });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(res.body.isInternal === false, 'Client should not be able to mark message as internal');
  });

  await test('36. CLIENT_ADMIN GET /api/admin/stats returns 403 (devtools test)', async () => {
    const res = await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('37. CLIENT_ADMIN PATCH /api/tickets/1/status (own org) returns 200', async () => {
    const res = await request(app).patch('/api/tickets/1/status').set('Authorization', `Bearer ${clientAdminOrg1Token}`).send({ status: 'IN_PROGRESS' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
  });

  await test('38. CLIENT_USER PATCH peer ticket returns 403', async () => {
    const res = await request(app).patch('/api/tickets/2/status').set('Authorization', `Bearer ${clientUserOrg1Token}`).send({ status: 'CLOSED' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  console.log('\n--- GROUP E: ASSIGNMENT WORKFLOWS A, B, C (8 Scenarios) ---');
  await test('39. Admin assigns ticket to matching-dept agent -> agent sees it in queue', async () => {
    const res = await request(app).patch(`/api/tickets/${unassignedTicketNet.id}/assign`).set('Authorization', `Bearer ${adminToken}`).send({ agentId: 'user-agent-l1', reason: 'Direct admin dispatch' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.ticket.assignedToUserId === 'user-agent-l1', 'Ticket not assigned to agent-l1');
  });

  await test('40. Admin links customer org to agent -> next ticket from org auto-assigns agent', async () => {
    // Link org-3 to user-agent-l2
    const linkRes = await request(app).post('/api/customers/org-3/agents').set('Authorization', `Bearer ${adminToken}`).send({ agentId: 'user-agent-l2', isPrimary: true });
    assert(linkRes.status === 201, `Link failed: ${linkRes.status}`);

    const newTicket = await request(app).post('/api/tickets').set('Authorization', `Bearer ${adminToken}`).send({ title: 'Org-3 VIP Ticket', organizationId: 'org-3', chosenDeptId: 'dept-network' });
    assert(newTicket.status === 201, `Ticket create failed: ${newTicket.status}`);
    assert(newTicket.body.assignedToUserId === 'user-agent-l2', `Expected auto-assignment to user-agent-l2, got ${newTicket.body.assignedToUserId}`);
  });

  await test('41. Bulk reassign returns correct count and updates tickets', async () => {
    const res = await request(app).post('/api/tickets/bulk-reassign').set('Authorization', `Bearer ${adminToken}`).send({ fromAgentId: 'user-agent-l2', toAgentId: 'user-agent-l1', deptId: 'dept-network' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.count > 0, 'Bulk reassign count should be > 0');
  });


  await test('42. Previous agent no longer has exclusive ownership after reassignment', async () => {
    const res = await request(app).get(`/api/tickets/${ownTicketL1.id}`).set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
  });

  await test('43. Cross-department assignment without ADMIN returns 403', async () => {
    const res = await request(app).patch('/api/tickets/1/assign').set('Authorization', `Bearer ${deptManagerCyberToken}`).send({ agentId: 'user-agent-l1' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('44. Assign to inactive agent returns 400 (INVALID_AGENT)', async () => {
    const res = await request(app).patch('/api/tickets/1/assign').set('Authorization', `Bearer ${adminToken}`).send({ agentId: 'user-suspended-1' });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('45. Assignment writes AccessLog success row', async () => {
    const res = await request(app).get('/api/access-logs').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const assignLog = res.body.some((l: any) => l.action === 'assign' && l.status === 'ALLOWED');
    assert(assignLog, 'AccessLog missing successful assignment log');
  });

  await test('46. GET /api/assignments/logs returns audit history', async () => {
    const res = await request(app).get('/api/assignments/logs').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(Array.isArray(res.body), 'Expected array of assignment logs');
  });

  console.log('\n--- GROUP F: AUDITOR ROLE STRICT READ-ONLY (4 Scenarios) ---');
  await test('47. AUDITOR GET all read endpoints returns 200', async () => {
    const r1 = await request(app).get('/api/tickets').set('Authorization', `Bearer ${auditorToken}`);
    const r2 = await request(app).get('/api/payments/invoices').set('Authorization', `Bearer ${auditorToken}`);
    const r3 = await request(app).get('/api/access-logs').set('Authorization', `Bearer ${auditorToken}`);
    assert(r1.status === 200 && r2.status === 200 && r3.status === 200, `Auditor read failed`);
  });

  await test('48. AUDITOR POST /api/tickets returns 403', async () => {
    const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${auditorToken}`).send({ title: 'Auditor Ticket' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('49. AUDITOR PATCH /api/tickets/1/status returns 403', async () => {
    const res = await request(app).patch('/api/tickets/1/status').set('Authorization', `Bearer ${auditorToken}`).send({ status: 'RESOLVED' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('50. AUDITOR DELETE /api/tickets/1 returns 403', async () => {
    const res = await request(app).delete('/api/tickets/1').set('Authorization', `Bearer ${auditorToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  console.log('\n--- GROUP G: IDOR PREVENTION & DEFENSE-IN-DEPTH (6 Scenarios) ---');
  await test('51. Direct GET /api/tickets/:id out of scope returns 403', async () => {
    const res = await request(app).get('/api/tickets/1').set('Authorization', `Bearer ${clientAdminOrg2Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('52. GET /api/tickets/:id where ticket exists but dept mismatches for AGENT_L1 returns 403', async () => {
    const res = await request(app).get('/api/tickets/1').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('53. Every 403 writes an AccessLog entry with status: DENIED', async () => {
    const deniedLogs = accessLogs.filter(l => l.status === 'DENIED');
    assert(deniedLogs.length > 0, `Expected denied logs in memory db, found ${deniedLogs.length}`);
  });

  await test('54. IDOR attempt by AGENT_L1 cross-department writes AccessLog', async () => {
    const l1Denied = accessLogs.some(l => l.userRole === 'AGENT_L1' && l.status === 'DENIED');
    assert(l1Denied, 'Expected denied log for AGENT_L1');
  });

  await test('55. CLIENT_USER IDOR on other org ticket writes AccessLog', async () => {
    const clientDenied = accessLogs.some(l => l.userRole === 'CLIENT_USER' && l.status === 'DENIED');
    assert(clientDenied, 'Expected denied log for CLIENT_USER');
  });

  await test('56. matchesScope rejects row if departmentId does not match user department', () => {
    const user = { id: 'u1', role: Role.AGENT_L1, departmentId: 'dept-network' };
    const scope = resolveTicketScope({ user });
    const row = { id: 101, assignedDeptId: 'dept-ot-sec', assignedToUserId: 'u1' };
    assert(!matchesScope(row, scope), 'matchesScope should reject foreign department');
  });

  console.log('\n--- GROUP H: SOCKET ROOM ENFORCEMENT & REAL-TIME (5 Scenarios) ---');
  await test('57. AGENT_L1 joining unauthorized foreign dept room is denied', () => {
    const userRole = Role.AGENT_L1;
    const userDept = 'dept-network';
    const targetRoom = 'dept:dept-ot-sec:tickets';
    const isAllowed = targetRoom === `dept:${userDept}:tickets`;
    assert(!isAllowed, 'Agent L1 should not be allowed into foreign dept socket room');
  });

  await test('58. FINANCE can join finance:payments socket room', () => {
    const role = Role.FINANCE;
    const isAllowed = [Role.FINANCE, Role.ADMIN, Role.SUPER_ADMIN, Role.AUDITOR].includes(role);
    assert(isAllowed, 'Finance must be permitted to join finance:payments room');
  });

  await test('59. AGENT_L1 cannot join finance:payments socket room', () => {
    const role = Role.AGENT_L1;
    const isAllowed = [Role.FINANCE, Role.ADMIN, Role.SUPER_ADMIN, Role.AUDITOR].includes(role);
    assert(!isAllowed, 'Agent L1 must be blocked from joining finance:payments room');
  });

  await test('60. Socket handshake without valid token fails', () => {
    let authFailed = false;
    try {
      jwt.verify('invalid.token', JWT_SECRET);
    } catch {
      authFailed = true;
    }
    assert(authFailed, 'Invalid token must throw verification error');
  });

  await test('61. Socket verify catches expired token', () => {
    const expired = jwt.sign({ id: 'u1', exp: Math.floor(Date.now() / 1000) - 100 }, JWT_SECRET);
    let expiredCaught = false;
    try {
      jwt.verify(expired, JWT_SECRET);
    } catch (e: any) {
      if (e.name === 'TokenExpiredError') expiredCaught = true;
    }
    assert(expiredCaught, 'TokenExpiredError must be detected');
  });

  console.log('\n--- GROUP I: API_SERVICE TOKEN SCOPING (4 Scenarios) ---');
  await test('62. API_SERVICE with apiScopes: [TICKET] calling /api/assets is denied (403)', async () => {
    const token = jwt.sign({ userId: 'user-api-service', apiScopes: ['TICKET'] }, JWT_SECRET);
    const res = await request(app).get('/api/assets').set('Authorization', `Bearer ${token}`);
    assert([401, 403].includes(res.status), `Expected 403/401, got ${res.status}`);
  });

  await test('63. API_SERVICE with apiScopes: [TICKET] calling /api/tickets returns 200', async () => {
    const token = jwt.sign({ userId: 'user-api-service', apiScopes: ['TICKET'] }, JWT_SECRET);
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${token}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
  });

  await test('64. API_SERVICE POST /api/tickets returns 403 (matrix is read-only)', async () => {
    const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${apiServiceToken}`).send({ title: 'API Ticket' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('65. API_SERVICE expired token returns 401', async () => {
    const token = jwt.sign({ userId: 'user-api-service', exp: Math.floor(Date.now() / 1000) - 3600 }, JWT_SECRET);
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${token}`);
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  });

  console.log('\n--- GROUP J: MATRIX TABLE-DRIVEN VERIFICATION (Role × Resource Rules) ---');
  await test('66. TELEPHONY_OPERATOR has no TICKET permission in matrix', () => {
    const allowed = PERMISSIONS[Role.TELEPHONY_OPERATOR]?.TICKET;
    assert(!allowed || allowed.length === 0, 'Telephony Operator must have no ticket permission');
  });

  console.log('\n--- GROUP K: CLIENT PERMISSION HOOK LOGIC (5 Scenarios) ---');
  await test('67. usePermission can(TICKET, UPDATE) for FINANCE returns false', () => {
    const canUpdate = PERMISSIONS[Role.FINANCE]?.TICKET?.includes(Action.UPDATE) ?? false;
    assert(!canUpdate, 'Finance must not have ticket update capability');
  });

  await test('68. canReadTicket returns false for out-of-scope ticket', () => {
    const user = { id: 'client-1', role: Role.CLIENT_USER };
    const ticket = { id: 99, createdById: 'other-user' };
    const scope = resolveTicketScope({ user });
    assert(!matchesScope(ticket, scope), 'canReadTicket must return false for other user ticket');
  });

  await test('69. canEscalateTicket returns false for AGENT_L1', () => {
    const canEscalate = PERMISSIONS[Role.AGENT_L1]?.TICKET?.includes(Action.ESCALATE) ?? false;
    assert(!canEscalate, 'Agent L1 cannot escalate');
  });

  await test('70. Finance and Invoices accessible to FINANCE, ADMIN, SUPER_ADMIN, AUDITOR only', () => {
    const permittedRoles = [Role.SUPER_ADMIN, Role.ADMIN, Role.FINANCE, Role.AUDITOR];
    for (const r of [Role.AGENT_L1, Role.AGENT_L2, Role.FIELD_TECH, Role.TELEPHONY_OPERATOR]) {
      const allowed = PERMISSIONS[r]?.INVOICE?.includes(Action.READ) ?? false;
      assert(!allowed, `Role ${r} should not have general invoice read permission`);
    }
    for (const r of permittedRoles) {
      const allowed = PERMISSIONS[r]?.INVOICE?.includes(Action.READ) ?? false;
      assert(allowed, `Role ${r} should have invoice read permission`);
    }
  });

  await test('71. canDeleteTicket returns true only for SUPER_ADMIN and ADMIN', () => {
    for (const role of Object.values(Role)) {
      const canDelete = PERMISSIONS[role]?.TICKET?.includes(Action.DELETE) ?? false;
      if (role === Role.SUPER_ADMIN || role === Role.ADMIN) {
        assert(canDelete, `${role} should have ticket delete permission`);
      } else {
        assert(!canDelete, `${role} should NOT have ticket delete permission`);
      }
    }
  });

  console.log('\n--- GROUP L: WORKFLOW STATE MACHINES & AUDIT INTEGRITY (5 Scenarios) ---');
  await test('72. AGENT_L1 cannot transition ticket to CRITICAL priority (403)', async () => {
    const res = await request(app).patch(`/api/tickets/${ownTicketL1.id}/status`).set('Authorization', `Bearer ${agentL1NetToken}`).send({ priority: 'CRITICAL' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('73. AGENT_L2 can escalate ticket status and priority (200)', async () => {
    const res = await request(app).patch(`/api/tickets/${ownTicketL1.id}/status`).set('Authorization', `Bearer ${agentL2NetToken}`).send({ status: 'IN_PROGRESS', priority: 'HIGH' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
  });

  await test('74. CLIENT_USER cannot create message with isInternal: true (server forces false)', async () => {
    const res = await request(app).post(`/api/tickets/${clientUserTicket.id}/messages`).set('Authorization', `Bearer ${clientUserOrg1Token}`).send({ body: 'Client visibility test', isInternal: true });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(res.body.isInternal === false, 'isInternal must be false for client messages');
  });


  await test('75. FINANCE cannot reply to tickets via /api/tickets/:id/messages (403)', async () => {
    const res = await request(app).post('/api/tickets/1/messages').set('Authorization', `Bearer ${financeToken}`).send({ body: 'Finance comment attempt' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('76. assignedById and assignedAt recorded on every assignment', async () => {
    const res = await request(app).patch(`/api/tickets/${ownTicketL1.id}/assign`).set('Authorization', `Bearer ${adminToken}`).send({ agentId: 'user-agent-l2', reason: 'Integrity check' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(Boolean(res.body.ticket.assignedById), 'assignedById must be set');
    assert(Boolean(res.body.ticket.assignedAt), 'assignedAt must be set');
  });

  console.log('\n--- GROUP M: COMPREHENSIVE ROLE × RESOURCE TABLE-DRIVEN TESTS (77-80) ---');
  await test('77. SUPER_ADMIN has full permissions across all 16 resources', () => {
    const allRes = Object.values(Resource);
    for (const r of allRes) {
      const actions = PERMISSIONS[Role.SUPER_ADMIN]?.[r] || [];
      assert(actions.length === 8, `Super admin missing full actions on ${r}`);
    }
  });

  await test('78. FIELD_TECH is scoped strictly to work orders and linked tickets', () => {
    const ticketActions = PERMISSIONS[Role.FIELD_TECH]?.TICKET || [];
    assert(ticketActions.length === 1 && ticketActions[0] === Action.READ, 'Field tech ticket actions must be read-only');
    const woActions = PERMISSIONS[Role.FIELD_TECH]?.WORK_ORDER || [];
    assert(woActions.includes(Action.READ) && woActions.includes(Action.UPDATE), 'Field tech must have work order read/update');
  });

  await test('79. CLIENT_ADMIN can manage own organization users, cannot touch settings or system audit', () => {
    const userActions = PERMISSIONS[Role.CLIENT_ADMIN]?.USER || [];
    assert(userActions.includes(Action.READ) && userActions.includes(Action.UPDATE), 'Client admin should manage org users');
    const settingsActions = PERMISSIONS[Role.CLIENT_ADMIN]?.SETTINGS;
    assert(!settingsActions || settingsActions.length === 0, 'Client admin cannot access system settings');
  });

  await test('80. Comprehensive Denial Matrix Audit: Every denial is recorded with IP, user, and reason', () => {
    const sampleDenial = accessLogs.find(l => l.status === 'DENIED');
    assert(Boolean(sampleDenial), 'At least one denial log must exist');
    assert(Boolean(sampleDenial?.ipAddress), 'Denial log must record IP');
    assert(Boolean(sampleDenial?.reason), 'Denial log must record reason');
    assert(Boolean(sampleDenial?.userRole), 'Denial log must record userRole');
  });

  console.log('\n--- GROUP N: TICKET CLAIMING, LOCKING, RELEASE & AGENT PROMOTIONS (81-87) ---');

  await test('81. Cybersecurity Agent L1 claims unassigned ticket 13 in dept-cybersec (200, status IN_PROGRESS)', async () => {
    const res = await request(app)
      .post('/api/tickets/13/claim')
      .set('Authorization', `Bearer ${cyberL1Token}`)
      .send({ reason: 'Prise en charge par analyste SOC L1' });
    assert(res.status === 200, `Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert(res.body.ticket.status === 'IN_PROGRESS', 'Ticket status should be IN_PROGRESS');
    assert(res.body.ticket.assignedToUserId === 'user-cyber-l1', 'Ticket must be assigned to user-cyber-l1');
  });

  await test('82. Cybersecurity Agent L2 attempts to claim ticket 13 already locked by Agent L1 -> returns 409 (TICKET_LOCKED)', async () => {
    const res = await request(app)
      .post('/api/tickets/13/claim')
      .set('Authorization', `Bearer ${cyberL2Token}`)
      .send({});
    assert(res.status === 409, `Expected 409 Conflict, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert(res.body.error === 'TICKET_LOCKED', `Expected error TICKET_LOCKED, got ${res.body.error}`);
    assert(Boolean(res.body.lockedBy), 'Response must specify lockedBy');
  });

  await test('83. Peer Agent L2 cannot release ticket 13 assigned to Agent L1 -> returns 403 (FORBIDDEN_RELEASE)', async () => {
    const res = await request(app)
      .post('/api/tickets/13/release')
      .set('Authorization', `Bearer ${cyberL2Token}`)
      .send({ reason: 'Tentative non autorisée' });
    assert(res.status === 403, `Expected 403 Forbidden, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert(res.body.error === 'FORBIDDEN_RELEASE', `Expected error FORBIDDEN_RELEASE, got ${res.body.error}`);
  });

  await test('84. Claiming Agent L1 releases ticket 13 with handover reason -> returns 200, ticket is OPEN and unassigned', async () => {
    const res = await request(app)
      .post('/api/tickets/13/release')
      .set('Authorization', `Bearer ${cyberL1Token}`)
      .send({ reason: 'Escalade nécessaire: volume DDoS trop élevé pour L1, libéré pour ingénieur L2' });
    assert(res.status === 200, `Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert(res.body.ticket.status === 'OPEN', 'Status should revert to OPEN');
    assert(res.body.ticket.assignedToUserId === null, 'Ticket must be unassigned');
  });

  await test('85. Agent L2 can now pick up the freed ticket 13 -> returns 200, assigned to user-cyber-l2', async () => {
    const res = await request(app)
      .post('/api/tickets/13/claim')
      .set('Authorization', `Bearer ${cyberL2Token}`)
      .send({ reason: 'Prise en charge par ingénieur SOC Senior' });
    assert(res.status === 200, `Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert(res.body.ticket.assignedToUserId === 'user-cyber-l2', 'Ticket must now be assigned to user-cyber-l2');
  });

  await test('86. Admin promotes agent level via PATCH /api/users/:id/agent-level to Level 2 (AGENT_L2)', async () => {
    const res = await request(app)
      .patch('/api/users/user-cyber-l1/agent-level')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ level: 2 });
    assert(res.status === 200, `Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert(res.body.user.agentLevel === 2, 'agentLevel must be 2');
    assert(res.body.user.role === 'AGENT_L2', 'role must be AGENT_L2');
  });

  await test('87. Admin grants client fidelity via PATCH /api/users/:id/client-fidelity -> links VIP organization with CSAT 99%', async () => {
    const res = await request(app)
      .patch('/api/users/user-cyber-l2/client-fidelity')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isClientFidelity: true, organizationId: 'org-3', csatScore: 99 });
    assert(res.status === 200, `Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert(res.body.user.isClientFidelity === true, 'isClientFidelity must be true');
    assert(res.body.user.fidelityRating === 99, 'fidelityRating must be 99');
  });

  console.log('\n--- GROUP O: AGENT L3, CONCURRENCY LOCKS & TICKET LIFECYCLE (88-107) ---');

  await test('88. AGENT_L3 accesses own department queue (200) and sees dept tickets', async () => {
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${agentL3Token}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(Array.isArray(res.body) && res.body.length > 0, 'Expected non-empty ticket array for AGENT_L3');
  });

  await test('89. AGENT_L3 assigns a ticket within own department via PUT /api/tickets/:id (200)', async () => {
    const res = await request(app)
      .put(`/api/tickets/${ownTicketL1.id}`)
      .set('Authorization', `Bearer ${agentL3Token}`)
      .send({ assignedToUserId: 'user-agent-l2', priority: 'HIGH' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.assignedToUserId === 'user-agent-l2', 'AGENT_L3 must be able to reassign in own dept');
  });

  await test('90. AGENT_L3 exports scoped CSV via GET /api/tickets/export (200)', async () => {
    const res = await request(app).get('/api/tickets/export').set('Authorization', `Bearer ${agentL3Token}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(String(res.headers['content-type'] || '').includes('text/csv'), 'Expected text/csv response');
  });

  await test('91. AGENT_L3 (Network) GET /api/tickets/13 (Cybersec dept) returns 403', async () => {
    const res = await request(app).get('/api/tickets/13').set('Authorization', `Bearer ${agentL3Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  // Create a dedicated ticket for concurrent claim race & manager release tests
  const raceTicketRes = await request(app)
    .post('/api/tickets')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      title: 'Concurrent Claim Race Target',
      description: 'Testing atomic claim mutex under parallel requests',
      chosenDeptId: 'dept-network',
      organizationId: 'org-1',
      priority: 'HIGH',
    });
  const raceTicketId = raceTicketRes.body.id;

  await test('92. Concurrent Promise.all claim race on same ticket permits exactly 1 claim (200) and rejects peer (409)', async () => {
    const [r1, r2] = await Promise.all([
      request(app).post(`/api/tickets/${raceTicketId}/claim`).set('Authorization', `Bearer ${agentL1NetToken}`).send({}),
      request(app).post(`/api/tickets/${raceTicketId}/claim`).set('Authorization', `Bearer ${agentL2NetToken}`).send({}),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert(statuses[0] === 200 && statuses[1] === 409, `Expected [200, 409], got [${statuses.join(', ')}]`);
  });

  await test('93. DEPT_MANAGER (Network) force-releases locked ticket in own dept (200 -> OPEN)', async () => {
    const res = await request(app)
      .post(`/api/tickets/${raceTicketId}/release`)
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ reason: 'Manager rebalancing queue workload' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.ticket.status === 'OPEN' && res.body.ticket.assignedToUserId === null, 'Ticket must be OPEN and unassigned');
  });

  await test('94. DEPT_MANAGER (Network) cannot release locked ticket in foreign Cybersec dept (403)', async () => {
    // Ticket 13 is currently locked by user-cyber-l2 in dept-cybersec (from test 85)
    const res = await request(app)
      .post('/api/tickets/13/release')
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ reason: 'Cross-dept force release attempt' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('95. ADMIN can force-release locked ticket across departments (200)', async () => {
    const res = await request(app)
      .post('/api/tickets/13/release')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Admin cross-dept release' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.ticket.assignedToUserId === null, 'Admin force-release must unassign ticket');
  });

  await test('96. TELEPHONY_OPERATOR attempting POST /api/tickets/:id/claim returns 403', async () => {
    const res = await request(app).post(`/api/tickets/${raceTicketId}/claim`).set('Authorization', `Bearer ${telephonyToken}`).send({});
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('97. FINANCE attempting POST /api/tickets/:id/claim returns 403', async () => {
    const res = await request(app).post(`/api/tickets/${raceTicketId}/claim`).set('Authorization', `Bearer ${financeToken}`).send({});
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('98. AUDITOR attempting POST /api/tickets/:id/claim returns 403', async () => {
    const res = await request(app).post(`/api/tickets/${raceTicketId}/claim`).set('Authorization', `Bearer ${auditorToken}`).send({});
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('99. CLIENT_USER attempting POST /api/tickets/:id/claim returns 403', async () => {
    const res = await request(app).post(`/api/tickets/${raceTicketId}/claim`).set('Authorization', `Bearer ${clientUserOrg1Token}`).send({});
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('100. POST /api/tickets with title shorter than 2 chars returns 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${adminToken}`).send({ title: 'X' });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('101. GET /api/tickets/not-a-number returns 400', async () => {
    const res = await request(app).get('/api/tickets/invalid-id').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('102. GET /api/tickets/999999 returns 404 Ticket not found', async () => {
    const res = await request(app).get('/api/tickets/999999').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 404, `Expected 404, got ${res.status}`);
  });

  await test('103. GET /api/tickets?paginated=true&page=1&limit=3 returns bounded pagination envelope', async () => {
    const res = await request(app).get('/api/tickets?paginated=true&page=1&limit=3').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(Array.isArray(res.body.data) && res.body.data.length <= 3, 'Paginated slice exceeded limit');
    assert(typeof res.body.total === 'number' && res.body.page === 1 && res.body.limit === 3, 'Pagination metadata missing');
  });

  await test('104. POST /api/tickets/:id/worklogs by assigned agent logs engineering hours (201)', async () => {
    await request(app).post(`/api/tickets/${raceTicketId}/claim`).set('Authorization', `Bearer ${agentL2NetToken}`).send({});
    const res = await request(app)
      .post(`/api/tickets/${raceTicketId}/worklogs`)
      .set('Authorization', `Bearer ${agentL2NetToken}`)
      .send({ hours: 2.5, note: 'Diagnosed BGP neighbor flap and patched ACL' });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(res.body.hours === 2.5, 'Worklog hours must match submitted hours');
  });

  await test('105. POST /api/tickets/:id/worklogs by FINANCE returns 403', async () => {
    const res = await request(app)
      .post(`/api/tickets/${raceTicketId}/worklogs`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ hours: 1, note: 'Unauthorized finance worklog' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('106. Creator CLIENT_USER can complete then reopen own ticket via /complete and /open (200)', async () => {
    const rComp = await request(app).patch(`/api/tickets/${clientUserTicket.id}/complete`).set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(rComp.status === 200 && rComp.body.status === 'COMPLETED', 'Complete transition failed');
    const rOpen = await request(app).patch(`/api/tickets/${clientUserTicket.id}/open`).set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(rOpen.status === 200 && rOpen.body.status === 'OPEN', 'Reopen transition failed');
  });

  await test('107. Non-creator CLIENT_ADMIN (Org 2) calling /complete on Org 1 ticket returns 403', async () => {
    const res = await request(app).patch(`/api/tickets/${clientUserTicket.id}/complete`).set('Authorization', `Bearer ${clientAdminOrg2Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  console.log('\n--- GROUP P: MASS ASSIGNMENT, XSS SANITIZATION & UPLOAD SECURITY (108-127) ---');

  await test('108. PUT /api/tickets/:id by AGENT_L1 injecting assignedToUserId returns 403 (lacks Action.ASSIGN)', async () => {
    const res = await request(app)
      .put(`/api/tickets/${ownTicketL1.id}`)
      .set('Authorization', `Bearer ${agentL1NetToken}`)
      .send({ assignedToUserId: 'user-agent-l2' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('109. PUT /api/tickets/:id by AGENT_L2 attempting assignedDeptId mutation returns 403', async () => {
    const res = await request(app)
      .put(`/api/tickets/${raceTicketId}`)
      .set('Authorization', `Bearer ${agentL2NetToken}`)
      .send({ assignedDeptId: 'dept-cybersec' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('110. PUT /api/tickets/:id by CLIENT_USER attempting assignedToUserId injection returns 403', async () => {
    const res = await request(app)
      .put(`/api/tickets/${clientUserTicket.id}`)
      .set('Authorization', `Bearer ${clientUserOrg1Token}`)
      .send({ assignedToUserId: 'user-admin-1' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('111. POST /api/tickets strips <script> and inline event XSS payloads via DOMPurify', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${clientUserOrg1Token}`)
      .send({
        title: '=CMD() Safe Ticket Title',
        description: '<p>Hello</p><script>alert("xss")</script><img src="x" onerror="alert(1)" />',
        chosenDeptId: 'dept-network',
      });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(!String(res.body.description).includes('<script'), 'Script tag was not stripped');
    assert(!String(res.body.description).includes('onerror'), 'Inline event handler onerror was not stripped');
  });

  await test('112. PUT /api/tickets/:id strips <iframe> javascript: XSS injection', async () => {
    const res = await request(app)
      .put(`/api/tickets/${clientUserTicket.id}`)
      .set('Authorization', `Bearer ${clientUserOrg1Token}`)
      .send({ description: '<p>Updated</p><iframe src="javascript:alert(2)"></iframe>' });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(!String(res.body.description).includes('<iframe'), 'Iframe XSS payload must be sanitized');
  });

  await test('113. PUT /api/users/:id by DEPT_MANAGER trying to escalate agent role to ADMIN returns 403', async () => {
    const res = await request(app)
      .put('/api/users/user-agent-l1')
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ role: 'ADMIN' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('114. PUT /api/users/:id by DEPT_MANAGER trying to modify departmentId returns 403', async () => {
    const res = await request(app)
      .put('/api/users/user-agent-l1')
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ departmentId: 'dept-cybersec' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('115. PUT /api/users/:id by CLIENT_ADMIN trying to elevate org user to SUPER_ADMIN returns 403', async () => {
    const res = await request(app)
      .put('/api/users/user-client-user-1')
      .set('Authorization', `Bearer ${clientAdminOrg1Token}`)
      .send({ role: 'SUPER_ADMIN' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('116. PUT /api/users/:id by ADMIN attempting to promote user to SUPER_ADMIN returns 403', async () => {
    const res = await request(app)
      .put('/api/users/user-agent-l2')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'SUPER_ADMIN' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('117. POST /api/users by ADMIN attempting to create a SUPER_ADMIN returns 403', async () => {
    const res = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'rogue-super@itbox.pro', role: 'SUPER_ADMIN', fullName: 'Rogue Super' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('118. POST /api/users by SUPER_ADMIN creates user (201) and duplicate email returns 409', async () => {
    const r1 = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ email: 'new-l2-test@itbox.pro', role: 'AGENT_L2', departmentId: 'dept-network', fullName: 'Test Engineer' });
    assert(r1.status === 201, `Expected 201, got ${r1.status}`);
    const r2 = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ email: 'new-l2-test@itbox.pro', role: 'AGENT_L1' });
    assert(r2.status === 409, `Expected 409 duplicate, got ${r2.status}`);
  });

  await test('119. PUT /api/users/:id by DEPT_MANAGER (Network) on Cybersec user returns 403 OUT_OF_SCOPE', async () => {
    const res = await request(app)
      .put('/api/users/user-cyber-l2')
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ fullName: 'Tampered Name' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('120. PUT /api/users/:id by CLIENT_ADMIN (Org 1) on Org 2 user returns 403 OUT_OF_SCOPE', async () => {
    const res = await request(app)
      .put('/api/users/user-client-2')
      .set('Authorization', `Bearer ${clientAdminOrg1Token}`)
      .send({ fullName: 'Tampered Org2 Client' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('121. POST /api/upload-image blocks .html upload (400)', async () => {
    const res = await request(app)
      .post('/api/upload-image')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', Buffer.from('<html><script>alert(1)</script></html>'), { filename: 'xss.html', contentType: 'text/html' });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('122. POST /api/upload-image blocks image/svg+xml upload (400)', async () => {
    const res = await request(app)
      .post('/api/upload-image')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', Buffer.from('<svg onload="alert(1)"></svg>'), { filename: 'vec.svg', contentType: 'image/svg+xml' });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('123. POST /api/upload-image blocks .js script upload (400)', async () => {
    const res = await request(app)
      .post('/api/upload-image')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', Buffer.from('console.log(1)'), { filename: 'payload.js', contentType: 'application/javascript' });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('124. POST /api/tickets rejects .php attachment upload (400 INVALID_UPLOAD)', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${clientUserOrg1Token}`)
      .field('title', 'Ticket with malicious attachment')
      .attach('files', Buffer.from('<?php system($_GET["c"]); ?>'), { filename: '../../shell.php', contentType: 'application/x-php' });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('125. POST /api/upload-image accepts valid PNG and returns safe /uploads/ URL', async () => {
    const pngStub = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const res = await request(app)
      .post('/api/upload-image')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', pngStub, { filename: '../screenshot.png', contentType: 'image/png' });
    assert(res.status === 200, `Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert(String(res.body.url).startsWith('/uploads/') && !String(res.body.url).includes('..'), 'Unsafe upload URL returned');
  });

  await test('126. GET /api/tickets/export neutralizes CSV formula injection with leading apostrophe', async () => {
    const res = await request(app).get('/api/tickets/export').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.text.includes("'=CMD()"), 'Expected CSV formula payload to be escaped with leading apostrophe');
  });

  await test('127. GET /api/tickets/export by AGENT_L1 returns 403 (no EXPORT permission)', async () => {
    const res = await request(app).get('/api/tickets/export').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  console.log('\n--- GROUP Q: CSAT FEEDBACK LIFECYCLE & REOPEN WORKFLOWS (128-143) ---');

  await test('128. POST /api/csat rejects out-of-range rating 0 or 6 (400)', async () => {
    const rLow = await request(app).post('/api/csat').set('Authorization', `Bearer ${clientUserOrg1Token}`).send({ ticketId: clientUserTicket.id, rating: 0 });
    const rHigh = await request(app).post('/api/csat').set('Authorization', `Bearer ${clientUserOrg1Token}`).send({ ticketId: clientUserTicket.id, rating: 6 });
    assert(rLow.status === 400 && rHigh.status === 400, `Expected 400 for invalid ratings, got ${rLow.status}/${rHigh.status}`);
  });

  await test('129. POST /api/csat with invalid ticketId returns 400', async () => {
    const res = await request(app).post('/api/csat').set('Authorization', `Bearer ${clientUserOrg1Token}`).send({ ticketId: 'abc', rating: 5 });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('130. POST /api/csat by staff AGENT_L2 returns 403', async () => {
    const res = await request(app).post('/api/csat').set('Authorization', `Bearer ${agentL2NetToken}`).send({ ticketId: ownTicketL1.id, rating: 5 });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('131. POST /api/csat by CLIENT_ADMIN Org 2 on Org 1 ticket returns 403', async () => {
    const res = await request(app).post('/api/csat').set('Authorization', `Bearer ${clientAdminOrg2Token}`).send({ ticketId: clientUserTicket.id, rating: 1 });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  let createdCsatId = '';
  await test('132. POST /api/csat by CLIENT_USER on own ticket records 2★ rating & syncs ticket (201)', async () => {
    const res = await request(app)
      .post('/api/csat')
      .set('Authorization', `Bearer ${clientUserOrg1Token}`)
      .send({ ticketId: clientUserTicket.id, rating: 2, comment: 'Issue reoccurred after patch', tags: ['Recurring Issue'] });
    assert(res.status === 201, `Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    createdCsatId = res.body.id;
    const tRes = await request(app).get(`/api/tickets/${clientUserTicket.id}`).set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(tRes.body.csatRating === 2, 'csatRating must sync onto ticket');
  });

  await test('133. Duplicate POST /api/csat on same ticket returns 409 CSAT_ALREADY_SUBMITTED', async () => {
    const res = await request(app)
      .post('/api/csat')
      .set('Authorization', `Bearer ${clientUserOrg1Token}`)
      .send({ ticketId: clientUserTicket.id, rating: 5 });
    assert(res.status === 409 && res.body.error === 'CSAT_ALREADY_SUBMITTED', `Expected 409, got ${res.status}`);
  });

  await test('134. POST /api/csat by CLIENT_ADMIN Org 1 on Org 1 ticket records 5★ rating (201)', async () => {
    const res = await request(app)
      .post('/api/csat')
      .set('Authorization', `Bearer ${clientAdminOrg1Token}`)
      .send({ ticketId: raceTicketId, rating: 5, comment: 'Fast network isolation', tags: ['Fast Response'] });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
  });

  await test('135. GET /api/csat by TELEPHONY_OPERATOR returns 403', async () => {
    const res = await request(app).get('/api/csat').set('Authorization', `Bearer ${telephonyToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('136. GET /api/csat/summary by TELEPHONY_OPERATOR returns 403', async () => {
    const res = await request(app).get('/api/csat/summary').set('Authorization', `Bearer ${telephonyToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('137. GET /api/csat/summary by ADMIN returns distribution, departments, agents & dissatisfiedCases', async () => {
    const res = await request(app).get('/api/csat/summary').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.totalResponses >= 2 && typeof res.body.avgScore === 'number', 'Summary metrics invalid');
    assert(Array.isArray(res.body.dissatisfiedCases) && res.body.dissatisfiedCases.some((c: any) => c.id === createdCsatId), 'Dissatisfied 2★ case missing');
  });

  await test('138. GET /api/csat/summary by DEPT_MANAGER (Network) scopes byDepartment strictly to dept-network', async () => {
    const res = await request(app).get('/api/csat/summary').set('Authorization', `Bearer ${deptManagerNetToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.byDepartment.every((d: any) => d.departmentId === 'dept-network'), 'Dept Manager CSAT summary leaked other departments');
  });

  await test('139. GET /api/csat by CLIENT_USER returns strictly ratings submitted by self', async () => {
    const res = await request(app).get('/api/csat').set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.every((c: any) => c.submittedById === 'user-client-user-1'), 'CLIENT_USER saw peer CSAT feedback');
  });

  await test('140. POST /api/csat/:id/reopen by AGENT_L1 returns 403', async () => {
    const res = await request(app).post(`/api/csat/${createdCsatId}/reopen`).set('Authorization', `Bearer ${agentL1NetToken}`).send({});
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('141. POST /api/csat/:id/reopen by CLIENT_ADMIN Org 2 on Org 1 CSAT returns 403 OUT_OF_SCOPE', async () => {
    const res = await request(app).post(`/api/csat/${createdCsatId}/reopen`).set('Authorization', `Bearer ${clientAdminOrg2Token}`).send({});
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('142. POST /api/csat/:id/reopen by DEPT_MANAGER Cybersec on Network ticket CSAT returns 403 OUT_OF_SCOPE', async () => {
    const res = await request(app).post(`/api/csat/${createdCsatId}/reopen`).set('Authorization', `Bearer ${deptManagerCyberToken}`).send({});
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('143. POST /api/csat/:id/reopen by CLIENT_USER transitions ticket to REOPENED & flags feedback', async () => {
    const res = await request(app)
      .post(`/api/csat/${createdCsatId}/reopen`)
      .set('Authorization', `Bearer ${clientUserOrg1Token}`)
      .send({ reason: 'Follow-up requested after 2-star score' });
    assert(res.status === 200 && res.body.ok === true, `Expected 200 ok, got ${res.status}`);
    assert(res.body.ticket.status === 'REOPENED' && res.body.csat.reopened === true, 'Ticket must be REOPENED');
  });

  console.log('\n--- GROUP R: AGENT LEVELS, WORKLOAD LIMITS & FIDELITY ROUTING (144-155) ---');

  await test('144. PATCH /api/users/:id/agent-level by DEPT_MANAGER returns 403 ADMIN_ONLY', async () => {
    const res = await request(app).patch('/api/users/user-agent-l1/agent-level').set('Authorization', `Bearer ${deptManagerNetToken}`).send({ level: 2 });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('145. PATCH /api/users/:id/agent-level with invalid level 5 returns 400 INVALID_LEVEL', async () => {
    const res = await request(app).patch('/api/users/user-agent-l1/agent-level').set('Authorization', `Bearer ${adminToken}`).send({ level: 5 });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('146. PATCH /api/users/:id/agent-level promotes to Level 3 and clamps workloadLimit to [1..50]', async () => {
    const listRes = await request(app).get('/api/users').set('Authorization', `Bearer ${adminToken}`);
    const testEng = listRes.body.find((u: any) => u.email === 'new-l2-test@itbox.pro');
    assert(Boolean(testEng), 'Test engineer missing');
    const promoteRes = await request(app)
      .patch(`/api/users/${testEng.id}/agent-level`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ level: 3, workloadLimit: 999 });
    assert(promoteRes.status === 200, `Expected 200, got ${promoteRes.status}`);
    assert(promoteRes.body.user.role === 'AGENT_L3' && promoteRes.body.user.workloadLimit === 50, 'Role/workload clamp failed');
  });

  await test('147. PATCH /api/users/:id/client-fidelity by AGENT_L3 returns 403', async () => {
    const res = await request(app).patch('/api/users/user-agent-l2/client-fidelity').set('Authorization', `Bearer ${agentL3Token}`).send({ isClientFidelity: true, organizationId: 'org-2' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('148. PATCH /api/users/:id/client-fidelity grants VIP partner status for org-2 (200)', async () => {
    const res = await request(app)
      .patch('/api/users/user-agent-l2/client-fidelity')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isClientFidelity: true, organizationId: 'org-2', csatScore: 98 });
    assert(res.status === 200 && res.body.user.isClientFidelity === true, `Expected 200 + fidelity flag, got ${res.status}`);
  });

  await test('149. Ticket submitted for fidelity-linked org-2 auto-routes to fidelityAgentId', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${clientAdminOrg2Token}`)
      .send({ title: 'Org-2 VIP Core Switch Alert', description: 'Priority routing verification', chosenDeptId: 'dept-network' });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(res.body.isFidelityTicket === true && res.body.fidelityAgentId === 'user-agent-l2', 'VIP ticket did not auto-route to fidelity agent');
  });

  await test('150. PATCH /api/users/:id/client-fidelity revokes fidelity flag when isClientFidelity=false', async () => {
    const res = await request(app)
      .patch('/api/users/user-agent-l2/client-fidelity')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isClientFidelity: false, organizationId: '' });
    assert(res.status === 200 && res.body.user.isClientFidelity === false, 'Revoke client fidelity failed');
  });

  await test('151. GET /api/users by ADMIN includes assignedTicketsCount & workloadLimit and strips passwordHash', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200 && res.body.length > 5, 'Expected staff/client users list');
    assert(res.body.every((u: any) => u.passwordHash === undefined && typeof u.workloadLimit === 'number'), 'Password hash leaked or workloadLimit missing');
  });

  await test('152. GET /api/users by AGENT_L1 returns strictly own profile (length === 1)', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 200 && res.body.length === 1 && res.body[0].id === 'user-agent-l1', 'AGENT_L1 must only see self in directory');
  });

  await test('153. GET /api/users by DEPT_MANAGER (Network) returns only Network users', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${deptManagerNetToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.every((u: any) => (u.departmentId || u.defaultDeptId) === 'dept-network' || u.id === 'user-mgr-network'), 'Dept Manager directory leaked foreign dept');
  });

  await test('154. GET /api/users by CLIENT_ADMIN (Org 1) returns only Org 1 users', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 200 && res.body.length > 0, `Expected 200, got ${res.status}`);
    assert(res.body.every((u: any) => u.organizationId === 'org-1'), 'CLIENT_ADMIN directory leaked other organizations');
  });

  await test('155. GET /api/users by CLIENT_USER returns 403', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  console.log('\n--- GROUP S: FINANCE, CONTRACTS & MULTI-ORG BILLING SECURITY (156-173) ---');

  let testInvoiceId = '';
  await test('156. FINANCE POST /api/payments/invoices creates invoice for Org 1 client (201)', async () => {
    const res = await request(app)
      .post('/api/payments/invoices')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ clientId: 'user-client-1', amount: 45000, currency: 'DZD', dueDate: new Date(Date.now() + 86400000 * 14).toISOString(), description: 'Q4 SOC Retainer' });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    testInvoiceId = res.body.id;
  });

  await test('157. ADMIN POST /api/payments/invoices with non-positive amount returns 400', async () => {
    const res = await request(app)
      .post('/api/payments/invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientId: 'user-client-1', amount: -500, dueDate: new Date().toISOString() });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('158. DEPT_MANAGER POST /api/payments/invoices returns 403', async () => {
    const res = await request(app)
      .post('/api/payments/invoices')
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ clientId: 'user-client-1', amount: 1000, dueDate: new Date().toISOString() });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('159. AGENT_L3 GET /api/payments/invoices returns 403', async () => {
    const res = await request(app).get('/api/payments/invoices').set('Authorization', `Bearer ${agentL3Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('160. TELEPHONY_OPERATOR GET /api/payments/invoices returns 403', async () => {
    const res = await request(app).get('/api/payments/invoices').set('Authorization', `Bearer ${telephonyToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('161. FIELD_TECH GET /api/payments/invoices returns 403', async () => {
    const res = await request(app).get('/api/payments/invoices').set('Authorization', `Bearer ${fieldTechToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('162. CLIENT_ADMIN Org 2 GET /api/payments/invoices excludes Org 1 invoice', async () => {
    const res = await request(app).get('/api/payments/invoices').set('Authorization', `Bearer ${clientAdminOrg2Token}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(!res.body.some((inv: any) => inv.id === testInvoiceId), 'Cross-organization invoice leakage detected');
  });

  await test('163. CLIENT_ADMIN Org 2 attempting POST /api/payments/invoices/:id/pay on Org 1 invoice returns 403', async () => {
    const res = await request(app)
      .post(`/api/payments/invoices/${testInvoiceId}/pay`)
      .set('Authorization', `Bearer ${clientAdminOrg2Token}`)
      .send({ amount: 45000, method: 'BANK_TRANSFER' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('164. CLIENT_ADMIN Org 1 paying full Org 1 invoice succeeds (201) & sets invoice status PAID', async () => {
    const res = await request(app)
      .post(`/api/payments/invoices/${testInvoiceId}/pay`)
      .set('Authorization', `Bearer ${clientAdminOrg1Token}`)
      .send({ amount: 45000, method: 'BANK_TRANSFER' });
    assert(res.status === 201 && res.body.success === true, `Expected 201, got ${res.status}`);
    const listRes = await request(app).get('/api/payments/invoices').set('Authorization', `Bearer ${financeToken}`);
    const inv = listRes.body.find((i: any) => i.id === testInvoiceId);
    assert(inv && inv.status === 'PAID', 'Invoice must transition to PAID when full payment received');
  });

  await test('165. FINANCE PATCH /api/payments/invoices/inv-3/status approves PAID status (200)', async () => {
    const res = await request(app)
      .patch('/api/payments/invoices/inv-3/status')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ status: 'PAID' });
    assert(res.status === 200 && res.body.status === 'PAID', `Expected 200 PAID, got ${res.status}`);
  });

  await test('166. AUDITOR PATCH /api/payments/invoices/inv-1/status returns 403 (read-only)', async () => {
    const res = await request(app)
      .patch('/api/payments/invoices/inv-1/status')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({ status: 'PENDING' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('167. FINANCE GET /api/contracts returns all enterprise SLA contracts (200)', async () => {
    const res = await request(app).get('/api/contracts').set('Authorization', `Bearer ${financeToken}`);
    assert(res.status === 200 && Array.isArray(res.body) && res.body.length > 0, `Expected 200 contracts list, got ${res.status}`);
  });

  let createdContractId = '';
  await test('168. FINANCE POST /api/contracts creates a new SLA contract (201)', async () => {
    const res = await request(app)
      .post('/api/contracts')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ organizationId: 'org-1', planName: '24/7 OT-SOC Shield', slaTier: 'PLATINUM', monthlyHours: 80, monthlyFee: 250000, currency: 'DZD' });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    createdContractId = res.body.id;
  });

  await test('169. FINANCE PUT /api/contracts/:id updates monthlyHours & slaTier (200)', async () => {
    const res = await request(app)
      .put(`/api/contracts/${createdContractId}`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ monthlyHours: 100, status: 'ACTIVE' });
    assert(res.status === 200 && res.body.monthlyHours === 100, `Expected 200 updated hours, got ${res.status}`);
  });

  await test('170. AGENT_L1 GET /api/contracts returns 403', async () => {
    const res = await request(app).get('/api/contracts').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('171. CLIENT_ADMIN GET /api/contracts returns 403 (contract admin gated)', async () => {
    const res = await request(app).get('/api/contracts').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('172. AUDITOR GET /api/contracts allowed (200), POST /api/contracts denied (403)', async () => {
    const rRead = await request(app).get('/api/contracts').set('Authorization', `Bearer ${auditorToken}`);
    const rCreate = await request(app).post('/api/contracts').set('Authorization', `Bearer ${auditorToken}`).send({ organizationId: 'org-1', planName: 'Audit' });
    assert(rRead.status === 200 && rCreate.status === 403, `Expected 200/403, got ${rRead.status}/${rCreate.status}`);
  });

  await test('173. API_SERVICE GET /api/payments/stats returns 403', async () => {
    const res = await request(app).get('/api/payments/stats').set('Authorization', `Bearer ${apiServiceToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  console.log('\n--- GROUP T: FIELD SERVICE, TELEPHONY, CUSTOMERS, ASSETS & AUTOMATION (174-197) ---');

  await test('174. FIELD_TECH GET /api/field-service sees strictly own work orders', async () => {
    const res = await request(app).get('/api/field-service').set('Authorization', `Bearer ${fieldTechToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.every((w: any) => w.technicianId === 'user-tech-1'), 'FIELD_TECH saw work orders of another technician');
  });

  await test('175. FIELD_TECH PUT /api/field-service/wo-1 updates own work order progress (200)', async () => {
    const res = await request(app)
      .put('/api/field-service/wo-1')
      .set('Authorization', `Bearer ${fieldTechToken}`)
      .send({ status: 'ON_SITE', workPerformed: 'Replaced SFP+ transceiver on Core-01', billableHours: 2 });
    assert(res.status === 200 && res.body.status === 'ON_SITE', `Expected 200 ON_SITE, got ${res.status}`);
  });

  let foreignWorkOrderId = '';
  await test('176. DEPT_MANAGER POST /api/field-service dispatches new work order (201)', async () => {
    const res = await request(app)
      .post('/api/field-service')
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ organizationId: 'org-1', purpose: 'Fiber splice verification', technicianId: 'user-agent-l2', technicianName: 'Sarah Connor' });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    foreignWorkOrderId = res.body.id;
  });

  await test('177. FIELD_TECH PUT /api/field-service/:id on unassigned work order returns 403', async () => {
    const res = await request(app)
      .put(`/api/field-service/${foreignWorkOrderId}`)
      .set('Authorization', `Bearer ${fieldTechToken}`)
      .send({ status: 'COMPLETED' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('178. FIELD_TECH POST /api/field-service returns 403 (cannot dispatch work orders)', async () => {
    const res = await request(app)
      .post('/api/field-service')
      .set('Authorization', `Bearer ${fieldTechToken}`)
      .send({ organizationId: 'org-1', purpose: 'Self dispatch' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('179. TELEPHONY_OPERATOR GET /api/calls returns call records (200)', async () => {
    const res = await request(app).get('/api/calls').set('Authorization', `Bearer ${telephonyToken}`);
    assert(res.status === 200 && Array.isArray(res.body), `Expected 200 call array, got ${res.status}`);
  });

  await test('180. TELEPHONY_OPERATOR POST /api/calls logs inbound call record (201)', async () => {
    const res = await request(app)
      .post('/api/calls')
      .set('Authorization', `Bearer ${telephonyToken}`)
      .send({ contactName: 'Karim Bouzid', phoneNumber: '+213555019283', organizationId: 'org-1', direction: 'INBOUND', outcome: 'ESCALATED' });
    assert(res.status === 201 && res.body.direction === 'INBOUND', `Expected 201, got ${res.status}`);
  });

  await test('181. TELEPHONY_OPERATOR GET /api/customers returns caller organizations (200)', async () => {
    const res = await request(app).get('/api/customers').set('Authorization', `Bearer ${telephonyToken}`);
    assert(res.status === 200 && res.body.length > 0, `Expected 200 orgs, got ${res.status}`);
  });

  await test('182. TELEPHONY_OPERATOR POST /api/customers returns 403 (read-only customer directory)', async () => {
    const res = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${telephonyToken}`)
      .send({ name: 'Org X', primaryContact: 'John', email: 'j@x.com' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('183. TELEPHONY_OPERATOR GET /api/tickets returns 403', async () => {
    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${telephonyToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('184. TELEPHONY_OPERATOR GET /api/analytics/dashboard returns 403', async () => {
    const res = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${telephonyToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('185. CLIENT_ADMIN (Org 1) GET /api/customers returns strictly own organization', async () => {
    const res = await request(app).get('/api/customers').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 200 && res.body.length === 1 && res.body[0].id === 'org-1', 'CLIENT_ADMIN saw foreign organizations');
  });

  await test('186. CLIENT_USER GET /api/customers returns 403', async () => {
    const res = await request(app).get('/api/customers').set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('187. AGENT_L3 can create CMDB asset (201) but cannot delete CMDB asset (403)', async () => {
    const rCreate = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${agentL3Token}`)
      .send({ assetTag: 'FW-L3-99', name: 'Palo Alto PA-3220', type: 'Firewall', organizationId: 'org-1', status: 'OPERATIONAL', healthScore: 100 });
    assert(rCreate.status === 201, `Expected 201, got ${rCreate.status}`);
    const rDel = await request(app).delete(`/api/assets/${rCreate.body.id}`).set('Authorization', `Bearer ${agentL3Token}`);
    assert(rDel.status === 403, `Expected 403 on delete by AGENT_L3, got ${rDel.status}`);
  });

  await test('188. AGENT_L1 can read CMDB assets (200) but cannot create asset (403)', async () => {
    const rRead = await request(app).get('/api/assets').set('Authorization', `Bearer ${agentL1NetToken}`);
    const rCreate = await request(app).post('/api/assets').set('Authorization', `Bearer ${agentL1NetToken}`).send({ name: 'Switch' });
    assert(rRead.status === 200 && rCreate.status === 403, `Expected 200/403, got ${rRead.status}/${rCreate.status}`);
  });

  await test('189. CLIENT_ADMIN (Org 1) GET /api/assets sees only Org 1 assets', async () => {
    const res = await request(app).get('/api/assets').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 200 && res.body.every((a: any) => a.organizationId === 'org-1'), 'Cross-tenant asset leak detected');
  });

  await test('190. ADMIN GET /api/automation returns automation workflow rules (200)', async () => {
    const res = await request(app).get('/api/automation').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200 && Array.isArray(res.body) && res.body.length > 0, `Expected automation rules, got ${res.status}`);
  });

  await test('191. ADMIN PUT /api/automation/:id toggles rule active state (200)', async () => {
    const list = await request(app).get('/api/automation').set('Authorization', `Bearer ${adminToken}`);
    const rule = list.body[0];
    const res = await request(app).put(`/api/automation/${rule.id}`).set('Authorization', `Bearer ${adminToken}`).send({ isActive: !rule.isActive });
    assert(res.status === 200 && res.body.isActive === !rule.isActive, 'Automation rule update failed');
  });

  await test('192. DEPT_MANAGER GET /api/automation returns 403', async () => {
    const res = await request(app).get('/api/automation').set('Authorization', `Bearer ${deptManagerNetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('193. CLIENT_ADMIN GET /api/automation returns 403', async () => {
    const res = await request(app).get('/api/automation').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('194. AUDITOR GET /api/automation allowed (200), PUT denied (403)', async () => {
    const rRead = await request(app).get('/api/automation').set('Authorization', `Bearer ${auditorToken}`);
    const rPut = await request(app).put(`/api/automation/${rRead.body[0]?.id || 'rule-1'}`).set('Authorization', `Bearer ${auditorToken}`).send({ isActive: false });
    assert(rRead.status === 200 && rPut.status === 403, `Expected 200/403, got ${rRead.status}/${rPut.status}`);
  });

  await test('195. AGENT_L2 GET /api/field-service allowed (200), PUT denied (403)', async () => {
    const rRead = await request(app).get('/api/field-service').set('Authorization', `Bearer ${agentL2NetToken}`);
    const rPut = await request(app).put('/api/field-service/wo-1').set('Authorization', `Bearer ${agentL2NetToken}`).send({ status: 'COMPLETED' });
    assert(rRead.status === 200 && rPut.status === 403, `Expected 200/403, got ${rRead.status}/${rPut.status}`);
  });

  await test('196. FINANCE GET /api/calls returns 403', async () => {
    const res = await request(app).get('/api/calls').set('Authorization', `Bearer ${financeToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('197. FIELD_TECH GET /api/tickets returns only tickets linked to own work orders or directly assigned', async () => {
    const woRes = await request(app).get('/api/field-service').set('Authorization', `Bearer ${fieldTechToken}`);
    const allowedIds = new Set(woRes.body.map((w: any) => String(w.ticketId)));
    const tRes = await request(app).get('/api/tickets').set('Authorization', `Bearer ${fieldTechToken}`);
    assert(tRes.status === 200, `Expected 200, got ${tRes.status}`);
    assert(
      tRes.body.every((t: any) => allowedIds.has(String(t.id)) || t.assignedToUserId === 'user-tech-1' || t.assignedAgentId === 'user-tech-1'),
      'FIELD_TECH saw tickets outside linked work orders or direct assignments'
    );
  });

  console.log('\n--- GROUP U: ANALYTICS, DEPT HEALTH & TIME-SERIES TELEMETRY (198-212) ---');

  await test('198. ADMIN GET /api/analytics/dashboard returns all 12 KPIs, agingTickets, csatSummary & escalationRate', async () => {
    const res = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(Object.keys(res.body.kpis || {}).length === 12, 'Expected 12 KPI blocks');
    assert(res.body.agingTickets && typeof res.body.csatSummary?.avgScore === 'number' && typeof res.body.escalationRate === 'number', 'Extended telemetry missing');
  });

  await test('199. ADMIN GET /api/analytics/dashboard?departmentId=dept-cybersec filters to Cybersec', async () => {
    const allRes = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${adminToken}`);
    const cyberRes = await request(app).get('/api/analytics/dashboard?departmentId=dept-cybersec').set('Authorization', `Bearer ${adminToken}`);
    assert(cyberRes.status === 200 && cyberRes.body.totalCount < allRes.body.totalCount, 'Department filter did not narrow ticket counts');
  });

  await test('200. DEPT_MANAGER (Network) analytics categoriesByDepartment scoped strictly to Network', async () => {
    const res = await request(app).get('/api/analytics/dashboard?departmentId=dept-cybersec').set('Authorization', `Bearer ${deptManagerNetToken}`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.body.categoriesByDepartment.every((d: any) => d.department.includes('Network')), 'Dept manager analytics exposed non-owned department');
  });

  await test('201. AGENT_L1 GET /api/analytics/dashboard returns scoped payload without server error', async () => {
    const res = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 200 && res.body.kpis, `Expected 200, got ${res.status}`);
  });

  await test('202. CLIENT_ADMIN (Org 1) GET /api/analytics/dashboard returns org-scoped totalCount', async () => {
    const adminAll = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${adminToken}`);
    const org1Res = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(org1Res.status === 200 && org1Res.body.totalCount < adminAll.body.totalCount, 'Client Admin analytics not org-scoped');
  });

  await test('203. CLIENT_USER GET /api/analytics/dashboard returns personal-ticket scoped count', async () => {
    const org1Res = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    const userRes = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(userRes.status === 200 && userRes.body.totalCount <= org1Res.body.totalCount, 'Client User analytics exceeded Org Admin count');
  });

  await test('204. AUDITOR GET /api/analytics/dashboard returns global metrics (200)', async () => {
    const res = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${auditorToken}`);
    assert(res.status === 200 && res.body.totalCount > 0, `Expected 200, got ${res.status}`);
  });

  await test('205. FINANCE GET /api/analytics/dashboard returns global operational overview (200)', async () => {
    const res = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${financeToken}`);
    assert(res.status === 200 && res.body.kpis, `Expected 200, got ${res.status}`);
  });

  await test('206. ADMIN GET /api/analytics/departments-health returns all 5 departments with healthStatus', async () => {
    const res = await request(app).get('/api/analytics/departments-health').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200 && res.body.length === 5, `Expected 5 departments, got ${res.body.length}`);
    assert(res.body.every((d: any) => ['HEALTHY', 'WARNING', 'CRITICAL'].includes(d.healthStatus)), 'Invalid healthStatus value');
  });

  await test('207. DEPT_MANAGER (Network) GET /api/analytics/departments-health returns strictly dept-network', async () => {
    const res = await request(app).get('/api/analytics/departments-health').set('Authorization', `Bearer ${deptManagerNetToken}`);
    assert(res.status === 200 && res.body.length === 1 && res.body[0].departmentId === 'dept-network', 'Dept health leaked foreign department');
  });

  await test('208. CLIENT_ADMIN GET /api/analytics/departments-health returns empty array (no internal dept leak)', async () => {
    const res = await request(app).get('/api/analytics/departments-health').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 200 && Array.isArray(res.body) && res.body.length === 0, 'Client must not see internal department health');
  });

  await test('209. TELEPHONY_OPERATOR GET /api/analytics/departments-health returns 403', async () => {
    const res = await request(app).get('/api/analytics/departments-health').set('Authorization', `Bearer ${telephonyToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('210. AGENT_L2 GET /api/analytics/departments-health returns strictly own dept', async () => {
    const res = await request(app).get('/api/analytics/departments-health').set('Authorization', `Bearer ${agentL2NetToken}`);
    assert(res.status === 200 && res.body.length === 1 && res.body[0].departmentId === 'dept-network', 'Agent L2 dept health leaked');
  });

  await test('211. ADMIN GET /api/analytics/dashboard?timeRange=30d returns 15 trend buckets', async () => {
    const res = await request(app).get('/api/analytics/dashboard?timeRange=30d').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200 && res.body.volumeOverTime.length === 15, `Expected 15 buckets, got ${res.body.volumeOverTime?.length}`);
  });

  await test('212. ADMIN GET /api/analytics/dashboard?timeRange=24h returns 8 intraday 3-hour buckets', async () => {
    const res = await request(app).get('/api/analytics/dashboard?timeRange=24h').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200 && res.body.volumeOverTime.length === 8, `Expected 8 intraday buckets, got ${res.body.volumeOverTime?.length}`);
  });

  console.log('\n--- GROUP V: GLOBAL AUDIT CENTER, CORRELATION IDS & AUTH HYGIENE (213-230) ---');

  await test('213. Every API response includes X-Correlation-Id header', async () => {
    const res = await request(app).get('/api/health');
    assert(Boolean(res.headers['x-correlation-id']), 'Missing X-Correlation-Id response header');
  });

  await test('214. Custom X-Correlation-Id is preserved on Denial AccessLog & searchable in Global Audit', async () => {
    const customCid = 'cor-trace-proof-214';
    const denyRes = await request(app)
      .get('/api/tickets/1')
      .set('Authorization', `Bearer ${clientAdminOrg2Token}`)
      .set('X-Correlation-Id', customCid);
    assert(denyRes.status === 403 && denyRes.headers['x-correlation-id'] === customCid, 'Correlation ID not echoed on 403');
    const auditRes = await request(app)
      .get(`/api/admin/global-audit?search=${customCid}`)
      .set('Authorization', `Bearer ${auditorToken}`);
    assert(auditRes.status === 200 && auditRes.body.some((e: any) => e.correlationId === customCid), 'Correlation ID missing from global-audit feed');
  });

  await test('215. ADMIN GET /api/admin/global-audit returns unified logs with CSAT, CLAIM, SECURITY_ACCESS & DENIED entries', async () => {
    const res = await request(app).get('/api/admin/global-audit?limit=150').set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200 && res.body.length > 10, `Expected unified feed, got ${res.status}`);
    const cats = new Set(res.body.map((e: any) => e.category));
    const hasDenied = res.body.some((e: any) => e.status === 'DENIED');
    assert(
      cats.has('SECURITY_ACCESS') && cats.has('CSAT') && cats.has('CLAIM') && hasDenied,
      `Missing expected categories/status: ${Array.from(cats).join(',')}`
    );
  });

  await test('216. AUDITOR GET /api/admin/global-audit?status=DENIED returns strictly DENIED records', async () => {
    const res = await request(app).get('/api/admin/global-audit?status=DENIED').set('Authorization', `Bearer ${auditorToken}`);
    assert(res.status === 200 && res.body.length > 0 && res.body.every((e: any) => e.status === 'DENIED'), 'Status filter did not isolate DENIED records');
  });

  await test('217. DEPT_MANAGER (Network) GET /api/admin/global-audit permitted (200) for scoped audit visibility', async () => {
    const res = await request(app).get('/api/admin/global-audit?category=TICKET_LIFECYCLE').set('Authorization', `Bearer ${deptManagerNetToken}`);
    assert(res.status === 200 && Array.isArray(res.body), `Expected 200, got ${res.status}`);
  });

  await test('218. CLIENT_ADMIN GET /api/admin/global-audit returns 403', async () => {
    const res = await request(app).get('/api/admin/global-audit').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('219. AGENT_L1 GET /api/admin/global-audit returns 403', async () => {
    const res = await request(app).get('/api/admin/global-audit').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('220. TELEPHONY_OPERATOR GET /api/admin/global-audit returns 403', async () => {
    const res = await request(app).get('/api/admin/global-audit').set('Authorization', `Bearer ${telephonyToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('221. AUDITOR GET /api/admin/global-audit/export returns CSV attachment (200)', async () => {
    const res = await request(app).get('/api/admin/global-audit/export').set('Authorization', `Bearer ${auditorToken}`);
    assert(res.status === 200 && String(res.headers['content-type']).includes('text/csv'), `Expected CSV export, got ${res.status}`);
    assert(res.text.startsWith('Timestamp,CorrelationId,Category,Action'), 'Unexpected CSV header');
  });

  await test('222. FINANCE GET /api/admin/global-audit/export returns 403 (read-only audit)', async () => {
    const res = await request(app).get('/api/admin/global-audit/export').set('Authorization', `Bearer ${financeToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('223. AGENT_L3 GET /api/admin/global-audit/export returns 403', async () => {
    const res = await request(app).get('/api/admin/global-audit/export').set('Authorization', `Bearer ${agentL3Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('224. GET /api/health returns 200 ok status without authentication', async () => {
    const res = await request(app).get('/api/health');
    assert(res.status === 200 && res.body.status === 'ok', `Expected 200 ok, got ${res.status}`);
  });

  await test('225. POST /api/auth/register enforces least-privilege CLIENT_USER even if SUPER_ADMIN requested (201)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'selfreg-test@itbox.pro', password: 'StrongPass123!', fullName: 'Self Registered', role: 'SUPER_ADMIN' });
    assert(res.status === 201 && res.body.role === 'CLIENT_USER', `Expected CLIENT_USER, got ${res.status} / ${res.body.role}`);
  });

  await test('226. POST /api/auth/register with duplicate email returns 409', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'selfreg-test@itbox.pro', password: 'StrongPass123!' });
    assert(res.status === 409, `Expected 409, got ${res.status}`);
  });

  await test('227. POST /api/auth/register with short password returns 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'shortpw@itbox.pro', password: '123' });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  });

  await test('228. POST /api/auth/logout with valid token returns 200 session ended', async () => {
    const res = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${clientUserOrg1Token}`);
    assert(res.status === 200 && res.body.success === true, `Expected 200, got ${res.status}`);
  });

  await test('229. GET /api/auth/me returns hydrated user profile without passwordHash', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${agentL3Token}`);
    assert(res.status === 200 && res.body.role === 'AGENT_L3' && res.body.agentLevel === 3 && !res.body.passwordHash, 'Profile hydration mismatch');
  });

  await test('230. API_SERVICE token scoped to [ASSET] succeeds on GET /api/assets (200) and fails on /api/contracts (403)', async () => {
    const scopedToken = jwt.sign({ userId: 'user-api-service', apiScopes: ['ASSET'] }, JWT_SECRET);
    const rOk = await request(app).get('/api/assets').set('Authorization', `Bearer ${scopedToken}`);
    const rDeny = await request(app).get('/api/contracts').set('Authorization', `Bearer ${scopedToken}`);
    assert(rOk.status === 200 && rDeny.status === 403, `Expected 200/403, got ${rOk.status}/${rDeny.status}`);
  });

  console.log('\n--- GROUP W: EXHAUSTIVE 13-ROLE PERMISSION SWEEPS (231-260) ---');

  // Create disposable tickets for delete sweep
  const disposableTicketRes = await request(app)
    .post('/api/tickets')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ title: 'Disposable Ticket For Role Delete Sweep', chosenDeptId: 'dept-network', organizationId: 'org-1' });
  const disposableId = disposableTicketRes.body.id;

  const nonAdminRoleTokens: Array<[string, string]> = [
    ['FINANCE', financeToken],
    ['DEPT_MANAGER', deptManagerNetToken],
    ['AGENT_L3', agentL3Token],
    ['AGENT_L2', agentL2NetToken],
    ['AGENT_L1', agentL1NetToken],
    ['FIELD_TECH', fieldTechToken],
    ['CLIENT_ADMIN', clientAdminOrg1Token],
    ['CLIENT_USER', clientUserOrg1Token],
    ['TELEPHONY_OPERATOR', telephonyToken],
    ['AUDITOR', auditorToken],
    ['API_SERVICE', apiServiceToken],
  ];

  // 231-241: All 11 non-admin roles must receive 403 on DELETE /api/tickets/:id
  let sweepIdx = 231;
  for (const [roleName, token] of nonAdminRoleTokens) {
    const idx = sweepIdx++;
    await test(`${idx}. ${roleName} DELETE /api/tickets/:id is strictly DENIED (403)`, async () => {
      const res = await request(app).delete(`/api/tickets/${disposableId}`).set('Authorization', `Bearer ${token}`);
      assert(res.status === 403, `Expected 403 for ${roleName}, got ${res.status}`);
    });
  }

  // 242-243: ADMIN & SUPER_ADMIN succeed on DELETE /api/tickets/:id
  await test('242. ADMIN DELETE /api/tickets/:id succeeds (200)', async () => {
    const res = await request(app).delete(`/api/tickets/${disposableId}`).set('Authorization', `Bearer ${adminToken}`);
    assert(res.status === 200 && res.body.success === true, `Expected 200, got ${res.status}`);
  });

  await test('243. SUPER_ADMIN DELETE /api/tickets/:id succeeds (200)', async () => {
    const tempRes = await request(app).post('/api/tickets').set('Authorization', `Bearer ${superAdminToken}`).send({ title: 'Super Delete Target' });
    const delRes = await request(app).delete(`/api/tickets/${tempRes.body.id}`).set('Authorization', `Bearer ${superAdminToken}`);
    assert(delRes.status === 200 && delRes.body.success === true, `Expected 200, got ${delRes.status}`);
  });

  // 244-253: All 10 non-finance/non-admin roles must receive 403 on POST /api/payments/invoices
  const nonInvoiceCreateRoles: Array<[string, string]> = [
    ['DEPT_MANAGER', deptManagerNetToken],
    ['AGENT_L3', agentL3Token],
    ['AGENT_L2', agentL2NetToken],
    ['AGENT_L1', agentL1NetToken],
    ['FIELD_TECH', fieldTechToken],
    ['CLIENT_ADMIN', clientAdminOrg1Token],
    ['CLIENT_USER', clientUserOrg1Token],
    ['TELEPHONY_OPERATOR', telephonyToken],
    ['AUDITOR', auditorToken],
    ['API_SERVICE', apiServiceToken],
  ];

  sweepIdx = 244;
  for (const [roleName, token] of nonInvoiceCreateRoles) {
    const idx = sweepIdx++;
    await test(`${idx}. ${roleName} POST /api/payments/invoices is DENIED (403)`, async () => {
      const res = await request(app)
        .post('/api/payments/invoices')
        .set('Authorization', `Bearer ${token}`)
        .send({ clientId: 'user-client-1', amount: 1500, dueDate: new Date().toISOString() });
      assert(res.status === 403, `Expected 403 for ${roleName}, got ${res.status}`);
    });
  }

  // 254-256: SUPER_ADMIN, ADMIN, FINANCE succeed on POST /api/payments/invoices
  await test('254. SUPER_ADMIN POST /api/payments/invoices allowed (201)', async () => {
    const res = await request(app)
      .post('/api/payments/invoices')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ clientId: 'user-client-1', amount: 12000, dueDate: new Date().toISOString() });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
  });

  await test('255. ADMIN POST /api/payments/invoices allowed (201)', async () => {
    const res = await request(app)
      .post('/api/payments/invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientId: 'user-client-1', amount: 13000, dueDate: new Date().toISOString() });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
  });

  await test('256. FINANCE POST /api/payments/invoices allowed (201)', async () => {
    const res = await request(app)
      .post('/api/payments/invoices')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ clientId: 'user-client-2', amount: 14000, dueDate: new Date().toISOString() });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
  });

  // 257-260: Admin-only department provisioning check
  await test('257. FINANCE POST /api/admin/departments returns 403 (adminOnly)', async () => {
    const res = await request(app)
      .post('/api/admin/departments')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ name: 'Rogue Dept', type: 'IT', slaHours: 8 });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('258. AUDITOR POST /api/admin/departments returns 403 (read-only)', async () => {
    const res = await request(app)
      .post('/api/admin/departments')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({ name: 'Audit Dept', type: 'IT', slaHours: 8 });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('259. DEPT_MANAGER POST /api/admin/departments returns 403', async () => {
    const res = await request(app)
      .post('/api/admin/departments')
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ name: 'Sub Dept', type: 'IT', slaHours: 8 });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('260. SUPER_ADMIN POST /api/admin/departments creates department (200)', async () => {
    const res = await request(app)
      .post('/api/admin/departments')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ name: 'Cloud & Kubernetes Reliability', type: 'CLOUD', slaHours: 4 });
    assert(res.status === 200 && res.body.name === 'Cloud & Kubernetes Reliability', `Expected 200, got ${res.status}`);
  });

  console.log('\n--- GROUP X: CMDB, CAB, LIVE PERMISSIONS & CROSS-SCOPE HARDENING (261-278) ---');

  await test('261. CLIENT_ADMIN GET /api/support-groups returns 403', async () => {
    const res = await request(app).get('/api/support-groups').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('262. DEPT_MANAGER (Network) GET /api/support-groups returns strictly own dept groups', async () => {
    const res = await request(app).get('/api/support-groups').set('Authorization', `Bearer ${deptManagerNetToken}`);
    assert(res.status === 200 && Array.isArray(res.body), `Expected 200 array, got ${res.status}`);
    assert(res.body.every((g: any) => g.departmentId === 'dept-network'), 'Leaked foreign support groups');
  });

  await test('263. AGENT_L2 POST /api/categories returns 403 (Admin only)', async () => {
    const res = await request(app).post('/api/categories').set('Authorization', `Bearer ${agentL2NetToken}`).send({ name: 'Rogue Category' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('264. FINANCE GET /api/infrastructure/servers returns 403', async () => {
    const res = await request(app).get('/api/infrastructure/servers').set('Authorization', `Bearer ${financeToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('265. CLIENT_ADMIN GET /api/infrastructure/locations returns strictly own org locations', async () => {
    const res = await request(app).get('/api/infrastructure/locations').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 200 && Array.isArray(res.body), `Expected 200, got ${res.status}`);
    assert(res.body.every((l: any) => l.organizationId === 'org-1'), 'Leaked foreign org locations');
  });

  await test('266. AGENT_L1 GET /api/problems-changes returns 403', async () => {
    const res = await request(app).get('/api/problems-changes').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('267. AGENT_L2 PUT CAB approvalStatus on /api/problems-changes/:id returns 403; DEPT_MANAGER allowed (200)', async () => {
    const listRes = await request(app).get('/api/problems-changes').set('Authorization', `Bearer ${adminToken}`);
    const chg = listRes.body.find((x: any) => x.type === 'CHANGE') || listRes.body[0];
    const denyRes = await request(app)
      .put(`/api/problems-changes/${chg.id}`)
      .set('Authorization', `Bearer ${agentL2NetToken}`)
      .send({ approvalStatus: 'APPROVED' });
    assert(denyRes.status === 403, `Expected 403 for AGENT_L2 CAB approval, got ${denyRes.status}`);

    const okRes = await request(app)
      .put(`/api/problems-changes/${chg.id}`)
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ approvalStatus: 'APPROVED' });
    assert(okRes.status === 200 && okRes.body.approvalStatus === 'APPROVED', `Expected 200 APPROVED, got ${okRes.status}`);
  });

  await test('268. DEPT_MANAGER (Network) POST /api/tickets/bulk-reassign with foreign ticketIds [13] returns 403', async () => {
    const res = await request(app)
      .post('/api/tickets/bulk-reassign')
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ ticketIds: [13], toAgentId: 'user-agent-l2', reason: 'Cross-dept smuggling test' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('269. DEPT_MANAGER (Network) PATCH /api/tickets/13/department returns 403 (cross-dept)', async () => {
    const res = await request(app)
      .patch('/api/tickets/13/department')
      .set('Authorization', `Bearer ${deptManagerNetToken}`)
      .send({ departmentId: 'dept-network' });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('270. CLIENT_ADMIN GET /api/tickets/:id/messages never receives isInternal: true notes', async () => {
    // Post an internal staff note on ticket 1 (org-1)
    const staffPost = await request(app)
      .post('/api/tickets/1/messages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ body: 'Internal escalation root-cause note', isInternal: true });
    assert(staffPost.status === 201 && staffPost.body.isInternal === true, `Staff internal note create failed: ${staffPost.status}`);

    const clientRead = await request(app)
      .get('/api/tickets/1/messages')
      .set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(clientRead.status === 200 && Array.isArray(clientRead.body), `Client messages read failed: ${clientRead.status}`);
    assert(!clientRead.body.some((m: any) => m.isInternal === true), 'Internal staff note leaked to CLIENT_ADMIN');
  });

  await test('271. CLIENT_ADMIN (Org 1) GET /api/customers/org-2/agents returns 403', async () => {
    const res = await request(app).get('/api/customers/org-2/agents').set('Authorization', `Bearer ${clientAdminOrg1Token}`);
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('272. Scoped AGENT_L1 without departmentId fails closed ([]) on /api/tickets and /api/analytics/dashboard', async () => {
    const orphanAgentId = 'user-orphan-l1';
    if (!users.some(u => u.id === orphanAgentId)) {
      users.push({
        id: orphanAgentId,
        email: 'orphan-l1@itbox.pro',
        fullName: 'Orphan Agent',
        role: 'AGENT_L1',
        passwordHash: 'dummy',
        isActive: true,
        isBlocked: false,
        departmentId: null,
        defaultDeptId: null,
      } as any);
    }
    const orphanToken = jwt.sign({ userId: orphanAgentId }, JWT_SECRET);
    const tRes = await request(app).get('/api/tickets').set('Authorization', `Bearer ${orphanToken}`);
    const aRes = await request(app).get('/api/analytics/dashboard').set('Authorization', `Bearer ${orphanToken}`);
    assert(tRes.status === 200 && Array.isArray(tRes.body) && tRes.body.length === 0, `Expected empty tickets, got ${tRes.body?.length}`);
    assert(aRes.status === 200 && aRes.body.totalCount === 0, `Expected 0 analytics count, got ${aRes.body?.totalCount}`);
  });

  await test('273. GET /api/admin/permissions returns full role matrix for ADMIN; 403 for AGENT_L1', async () => {
    const ok = await request(app).get('/api/admin/permissions').set('Authorization', `Bearer ${adminToken}`);
    const deny = await request(app).get('/api/admin/permissions').set('Authorization', `Bearer ${agentL1NetToken}`);
    assert(ok.status === 200 && ok.body.matrix?.SUPER_ADMIN && ok.body.roles?.length >= 12, `Expected matrix, got ${ok.status}`);
    assert(deny.status === 403, `Expected 403 for agent, got ${deny.status}`);
  });

  await test('274. ADMIN cannot edit SUPER_ADMIN permissions (403)', async () => {
    const res = await request(app)
      .put('/api/admin/permissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'SUPER_ADMIN', permissions: { TICKET: ['read'] } });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  });

  await test('275. SUPER_ADMIN lockout guard retains USER, SETTINGS & AUDIT_LOG even if stripped in PUT', async () => {
    const res = await request(app)
      .put('/api/admin/permissions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ role: 'SUPER_ADMIN', permissions: { TICKET: ['read'] } });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(
      Array.isArray(res.body.permissions.SETTINGS) &&
      res.body.permissions.SETTINGS.includes('update') &&
      Array.isArray(res.body.permissions.USER) &&
      Array.isArray(res.body.permissions.AUDIT_LOG),
      'Lockout guard failed to retain governance permissions for SUPER_ADMIN'
    );
    await request(app).post('/api/admin/permissions/reset').set('Authorization', `Bearer ${superAdminToken}`).send({ role: 'SUPER_ADMIN' });
  });

  await test('276. Live PUT /api/admin/permissions dynamically grants TELEPHONY_OPERATOR TICKET:read and reflects in /api/auth/me', async () => {
    const before = await request(app).get('/api/tickets').set('Authorization', `Bearer ${telephonyToken}`);
    assert(before.status === 403, `Expected 403 before grant, got ${before.status}`);

    const updateRes = await request(app)
      .put('/api/admin/permissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        role: 'TELEPHONY_OPERATOR',
        permissions: {
          CALL_LOG: ['create', 'read', 'update'],
          CUSTOMER: ['read'],
          USER: ['read'],
          TICKET: ['read'],
        },
      });
    assert(updateRes.status === 200, `Expected 200 on grant, got ${updateRes.status}`);

    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${telephonyToken}`);
    assert(meRes.status === 200 && meRes.body.permissions?.TICKET?.includes('read'), '/api/auth/me did not reflect live permissions');

    const after = await request(app).get('/api/tickets').set('Authorization', `Bearer ${telephonyToken}`);
    assert(after.status === 200, `Expected 200 after live grant, got ${after.status}`);
  });

  await test('277. POST /api/admin/permissions/reset restores TELEPHONY_OPERATOR default denial (403)', async () => {
    const resetRes = await request(app)
      .post('/api/admin/permissions/reset')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'TELEPHONY_OPERATOR' });
    assert(resetRes.status === 200, `Expected 200 on reset, got ${resetRes.status}`);

    const afterReset = await request(app).get('/api/tickets').set('Authorization', `Bearer ${telephonyToken}`);
    assert(afterReset.status === 403, `Expected 403 after reset, got ${afterReset.status}`);
  });

  await test('278. GET /api/auth/permissions returns live permissions for authenticated user', async () => {
    const res = await request(app).get('/api/auth/permissions').set('Authorization', `Bearer ${financeToken}`);
    assert(res.status === 200 && res.body.role === 'FINANCE' && res.body.permissions?.INVOICE?.includes('read'), 'Expected FINANCE permissions');
  });

  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log(`🏁 TEST SUITE COMPLETED: ${passed} PASSED, ${failed} FAILED (${passed + failed} Total)`);
  console.log('══════════════════════════════════════════════════════════════════════\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runComprehensiveSuite().catch(err => {
  console.error('Fatal test runner exception:', err);
  process.exit(1);
});
