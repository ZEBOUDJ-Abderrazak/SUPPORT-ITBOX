import { Router } from 'express';
import multer from 'multer';
import { createTicket, getTickets, updateTicketStatus, reassignDepartment, completeTicket, openTicket, updateTicket, deleteTicket } from '../controllers/ticketController';
import { authMiddleware, adminOnly } from '../middleware/auth';

const upload = multer({ storage: multer.memoryStorage() });
const router = Router();

router.post('/', authMiddleware, upload.array('files'), createTicket);
router.get('/', authMiddleware, getTickets);
router.patch('/:id/status', authMiddleware, updateTicketStatus);
router.patch('/:id/complete', authMiddleware, completeTicket);
router.patch('/:id/open', authMiddleware, openTicket);
router.patch('/:id/department', authMiddleware, adminOnly, reassignDepartment);
router.put('/:id', authMiddleware, updateTicket);
router.delete('/:id', authMiddleware, deleteTicket);

export default router;
