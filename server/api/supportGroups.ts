import { Router, Response } from 'express';
import { enterpriseSupportGroups } from '../utils/enterpriseData';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';

const router = Router();
let supportGroups = [...enterpriseSupportGroups];

router.use(authenticate);

// Get support groups (internal operational roles & auditor only; scoped for dept roles)
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const role = user.role as Role;
  if ([Role.CLIENT_USER, Role.CLIENT_ADMIN, Role.TELEPHONY_OPERATOR].includes(role)) {
    auditDenial(user, Resource.DEPARTMENT, Action.READ, req, null, 'External/telephony role cannot enumerate internal support groups');
    return res.status(403).json({ error: 'FORBIDDEN: Internal support groups are restricted to IT personnel' });
  }
  if ([Role.DEPT_MANAGER, Role.AGENT_L1, Role.AGENT_L2, Role.AGENT_L3].includes(role)) {
    const userDept = user.departmentId || user.defaultDeptId;
    if (!userDept) return res.json([]);
    return res.json(supportGroups.filter(g => g.departmentId === userDept));
  }
  return res.json(supportGroups);
});

// Create support group (ADMIN / SUPER_ADMIN only)
router.post('/', authorize(Resource.DEPARTMENT, Action.CREATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (![Role.ADMIN, Role.SUPER_ADMIN].includes(user.role)) {
      auditDenial(user, Resource.DEPARTMENT, Action.CREATE, req, null, 'Admin required to create support group');
      return res.status(403).json({ error: 'FORBIDDEN: Only administrators can create support groups' });
    }
    if (!req.body?.name || typeof req.body.name !== 'string') {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Support group name is required' });
    }
    const newGroup = {
      id: `grp-${Date.now()}`,
      name: String(req.body.name).trim(),
      leaderId: req.body.leaderId || user.id,
      leaderName: req.body.leaderName || user.fullName || 'Admin Leader',
      departmentId: req.body.departmentId || 'dept-general',
      departmentName: req.body.departmentName || 'General Helpdesk',
      description: req.body.description || '',
      color: req.body.color || '#2563eb',
      tier: req.body.tier || 'L1',
      slaHours: Number(req.body.slaHours) || 8,
      agentIds: Array.isArray(req.body.agentIds) ? req.body.agentIds : [],
      agentCount: Array.isArray(req.body.agentIds) ? req.body.agentIds.length : 1,
      supportedCategories: Array.isArray(req.body.supportedCategories) ? req.body.supportedCategories : [],
      activeTicketCount: 0,
      resolvedTicketCount: 0,
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
    };
    supportGroups.push(newGroup as any);
    auditSuccess(user, Resource.DEPARTMENT, Action.CREATE, req, newGroup.id);
    res.status(201).json(newGroup);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create support group: ' + err.message });
  }
});

// Update support group (ADMIN / SUPER_ADMIN only)
router.put('/:id', authorize(Resource.DEPARTMENT, Action.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (![Role.ADMIN, Role.SUPER_ADMIN].includes(user.role)) {
      auditDenial(user, Resource.DEPARTMENT, Action.UPDATE, req, req.params.id, 'Admin required to update support group');
      return res.status(403).json({ error: 'FORBIDDEN: Only administrators can modify support groups' });
    }
    const { id } = req.params;
    const idx = supportGroups.findIndex(g => g.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Support group not found' });
    }
    const { name, leaderId, leaderName, departmentId, departmentName, description, color, tier, slaHours, agentIds, supportedCategories, isActive } = req.body || {};
    const patch: Record<string, any> = {};
    if (name !== undefined) patch.name = String(name).trim();
    if (leaderId !== undefined) patch.leaderId = leaderId;
    if (leaderName !== undefined) patch.leaderName = leaderName;
    if (departmentId !== undefined) patch.departmentId = departmentId;
    if (departmentName !== undefined) patch.departmentName = departmentName;
    if (description !== undefined) patch.description = description;
    if (color !== undefined) patch.color = color;
    if (tier !== undefined) patch.tier = tier;
    if (slaHours !== undefined) patch.slaHours = Number(slaHours);
    if (Array.isArray(agentIds)) {
      patch.agentIds = agentIds;
      patch.agentCount = agentIds.length;
    }
    if (Array.isArray(supportedCategories)) patch.supportedCategories = supportedCategories;
    if (isActive !== undefined) patch.isActive = Boolean(isActive);

    supportGroups[idx] = { ...supportGroups[idx], ...patch };
    auditSuccess(user, Resource.DEPARTMENT, Action.UPDATE, req, id);
    res.json(supportGroups[idx]);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update support group: ' + err.message });
  }
});

// Delete support group (ADMIN / SUPER_ADMIN only)
router.delete('/:id', authorize(Resource.DEPARTMENT, Action.DELETE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (![Role.ADMIN, Role.SUPER_ADMIN].includes(user.role)) {
      auditDenial(user, Resource.DEPARTMENT, Action.DELETE, req, req.params.id, 'Admin required to delete support group');
      return res.status(403).json({ error: 'FORBIDDEN: Only administrators can delete support groups' });
    }
    const { id } = req.params;
    supportGroups = supportGroups.filter(g => g.id !== id);
    auditSuccess(user, Resource.DEPARTMENT, Action.DELETE, req, id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete support group: ' + err.message });
  }
});

export default router;
