import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioc, Socket as ClientSocket } from 'socket.io-client';
import { app } from '../../server';
import {
  Role,
  Resource,
  Action,
  ALL_ACTIONS,
  updateRolePermissions,
  resetRolePermissions,
  getRolePermissions,
} from '../../shared/rbac';
import { guardTicketAccess } from '../middleware/rbac';
import { attachSocket } from '../socket/rooms';
import { getJwtSecret } from '../utils/jwt';

const JWT_SECRET = getJwtSecret();

describe('RBAC Matrix, Fail-Closed Guards, Live Permissions & Socket Isolation', () => {
  afterEach(() => {
    resetRolePermissions();
  });

  it('sanitizes invalid resources/actions and enforces SUPER_ADMIN lockout guard', () => {
    const updated = updateRolePermissions(Role.SUPER_ADMIN, {
      TICKET: [Action.READ, 'bogus_action' as Action],
      ['BOGUS_RESOURCE' as Resource]: [Action.READ],
    });

    assert.deepEqual(updated.TICKET, [Action.READ]);
    assert.equal((updated as any).BOGUS_RESOURCE, undefined);
    assert.deepEqual(updated.USER, ALL_ACTIONS);
    assert.deepEqual(updated.SETTINGS, ALL_ACTIONS);
    assert.deepEqual(updated.AUDIT_LOG, ALL_ACTIONS);

    resetRolePermissions(Role.SUPER_ADMIN);
    assert.deepEqual(getRolePermissions(Role.SUPER_ADMIN).TICKET, ALL_ACTIONS);
  });

  it('resets single role permissions without affecting other roles', () => {
    updateRolePermissions(Role.AGENT_L1, { TICKET: [Action.READ] });
    updateRolePermissions(Role.FINANCE, { TICKET: [Action.READ] });

    resetRolePermissions(Role.AGENT_L1);
    assert.ok(getRolePermissions(Role.AGENT_L1).TICKET?.includes(Action.UPDATE));
    assert.equal(getRolePermissions(Role.FINANCE).INVOICE, undefined);
  });

  it('guardTicketAccess fails closed on missing departmentId, missing orgId, and FINANCE writes', () => {
    const sampleTicket = {
      id: 999,
      assignedDeptId: 'dept-network',
      assignedToUserId: 'user-agent-l1',
      organizationId: 'org-1',
      createdById: 'user-client-user-1',
    };

    const noDeptAgent = { id: 'user-agent-l1', role: Role.AGENT_L1, departmentId: null };
    assert.equal(guardTicketAccess(noDeptAgent, sampleTicket, Action.READ).allowed, false);

    const noOrgClientAdmin = { id: 'other-client-admin', role: Role.CLIENT_ADMIN, organizationId: null };
    assert.equal(guardTicketAccess(noOrgClientAdmin, sampleTicket, Action.READ).allowed, false);

    const ownTicketClientAdmin = { id: 'user-client-user-1', role: Role.CLIENT_ADMIN, organizationId: null };
    assert.equal(guardTicketAccess(ownTicketClientAdmin, sampleTicket, Action.READ).allowed, true);

    const financeUser = { id: 'user-finance-1', role: Role.FINANCE };
    assert.equal(guardTicketAccess(financeUser, sampleTicket, Action.READ).allowed, true);
    assert.equal(guardTicketAccess(financeUser, sampleTicket, Action.UPDATE).allowed, false);
  });

  it('API /api/admin/permissions enforces RBAC and live policy propagation', async () => {
    const loginAdmin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: 'admin123' });
    assert.equal(loginAdmin.status, 200);
    const adminToken = loginAdmin.body.token;

    const loginTel = await request(app)
      .post('/api/auth/login')
      .send({ email: 'telephony@itbox.pro', password: 'telephony_operator123' });
    assert.equal(loginTel.status, 200);
    const telToken = loginTel.body.token;

    const denyBefore = await request(app).get('/api/tickets').set('Authorization', `Bearer ${telToken}`);
    assert.equal(denyBefore.status, 403);

    const grantRes = await request(app)
      .put('/api/admin/permissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        role: Role.TELEPHONY_OPERATOR,
        permissions: { CALL_LOG: [Action.READ], TICKET: [Action.READ] },
      });
    assert.equal(grantRes.status, 200);

    const allowAfter = await request(app).get('/api/tickets').set('Authorization', `Bearer ${telToken}`);
    assert.equal(allowAfter.status, 200);

    const resetRes = await request(app)
      .post('/api/admin/permissions/reset')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: Role.TELEPHONY_OPERATOR });
    assert.equal(resetRes.status, 200);

    const denyAfterReset = await request(app).get('/api/tickets').set('Authorization', `Bearer ${telToken}`);
    assert.equal(denyAfterReset.status, 403);
  });

  it('Socket.IO rejects unauthenticated connections and cross-department/cross-ticket room joins', async () => {
    const httpServer = new HttpServer();
    const io = new SocketIOServer(httpServer);
    attachSocket(io);

    await new Promise<void>(resolve => httpServer.listen(0, resolve));
    const port = (httpServer.address() as any).port;
    const url = `http://127.0.0.1:${port}`;

    // 1. Missing token rejected during handshake
    await new Promise<void>(resolve => {
      const badClient = ioc(url, { transports: ['websocket'], reconnection: false });
      badClient.on('connect_error', (err) => {
        assert.ok(err.message.includes('UNAUTHORIZED'));
        badClient.close();
        resolve();
      });
    });

    // 2. Valid AGENT_L1 (dept-network) token rejects foreign dept-cybersec & ticket:13 (cybersec)
    const netAgentToken = jwt.sign({ userId: 'user-agent-l1' }, JWT_SECRET);
    const goodClient: ClientSocket = ioc(url, {
      auth: { token: netAgentToken },
      transports: ['websocket'],
      reconnection: false,
    });

    await new Promise<void>(resolve => goodClient.on('connect', () => resolve()));

    const forbiddenDeptErr = await new Promise<any>(resolve => {
      goodClient.once('error', (payload) => resolve(payload));
      goodClient.emit('joinDepartment', 'dept-cybersec');
    });
    assert.equal(forbiddenDeptErr.code, 'ROOM_FORBIDDEN');

    const forbiddenTicketErr = await new Promise<any>(resolve => {
      goodClient.once('error', (payload) => resolve(payload));
      goodClient.emit('joinTicket', 13);
    });
    assert.equal(forbiddenTicketErr.code, 'ROOM_FORBIDDEN');

    const allowedDeptJoin = await new Promise<any>(resolve => {
      goodClient.once('joined', (payload) => resolve(payload));
      goodClient.emit('joinDepartment', 'dept-network');
    });
    assert.equal(allowedDeptJoin.room, 'dept:dept-network:tickets');

    goodClient.close();
    await new Promise<void>(resolve => io.close(() => resolve()));
  });
});
