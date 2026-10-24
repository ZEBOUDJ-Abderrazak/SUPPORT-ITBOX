import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../utils/prisma';
import { uploadToS3 } from '../utils/s3';
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';

const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

export const createTicket = async (req: AuthRequest, res: Response) => {
  const { title, description, chosenDeptId, otAssetTag, priority } = req.body;
  const userId = req.user.id;
  const files = req.files as Express.Multer.File[];

  const cleanDescription = DOMPurify.sanitize(description, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'pre', 'code', 'img'],
    ALLOWED_ATTR: ['href', 'src', 'alt']
  });

  let assignedDeptId = chosenDeptId === 'general' ? null : chosenDeptId;

  const ticket = await prisma.ticket.create({
    data: {
      title,
      description: cleanDescription,
      createdById: userId,
      assignedDeptId,
      departmentChosenByUser: chosenDeptId,
      otAssetTag,
      priority: priority || 'MEDIUM',
    },
  });

  const updatedTicket = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { ticketKey: `TKT-${new Date().getFullYear()}-${String(ticket.id).padStart(4, '0')}` }
  });

  if (files) {
    const clientUser = await prisma.user.findUnique({ where: { id: userId } });
    const rawClientName = (clientUser?.fullName || clientUser?.email || 'client').split('@')[0];
    const cleanClientName = rawClientName.replace(/[^a-zA-Z0-9-_]/g, '_');
    const cleanTicketKey = updatedTicket.ticketKey.replace(/[^a-zA-Z0-9-_]/g, '_');

    for (const file of files) {
      const cleanOriginalName = file.originalname.replace(/[^a-zA-Z0-9.-_]/g, '_');
      const customFileName = `${cleanClientName}_${cleanTicketKey}_${cleanOriginalName}`;

      const s3Path = await uploadToS3(file, ticket.id, customFileName);
      await prisma.attachment.create({
        data: { ticketId: ticket.id, fileName: customFileName, s3Path, uploadedBy: userId },
      });
    }
  }

  const io = req.app.get('io');
  io.to(`dept:${assignedDeptId || 'unassigned'}`).emit('ticket:new', updatedTicket);

  res.status(201).json(updatedTicket);
};

export const getTickets = async (req: AuthRequest, res: Response) => {
  const { status, priority } = req.query;
  const user = req.user;

  let where: any = {};

  if (user.role === 'AGENT') {
    // Agents only see tickets assigned to their department
    if (user.defaultDeptId) {
      where.assignedDeptId = user.defaultDeptId;
    } else {
      // Agent with no dept sees nothing
      return res.json([]);
    }
  } else if (user.role === 'USER') {
    where.createdById = user.id;
  }
  // ADMIN sees all (where stays empty, filtered by optional header below)
  const contextDept = req.headers['x-department-context'] as string;
  if (user.role === 'ADMIN' && contextDept) {
    where.assignedDeptId = contextDept;
  }

  if (status) where.status = status;
  if (priority) where.priority = priority;

  const tickets = await prisma.ticket.findMany({
    where,
    include: { 
      assignedDept: true, 
      attachments: true,
      auditLogs: { include: { user: { select: { fullName: true, email: true, role: true } } }, orderBy: { timestamp: 'desc' } }
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(tickets);
};

export const updateTicketStatus = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { status, priority } = req.body;

  const oldTicket = await prisma.ticket.findUnique({ where: { id: Number(id) } });
  if (!oldTicket) return res.status(404).json({ error: 'Ticket not found' });

  let updateData: any = {};
  if (status) updateData.status = status;
  if (priority) updateData.priority = priority;

  const ticket = await prisma.ticket.update({
    where: { id: Number(id) },
    data: updateData,
  });

  if (status) {
    await prisma.auditLog.create({
      data: { 
        ticketId: ticket.id, 
        action: 'STATUS_CHANGE', 
        oldValue: JSON.stringify({ status: oldTicket.status }), 
        newValue: JSON.stringify({ status }), 
        performedBy: req.user.id 
      },
    });
  }
  if (priority) {
    await prisma.auditLog.create({
      data: { 
        ticketId: ticket.id, 
        action: 'PRIORITY_CHANGE', 
        oldValue: JSON.stringify({ priority: oldTicket.priority }), 
        newValue: JSON.stringify({ priority }), 
        performedBy: req.user.id 
      },
    });
  }
  res.json(ticket);
};

export const completeTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const ticket = await prisma.ticket.findFirst({ where: { id: ticketId, createdById: req.user.id } });
  if (!ticket) return res.status(403).json({ error: 'Not your ticket' });
  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data: { status: 'COMPLETED', completedAt: new Date() },
  });
  await prisma.auditLog.create({
    data: { ticketId, action: 'USER_COMPLETED', oldValue: JSON.stringify({ status: ticket.status }), newValue: JSON.stringify({ status: 'COMPLETED' }), performedBy: req.user.id },
  });
  res.json(updated);
};

export const openTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const ticket = await prisma.ticket.findFirst({ where: { id: ticketId, createdById: req.user.id } });
  if (!ticket) return res.status(403).json({ error: 'Not your ticket' });
  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data: { status: 'OPEN', completedAt: null },
  });
  await prisma.auditLog.create({
    data: { ticketId, action: 'USER_REOPENED', oldValue: JSON.stringify({ status: ticket.status }), newValue: JSON.stringify({ status: 'OPEN' }), performedBy: req.user.id },
  });
  res.json(updated);
};

export const reassignDepartment = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const { newDeptId } = req.body;
  const oldTicket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data: { assignedDeptId: newDeptId },
  });
  await prisma.auditLog.create({
    data: { ticketId, action: 'DEPARTMENT_REASSIGNED', oldValue: JSON.stringify({ assignedDeptId: oldTicket?.assignedDeptId }), newValue: JSON.stringify({ assignedDeptId: newDeptId }), performedBy: req.user.id },
  });
  res.json(updated);
};

export const updateTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const { title, description, priority, otAssetTag, assignedToUserId, assignedDeptId, status } = req.body;
  const userId = req.user.id;

  const oldTicket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!oldTicket) return res.status(404).json({ error: 'Ticket not found' });

  if (req.user.role !== 'ADMIN' && oldTicket.createdById !== userId && oldTicket.assignedToUserId !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  let updateData: any = {};
  if (title !== undefined) updateData.title = title;
  if (description !== undefined) {
    updateData.description = DOMPurify.sanitize(description, {
      ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'pre', 'code', 'img'],
      ALLOWED_ATTR: ['href', 'src', 'alt']
    });
  }
  if (priority !== undefined) updateData.priority = priority;
  if (otAssetTag !== undefined) updateData.otAssetTag = otAssetTag;
  if (assignedToUserId !== undefined) updateData.assignedToUserId = assignedToUserId || null;
  if (assignedDeptId !== undefined) updateData.assignedDeptId = assignedDeptId === 'general' ? null : (assignedDeptId || null);
  if (status !== undefined) updateData.status = status;

  const ticket = await prisma.ticket.update({
    where: { id: ticketId },
    data: updateData,
  });

  if (status && status !== oldTicket.status) {
    await prisma.auditLog.create({
      data: { ticketId, action: 'STATUS_CHANGE', oldValue: JSON.stringify({ status: oldTicket.status }), newValue: JSON.stringify({ status }), performedBy: userId }
    });
  }
  if (priority && priority !== oldTicket.priority) {
    await prisma.auditLog.create({
      data: { ticketId, action: 'PRIORITY_CHANGE', oldValue: JSON.stringify({ priority: oldTicket.priority }), newValue: JSON.stringify({ priority }), performedBy: userId }
    });
  }
  if (assignedDeptId !== undefined && assignedDeptId !== oldTicket.assignedDeptId) {
    await prisma.auditLog.create({
      data: { ticketId, action: 'DEPARTMENT_REASSIGNED', oldValue: JSON.stringify({ assignedDeptId: oldTicket.assignedDeptId }), newValue: JSON.stringify({ assignedDeptId }), performedBy: userId }
    });
  }
  if (assignedToUserId !== undefined && assignedToUserId !== oldTicket.assignedToUserId) {
    await prisma.auditLog.create({
      data: { ticketId, action: 'ASSIGNEE_CHANGED', oldValue: JSON.stringify({ assignedToUserId: oldTicket.assignedToUserId }), newValue: JSON.stringify({ assignedToUserId }), performedBy: userId }
    });
  }

  res.json(ticket);
};

export const deleteTicket = async (req: AuthRequest, res: Response) => {
  const ticketId = Number(req.params.id);

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  if (req.user.role !== 'ADMIN' && ticket.createdById !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  try {
    await prisma.auditLog.deleteMany({ where: { ticketId } });
    await prisma.ticketMessage.deleteMany({ where: { ticketId } });
    await prisma.attachment.deleteMany({ where: { ticketId } });
    
    await prisma.ticket.delete({
      where: { id: ticketId }
    });
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to delete ticket: ' + error.message });
  }
};
