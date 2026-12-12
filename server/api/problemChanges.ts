import { Router, Response } from 'express';
import { enterpriseProblemChanges } from '../utils/enterpriseData';
import { authenticate, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';

const router = Router();
let problemChanges = [...enterpriseProblemChanges];

const READ_ALLOWED_ROLES = new Set<string>([
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.DEPT_MANAGER,
  Role.AGENT_L3,
  Role.AGENT_L2,
  Role.AUDITOR,
]);

const WRITE_ALLOWED_ROLES = new Set<string>([
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.DEPT_MANAGER,
  Role.AGENT_L3,
  Role.AGENT_L2,
]);

router.use(authenticate);

router.get('/', (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  if (!READ_ALLOWED_ROLES.has(user.role)) {
    auditDenial(user, Resource.TICKET, Action.READ, req, null, `Role ${user.role} denied access to Problem & Change CAB records`);
    return res.status(403).json({ error: 'FORBIDDEN: Problem & Change Management is restricted to IT Operations leadership and Auditors' });
  }
  const { type } = req.query;
  if (type) {
    return res.json(problemChanges.filter(p => p.type === type));
  }
  res.json(problemChanges);
});

router.post('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (!WRITE_ALLOWED_ROLES.has(user.role)) {
      auditDenial(user, Resource.TICKET, Action.CREATE, req, null, `Role ${user.role} cannot create Problem/Change records`);
      return res.status(403).json({ error: 'FORBIDDEN: Insufficient permissions to create Problem or Change records' });
    }
    if (!req.body?.title || typeof req.body.title !== 'string') {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Title is required' });
    }
    const isProblem = req.body.type === 'PROBLEM';
    const prefix = isProblem ? 'PRB' : 'CHG';
    const num = `${prefix}-${new Date().getFullYear()}-${String(problemChanges.length + 1).padStart(4, '0')}`;
    const item = {
      id: `${prefix.toLowerCase()}-${Date.now()}`,
      recordNumber: num,
      type: req.body.type === 'CHANGE' ? 'CHANGE' : 'PROBLEM',
      title: String(req.body.title).trim(),
      description: req.body.description || '',
      status: req.body.status || (isProblem ? 'ASSESSMENT' : 'CAB_APPROVAL'),
      priority: req.body.priority || 'MEDIUM',
      riskLevel: req.body.riskLevel || 'MEDIUM',
      plannedStartDate: req.body.plannedStartDate || new Date().toISOString().slice(0, 10),
      plannedEndDate: req.body.plannedEndDate || new Date().toISOString().slice(0, 10),
      affectedService: req.body.affectedService || 'Infrastructure Core',
      changeWindow: req.body.changeWindow || 'Standard Maintenance Window',
      approvalStatus: 'PENDING',
      linkedIncidentIds: Array.isArray(req.body.linkedIncidentIds) ? req.body.linkedIncidentIds : [],
      ownerName: req.body.ownerName || user.fullName || 'Operations Lead',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    problemChanges.unshift(item as any);
    auditSuccess(user, Resource.TICKET, Action.CREATE, req, item.id);
    res.status(201).json(item);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create record: ' + err.message });
  }
});

router.put('/:id', (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (!WRITE_ALLOWED_ROLES.has(user.role)) {
      auditDenial(user, Resource.TICKET, Action.UPDATE, req, req.params.id, `Role ${user.role} cannot update Problem/Change records`);
      return res.status(403).json({ error: 'FORBIDDEN: Insufficient permissions to update Problem or Change records' });
    }
    const { id } = req.params;
    const idx = problemChanges.findIndex(p => p.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Record not found' });

    const { approvalStatus, status, priority, riskLevel, title, description, affectedService, changeWindow, plannedStartDate, plannedEndDate, rootCause, workaround } = req.body || {};

    // CAB approval restricted to ADMIN, SUPER_ADMIN, DEPT_MANAGER
    if (approvalStatus !== undefined && ![Role.SUPER_ADMIN, Role.ADMIN, Role.DEPT_MANAGER].includes(user.role)) {
      auditDenial(user, Resource.TICKET, Action.APPROVE, req, id, `Role ${user.role} cannot perform CAB approval`);
      return res.status(403).json({ error: 'FORBIDDEN: Only Administrators or Department Managers may approve or reject CAB changes' });
    }

    const patch: Record<string, any> = {};
    if (title !== undefined) patch.title = String(title).trim();
    if (description !== undefined) patch.description = description;
    if (status !== undefined) patch.status = status;
    if (priority !== undefined) patch.priority = priority;
    if (riskLevel !== undefined) patch.riskLevel = riskLevel;
    if (affectedService !== undefined) patch.affectedService = affectedService;
    if (changeWindow !== undefined) patch.changeWindow = changeWindow;
    if (plannedStartDate !== undefined) patch.plannedStartDate = plannedStartDate;
    if (plannedEndDate !== undefined) patch.plannedEndDate = plannedEndDate;
    if (rootCause !== undefined) patch.rootCause = rootCause;
    if (workaround !== undefined) patch.workaround = workaround;
    if (approvalStatus !== undefined) patch.approvalStatus = approvalStatus;

    problemChanges[idx] = { ...problemChanges[idx], ...patch };
    auditSuccess(user, Resource.TICKET, Action.UPDATE, req, id);
    res.json(problemChanges[idx]);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update record: ' + err.message });
  }
});

export default router;
