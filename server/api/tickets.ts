import { Router } from 'express';
import multer from 'multer';
import {
  createTicket,
  getTickets,
  exportTicketsCsv,
  getTicketById,
  updateTicketStatus,
  reassignDepartment,
  completeTicket,
  openTicket,
  updateTicket,
  deleteTicket,
  addWorkLog,
  claimTicket,
  releaseTicket,
} from '../controllers/ticketController';
import { authenticate, authorize } from '../middleware/rbac';
import { scopeTicket } from '../middleware/scope';
import { Resource, Action } from '../../shared/rbac';

const upload = multer({ storage: multer.memoryStorage() });
const router = Router();

router.use(authenticate);

router.get('/', authorize(Resource.TICKET, Action.READ), scopeTicket, getTickets);
router.get('/export', authorize(Resource.TICKET, Action.EXPORT), scopeTicket, exportTicketsCsv);
router.get('/:id', authorize(Resource.TICKET, Action.READ), scopeTicket, getTicketById);
router.post('/', authorize(Resource.TICKET, Action.CREATE), upload.array('files'), createTicket);

// Ticket Claim & Release (Take & Make Free / Libérer)
router.patch('/:id/claim', authorize(Resource.TICKET, Action.UPDATE), claimTicket);
router.post('/:id/claim', authorize(Resource.TICKET, Action.UPDATE), claimTicket);
router.patch('/:id/release', authorize(Resource.TICKET, Action.UPDATE), releaseTicket);
router.post('/:id/release', authorize(Resource.TICKET, Action.UPDATE), releaseTicket);

router.patch('/:id/status', authorize(Resource.TICKET, Action.UPDATE), scopeTicket, updateTicketStatus);
router.patch('/:id/complete', authorize(Resource.TICKET, Action.UPDATE), completeTicket);
router.patch('/:id/open', authorize(Resource.TICKET, Action.UPDATE), openTicket);
router.patch('/:id/department', authorize(Resource.TICKET, Action.ASSIGN), reassignDepartment);
router.post('/:id/worklogs', authorize(Resource.TICKET, Action.UPDATE), addWorkLog);
router.put('/:id', authorize(Resource.TICKET, Action.UPDATE), scopeTicket, updateTicket);
router.delete('/:id', authorize(Resource.TICKET, Action.DELETE), deleteTicket);

export default router;
