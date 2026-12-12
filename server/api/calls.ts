import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, authorize, AuthenticatedRequest } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';

const router = Router();
const prismaClient = prisma as any;

router.use(authenticate);

// Get call history
router.get('/', authorize(Resource.CALL_LOG, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const calls = await prismaClient.callRecord.findMany();
    res.json(calls);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch call records: ' + err.message });
  }
});

// Log a call (inbound or outbound)
router.post('/', authorize(Resource.CALL_LOG, Action.CREATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { contactName, phoneNumber, organizationId, ticketId, ticketKey, direction, durationSeconds, outcome, notes, followUpDate } = req.body || {};
    const user = req.user;
    if (!contactName || !phoneNumber) {
      return res.status(400).json({ error: 'Contact Name and Phone Number are required.' });
    }
    const call = await prismaClient.callRecord.create({
      data: {
        contactName,
        phoneNumber,
        organizationId,
        ticketId,
        ticketKey,
        direction: direction || 'OUTBOUND',
        durationSeconds: Number(durationSeconds) || 60,
        outcome: outcome || 'RESOLVED',
        notes: notes || '',
        agentId: user?.id,
        agentName: user?.fullName || user?.email,
        followUpDate,
      },
    });
    res.status(201).json(call);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to log call: ' + err.message });
  }
});

export default router;
