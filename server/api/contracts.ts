import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditSuccess } from '../utils/accessLog';

const router = Router();
const prismaClient = prisma as any;

router.use(authenticate);

// Get contracts (scoped for clients)
router.get('/', authorize(Resource.CONTRACT, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    let contracts = await prismaClient.contract.findMany();
    if (user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) {
      if (user.organizationId) {
        contracts = contracts.filter((c: any) => c.organizationId === user.organizationId);
      } else {
        contracts = [];
      }
    }
    res.json(contracts);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch contracts: ' + err.message });
  }
});

// Create contract (ADMIN, SUPER_ADMIN, FINANCE via RBAC matrix)
router.post('/', authorize(Resource.CONTRACT, Action.CREATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { organizationId, planName, slaTier, monthlyHours, monthlyFee, currency, startDate, renewalDate, features } = req.body || {};
    if (!organizationId || !planName || typeof planName !== 'string' || !planName.trim()) {
      return res.status(400).json({ error: 'organizationId and planName are required' });
    }

    const orgs = await prismaClient.organization.findMany();
    if (!orgs.some((o: any) => o.id === organizationId)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Unknown organizationId' });
    }

    const parsedHours = monthlyHours !== undefined ? Number(monthlyHours) : 40;
    const parsedFee = monthlyFee !== undefined ? Number(monthlyFee) : 0;
    if (!Number.isFinite(parsedHours) || parsedHours < 0 || !Number.isFinite(parsedFee) || parsedFee < 0) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: monthlyHours and monthlyFee must be non-negative numbers' });
    }

    const safeCurrency = String(currency || 'DZD').toUpperCase();
    if (!['DZD', 'USD', 'EUR', 'GBP'].includes(safeCurrency)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Unsupported currency' });
    }

    const contract = await prismaClient.contract.create({
      data: {
        organizationId,
        planName: planName.trim(),
        slaTier: slaTier || 'GOLD',
        monthlyHours: parsedHours,
        monthlyFee: Number(parsedFee.toFixed(2)),
        currency: safeCurrency,
        startDate,
        renewalDate,
        features: Array.isArray(features) ? features : [],
      },
    });

    await prismaClient.auditLog.create({
      data: {
        ticketId: 0,
        action: 'CONTRACT_CREATED',
        oldValue: null,
        newValue: JSON.stringify({ contractId: contract.id, organizationId, planName: contract.planName }),
        performedBy: req.user.id,
      },
    });
    auditSuccess(req.user, Resource.CONTRACT, Action.CREATE, req, contract.id);

    res.status(201).json(contract);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create contract: ' + err.message });
  }
});

// Update contract (ADMIN, SUPER_ADMIN, FINANCE via RBAC matrix)
router.put('/:id', authorize(Resource.CONTRACT, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { planName, slaTier, monthlyHours, usedHoursThisMonth, monthlyFee, currency, renewalDate, status, features } = req.body || {};
    const safeData: Record<string, any> = {};
    if (planName !== undefined) safeData.planName = String(planName).trim();
    if (slaTier !== undefined) safeData.slaTier = slaTier;
    if (monthlyHours !== undefined) {
      const val = Number(monthlyHours);
      if (!Number.isFinite(val) || val < 0) {
        return res.status(400).json({ error: 'VALIDATION_ERROR: monthlyHours must be non-negative' });
      }
      safeData.monthlyHours = val;
    }
    if (usedHoursThisMonth !== undefined) {
      const val = Number(usedHoursThisMonth);
      if (!Number.isFinite(val) || val < 0) {
        return res.status(400).json({ error: 'VALIDATION_ERROR: usedHoursThisMonth must be non-negative' });
      }
      safeData.usedHoursThisMonth = val;
    }
    if (monthlyFee !== undefined) {
      const val = Number(monthlyFee);
      if (!Number.isFinite(val) || val < 0) {
        return res.status(400).json({ error: 'VALIDATION_ERROR: monthlyFee must be non-negative' });
      }
      safeData.monthlyFee = Number(val.toFixed(2));
    }
    if (currency !== undefined) {
      const safeCurrency = String(currency).toUpperCase();
      if (!['DZD', 'USD', 'EUR', 'GBP'].includes(safeCurrency)) {
        return res.status(400).json({ error: 'VALIDATION_ERROR: Unsupported currency' });
      }
      safeData.currency = safeCurrency;
    }
    if (renewalDate !== undefined) safeData.renewalDate = renewalDate;
    if (status !== undefined) safeData.status = status;
    if (Array.isArray(features)) safeData.features = features;

    const contract = await prismaClient.contract.update({
      where: { id },
      data: safeData,
    });

    await prismaClient.auditLog.create({
      data: {
        ticketId: 0,
        action: 'CONTRACT_UPDATED',
        oldValue: null,
        newValue: JSON.stringify({ contractId: id, changes: safeData }),
        performedBy: req.user.id,
      },
    });
    auditSuccess(req.user, Resource.CONTRACT, Action.UPDATE, req, id);

    res.json(contract);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update contract: ' + err.message });
  }
});

export default router;
