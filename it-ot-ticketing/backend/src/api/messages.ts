import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../utils/prisma';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { uploadToS3 } from '../utils/s3';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// Get all messages for a ticket
router.get('/:ticketId/messages', authMiddleware, async (req: AuthRequest, res) => {
  const ticketId = Number(req.params.ticketId);
  const user = req.user;

  // Ensure access: owner, admin, or agent in dept
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  if (user.role === 'USER' && ticket.createdById !== user.id)
    return res.status(403).json({ error: 'Forbidden' });

  let whereClause: any = { ticketId };
  if (user.role === 'USER') {
    whereClause.isInternal = false;
  }

  const messages = await prisma.ticketMessage.findMany({
    where: whereClause,
    include: { sender: { select: { id: true, email: true, fullName: true, role: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json(messages);
});

// Post a message with optional attachments
router.post('/:ticketId/messages', authMiddleware, upload.array('files'), async (req: AuthRequest, res) => {
  const ticketId = Number(req.params.ticketId);
  const user = req.user;
  const { body, isInternal } = req.body;
  const files = req.files as Express.Multer.File[];

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  if (user.role === 'USER' && ticket.createdById !== user.id)
    return res.status(403).json({ error: 'Forbidden' });

  let attachmentPaths: string[] = [];
  if (files && files.length > 0) {
    const rawClientName = (user.fullName || user.email || 'user').split('@')[0];
    const cleanClientName = rawClientName.replace(/[^a-zA-Z0-9-_]/g, '_');
    const cleanTicketKey = (ticket.ticketKey || `TKT-${ticketId}`).replace(/[^a-zA-Z0-9-_]/g, '_');

    for (const file of files) {
      const cleanOriginalName = file.originalname.replace(/[^a-zA-Z0-9.-_]/g, '_');
      const customFileName = `${cleanClientName}_${cleanTicketKey}_${cleanOriginalName}`;

      const path = await uploadToS3(file, ticketId, customFileName);
      attachmentPaths.push(JSON.stringify({ name: customFileName, path }));
    }
  }

  const isInternalBool = (user.role !== 'USER') ? (isInternal === 'true' || isInternal === true) : false;

  const message = await prisma.ticketMessage.create({
    data: {
      ticketId,
      senderId: user.id,
      body,
      isInternal: isInternalBool,
      attachments: attachmentPaths.length > 0 ? JSON.stringify(attachmentPaths) : null,
    },
    include: { sender: { select: { id: true, email: true, fullName: true, role: true } } },
  });

  // Emit via socket.io
  const io = req.app.get('io');
  io.to(`ticket:${ticketId}`).emit('message:new', message);

  res.status(201).json(message);
});

export default router;
