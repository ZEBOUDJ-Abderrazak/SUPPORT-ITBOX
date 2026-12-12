import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, authorize, AuthenticatedRequest } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';

const router = Router();
const prismaClient = prisma as any;

router.use(authenticate);

// Get automation rules
router.get('/', authorize(Resource.AUTOMATION_RULE, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rules = await prismaClient.automationRule.findMany();
    res.json(rules);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch automation rules: ' + err.message });
  }
});

// Update automation rule
router.put('/:id', authorize(Resource.AUTOMATION_RULE, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, trigger, conditionSummary, actionSummary, isActive } = req.body || {};
    const safeData: Record<string, any> = {};
    if (name !== undefined) safeData.name = name;
    if (trigger !== undefined) safeData.trigger = trigger;
    if (conditionSummary !== undefined) safeData.conditionSummary = conditionSummary;
    if (actionSummary !== undefined) safeData.actionSummary = actionSummary;
    if (isActive !== undefined) safeData.isActive = Boolean(isActive);

    const rule = await prismaClient.automationRule.update({
      where: { id },
      data: safeData,
    });
    res.json(rule);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update automation rule: ' + err.message });
  }
});

export default router;
