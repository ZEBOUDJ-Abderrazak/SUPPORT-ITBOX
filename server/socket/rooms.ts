import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Role, Action } from '../../shared/rbac';
import { getJwtSecret } from '../utils/jwt';
import { prisma } from '../utils/prisma';
import { guardTicketAccess } from '../middleware/rbac';

const STAFF_ROLES = new Set<string>([
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.DEPT_MANAGER,
  Role.AGENT_L3,
  Role.AGENT_L2,
  Role.AGENT_L1,
  Role.FIELD_TECH,
  Role.AUDITOR,
]);

export function attachSocket(io: Server) {
  io.use(async (socket: Socket, next: (err?: any) => void) => {
    const token = (socket.handshake.auth?.token || socket.handshake.query?.token) as string;
    if (!token) {
      return next(new Error('UNAUTHORIZED: No token provided'));
    }
    try {
      const decoded: any = jwt.verify(token, getJwtSecret());
      const userId = decoded.userId || decoded.id;
      const dbUser = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
      if (!dbUser) {
        return next(new Error('UNAUTHORIZED: User not found'));
      }
      if (dbUser.isBlocked || dbUser.isActive === false) {
        return next(new Error('FORBIDDEN: Account suspended'));
      }
      (socket as any).user = {
        id: dbUser.id,
        role: dbUser.role,
        email: dbUser.email,
        departmentId: dbUser.departmentId || dbUser.defaultDeptId || null,
        defaultDeptId: dbUser.defaultDeptId || dbUser.departmentId || null,
        organizationId: dbUser.organizationId || null,
      };
      next();
    } catch {
      return next(new Error('UNAUTHORIZED: Invalid or expired token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user;
    if (!user) return;

    // Personal user room
    socket.join(`user:${user.id}`);
    // Role room
    socket.join(`role:${user.role}`);

    // Staff-only department room
    if (user.departmentId && [Role.AGENT_L1, Role.AGENT_L2, Role.AGENT_L3, Role.DEPT_MANAGER].includes(user.role)) {
      socket.join(`dept:${user.departmentId}:tickets`);
    }

    // Staff global internal ticket stream for ops admins & auditors
    if ([Role.SUPER_ADMIN, Role.ADMIN, Role.AUDITOR].includes(user.role)) {
      socket.join('staff:global:tickets');
    }

    // Organization room — clients
    if (user.organizationId && [Role.CLIENT_ADMIN, Role.CLIENT_USER].includes(user.role)) {
      socket.join(`org:${user.organizationId}:tickets`);
    }

    // Finance room — invoices/payments only
    if ([Role.FINANCE, Role.ADMIN, Role.SUPER_ADMIN, Role.AUDITOR].includes(user.role)) {
      socket.join('finance:payments');
    }

    // Explicit room join handler with strict RBAC validation
    socket.on('join', async (room: string) => {
      if (typeof room !== 'string' || !room.trim()) {
        socket.emit('error', { code: 'ROOM_FORBIDDEN', room });
        return;
      }

      // Check ticket:<id> rooms via guardTicketAccess
      if (room.startsWith('ticket:')) {
        const ticketId = Number(room.slice('ticket:'.length));
        if (Number.isNaN(ticketId)) {
          socket.emit('error', { code: 'ROOM_FORBIDDEN', room });
          return;
        }
        const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
        const guard = guardTicketAccess(user, ticket, Action.READ);
        if (!guard.allowed) {
          socket.emit('error', { code: 'ROOM_FORBIDDEN', room, reason: guard.reason });
          return;
        }
        socket.join(room);
        if (STAFF_ROLES.has(user.role)) {
          socket.join(`ticket:${ticketId}:staff`);
        }
        socket.emit('joined', { room });
        return;
      }

      const allowed =
        room === `user:${user.id}` ||
        room === `role:${user.role}` ||
        (room === `dept:${user.departmentId}:tickets` &&
          Boolean(user.departmentId) &&
          [Role.AGENT_L1, Role.AGENT_L2, Role.AGENT_L3, Role.DEPT_MANAGER].includes(user.role)) ||
        (room === `org:${user.organizationId}:tickets` &&
          Boolean(user.organizationId) &&
          [Role.CLIENT_ADMIN, Role.CLIENT_USER].includes(user.role)) ||
        (room === 'finance:payments' && [Role.FINANCE, Role.ADMIN, Role.SUPER_ADMIN, Role.AUDITOR].includes(user.role)) ||
        [Role.SUPER_ADMIN, Role.ADMIN].includes(user.role);

      if (!allowed) {
        socket.emit('error', { code: 'ROOM_FORBIDDEN', room });
        return;
      }
      socket.join(room);
      socket.emit('joined', { room });
    });

    // Ticket room helper used by TicketChat
    socket.on('joinTicket', async (ticketIdRaw: number | string) => {
      const ticketId = Number(ticketIdRaw);
      if (Number.isNaN(ticketId)) {
        socket.emit('error', { code: 'ROOM_FORBIDDEN', ticketId: ticketIdRaw });
        return;
      }
      const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
      const guard = guardTicketAccess(user, ticket, Action.READ);
      if (!guard.allowed) {
        socket.emit('error', { code: 'ROOM_FORBIDDEN', ticketId, reason: guard.reason });
        return;
      }
      socket.join(`ticket:${ticketId}`);
      if (STAFF_ROLES.has(user.role)) {
        socket.join(`ticket:${ticketId}:staff`);
      }
      socket.emit('joined', { room: `ticket:${ticketId}` });
    });

    // Department room helper used by AdminDashboard
    socket.on('joinDepartment', (deptId: string) => {
      const isAdmin = user.role === Role.SUPER_ADMIN || user.role === Role.ADMIN || user.role === Role.AUDITOR;
      const isOwnDeptStaff =
        [Role.DEPT_MANAGER, Role.AGENT_L3, Role.AGENT_L2, Role.AGENT_L1].includes(user.role) &&
        Boolean(user.departmentId) &&
        user.departmentId === deptId;

      if (!isAdmin && !isOwnDeptStaff) {
        socket.emit('error', { code: 'ROOM_FORBIDDEN', deptId });
        return;
      }
      socket.join(`dept:${deptId}:tickets`);
      socket.emit('joined', { room: `dept:${deptId}:tickets` });
    });
  });
}
