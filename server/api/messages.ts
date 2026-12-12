import { Router } from 'express';
import multer from 'multer';
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { prisma } from '../utils/prisma';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { saveLocalFile, validateUploadFile } from '../utils/localStorage';
import { guardTicketAccess } from '../middleware/rbac';
import { auditDenial } from '../utils/accessLog';

const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

const CLIENT_ROLES = new Set(['CLIENT_USER', 'CLIENT_ADMIN', 'CUSTOMER_USER', 'CUSTOMER_ADMIN', 'USER']);

// Get all messages for a ticket (internal notes hidden from all client roles)
router.get('/:ticketId/messages', authMiddleware, async (req: AuthRequest, res) => {
  const ticketId = Number(req.params.ticketId);
  if (Number.isNaN(ticketId)) return res.status(400).json({ error: 'Invalid ticket ID' });
  const user = req.user;

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const guard = guardTicketAccess(user, ticket, 'read');
  if (!guard.allowed) {
    auditDenial(user.id, user.role, 'MESSAGE', 'read', req.ip || '127.0.0.1', guard.reason || 'Forbidden', ticketId);
    return res.status(403).json({ error: guard.reason || 'Forbidden' });
  }

  const whereClause: any = { ticketId };
  if (CLIENT_ROLES.has(user.role)) {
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
  if (Number.isNaN(ticketId)) return res.status(400).json({ error: 'Invalid ticket ID' });
  const user = req.user;
  const { body, isInternal } = req.body;
  const files = req.files as Express.Multer.File[];

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  // Disallow Finance, Auditor, Telephony Operator, API_SERVICE from replying/editing
  if (['FINANCE', 'AUDITOR', 'TELEPHONY_OPERATOR', 'API_SERVICE'].includes(user.role)) {
    auditDenial(user.id, user.role, 'MESSAGE', 'create', req.ip || '127.0.0.1', `Role ${user.role} has read-only ticket access and cannot post replies`, ticketId);
    return res.status(403).json({ error: `Forbidden: Role ${user.role} cannot post replies or work notes to tickets` });
  }

  const guard = guardTicketAccess(user, ticket, 'update');
  if (!guard.allowed) {
    auditDenial(user.id, user.role, 'MESSAGE', 'create', req.ip || '127.0.0.1', guard.reason || 'Forbidden', ticketId);
    return res.status(403).json({ error: guard.reason || 'Forbidden' });
  }

  const cleanBody = DOMPurify.sanitize(typeof body === 'string' ? body : '', {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'pre', 'code'],
    ALLOWED_ATTR: ['href'],
  }).trim();

  if (!cleanBody && (!files || files.length === 0)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR: Message body or file attachment is required' });
  }

  let attachmentPaths: string[] = [];
  if (files && files.length > 0) {
    for (const file of files) {
      const check = validateUploadFile(file);
      if (!check.valid) {
        return res.status(400).json({ error: `INVALID_UPLOAD: ${check.reason}` });
      }
    }
    const rawClientName = (user.fullName || user.email || 'user').split('@')[0];
    const cleanClientName = rawClientName.replace(/[^a-zA-Z0-9-_]/g, '_');
    const cleanTicketKey = (ticket.ticketKey || `TKT-${ticketId}`).replace(/[^a-zA-Z0-9-_]/g, '_');

    for (const file of files) {
      const cleanOriginalName = file.originalname.replace(/[^a-zA-Z0-9.-_]/g, '_');
      const customFileName = `${cleanClientName}_${cleanTicketKey}_${cleanOriginalName}`;

      const savedPath = await saveLocalFile(file, ticketId, customFileName);
      attachmentPaths.push(JSON.stringify({ name: customFileName, path: savedPath }));
    }
  }

  const isClientRole = CLIENT_ROLES.has(user.role);
  const isInternalBool = !isClientRole ? (isInternal === 'true' || isInternal === true) : false;

  const message = await prisma.ticketMessage.create({
    data: {
      ticketId,
      senderId: user.id,
      body: cleanBody || '(Attachment)',
      isInternal: isInternalBool,
      attachments: attachmentPaths.length > 0 ? JSON.stringify(attachmentPaths) : null,
    },
    include: { sender: { select: { id: true, email: true, fullName: true, role: true } } },
  });

  const io = req.app.get('io');
  if (io) {
    if (isInternalBool) {
      // Only staff subscribers receive internal notes over WebSocket
      io.to(`ticket:${ticketId}:staff`).emit('message:new', message);
      io.to('staff:global:tickets').emit('message:new', message);
    } else {
      io.to(`ticket:${ticketId}`).emit('message:new', message);
    }
  }

  res.status(201).json(message);
});

export default router;
