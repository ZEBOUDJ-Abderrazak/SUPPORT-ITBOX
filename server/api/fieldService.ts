import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditDenial } from '../utils/accessLog';

const router = Router();
const prismaClient = prisma as any;

router.use(authenticate);

// Get work orders (scoped by role, fail closed for org-less clients)
router.get('/', authorize(Resource.WORK_ORDER, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    let where: any = {};
    if (user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) {
      if (!user.organizationId) {
        return res.json([]);
      }
      where.organizationId = user.organizationId;
    } else if (user.role === Role.FIELD_TECH) {
      where.technicianId = user.id;
    }
    const orders = await prismaClient.workOrder.findMany({ where });
    res.json(orders);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch work orders: ' + err.message });
  }
});

// Create work order
router.post('/', authorize(Resource.WORK_ORDER, Action.CREATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    const { ticketId, ticketKey, ticketTitle, organizationId, siteAddress, contactName, contactPhone, technicianId, technicianName, scheduledDate, timeWindow, purpose, partsUsed, billableHours } = req.body || {};
    if (!organizationId || !purpose || typeof purpose !== 'string' || !purpose.trim()) {
      return res.status(400).json({ error: 'organizationId and purpose are required' });
    }
    if ((user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) && user.organizationId !== organizationId) {
      auditDenial(user, Resource.WORK_ORDER, Action.CREATE, req, null, 'Cross-organization work order creation denied');
      return res.status(403).json({ error: 'OUT_OF_SCOPE: Cannot create work order for another organization' });
    }
    const orgs = await prismaClient.organization.findMany();
    if (!orgs.some((o: any) => o.id === organizationId)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Unknown organizationId' });
    }
    if (ticketId !== undefined && ticketId !== null && ticketId !== '') {
      const ticket = await prismaClient.ticket.findUnique({ where: { id: Number(ticketId) } });
      if (!ticket) {
        return res.status(400).json({ error: 'VALIDATION_ERROR: Referenced ticket not found' });
      }
    }
    const parsedHours = billableHours !== undefined ? Number(billableHours) : 0;
    if (!Number.isFinite(parsedHours) || parsedHours < 0) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: billableHours must be non-negative' });
    }

    const order = await prismaClient.workOrder.create({
      data: {
        ticketId: ticketId ? Number(ticketId) : undefined,
        ticketKey: ticketKey || undefined,
        ticketTitle: ticketTitle || undefined,
        organizationId,
        siteAddress: siteAddress || '',
        contactName: contactName || '',
        contactPhone: contactPhone || '',
        technicianId: technicianId || undefined,
        technicianName: technicianName || undefined,
        scheduledDate: scheduledDate || undefined,
        timeWindow: timeWindow || undefined,
        purpose: purpose.trim(),
        partsUsed: Array.isArray(partsUsed) ? partsUsed : [],
        billableHours: parsedHours,
      },
    });
    res.status(201).json(order);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create work order: ' + err.message });
  }
});

// Update work order (Field Tech can only update own work orders)
router.put('/:id', authorize(Resource.WORK_ORDER, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    const { id } = req.params;
    const existingList = await prismaClient.workOrder.findMany({});
    const existing = existingList.find((w: any) => w.id === id);
    if (!existing) return res.status(404).json({ error: 'Work order not found' });

    if (user.role === Role.FIELD_TECH && existing.technicianId !== user.id) {
      auditDenial(user, Resource.WORK_ORDER, Action.UPDATE, req, id, 'Field Tech attempted to update unassigned work order');
      return res.status(403).json({ error: 'FORBIDDEN: Can only update your own assigned work orders' });
    }
    if ((user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) && (!user.organizationId || existing.organizationId !== user.organizationId)) {
      auditDenial(user, Resource.WORK_ORDER, Action.UPDATE, req, id, 'Client attempted cross-org work order update');
      return res.status(403).json({ error: 'OUT_OF_SCOPE: Cannot update work order outside your organization' });
    }

    const allowedFields: Record<string, any> = {};
    const { status, workPerformed, partsUsed, checkInAt, checkOutAt, billableHours, customerSignature, scheduledDate, timeWindow, technicianId, technicianName } = req.body || {};
    if (status !== undefined) allowedFields.status = status;
    if (workPerformed !== undefined) allowedFields.workPerformed = String(workPerformed);
    if (partsUsed !== undefined) allowedFields.partsUsed = Array.isArray(partsUsed) ? partsUsed : [];
    if (checkInAt !== undefined) allowedFields.checkInAt = checkInAt;
    if (checkOutAt !== undefined) allowedFields.checkOutAt = checkOutAt;
    if (billableHours !== undefined) {
      const parsed = Number(billableHours);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return res.status(400).json({ error: 'VALIDATION_ERROR: billableHours must be non-negative' });
      }
      allowedFields.billableHours = parsed;
    }
    if (customerSignature !== undefined) allowedFields.customerSignature = Boolean(customerSignature);
    if (user.role !== Role.FIELD_TECH) {
      if (scheduledDate !== undefined) allowedFields.scheduledDate = scheduledDate;
      if (timeWindow !== undefined) allowedFields.timeWindow = timeWindow;
      if (technicianId !== undefined) allowedFields.technicianId = technicianId;
      if (technicianName !== undefined) allowedFields.technicianName = technicianName;
    }

    const order = await prismaClient.workOrder.update({
      where: { id },
      data: allowedFields,
    });
    res.json(order);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update work order: ' + err.message });
  }
});

export default router;
