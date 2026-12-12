import { Router, Response } from 'express';
import { enterpriseCategories } from '../utils/enterpriseData';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';

const router = Router();
let categories = [...enterpriseCategories];

router.use(authenticate);

// Get all active categories (available to authenticated users for ticket routing)
router.get('/', (req: AuthenticatedRequest, res: Response) => {
  res.json(categories);
});

// Create category (ADMIN / SUPER_ADMIN only)
router.post('/', authorize(Resource.DEPARTMENT, Action.CREATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (![Role.ADMIN, Role.SUPER_ADMIN].includes(user.role)) {
      auditDenial(user, Resource.DEPARTMENT, Action.CREATE, req, null, 'Admin required to create category');
      return res.status(403).json({ error: 'FORBIDDEN: Only administrators can create service categories' });
    }
    if (!req.body?.name || typeof req.body.name !== 'string') {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Category name is required' });
    }
    const newCat = {
      id: `cat-${Date.now()}`,
      name: String(req.body.name).trim(),
      departmentId: req.body.departmentId || 'dept-general',
      departmentName: req.body.departmentName || 'General Helpdesk',
      defaultGroupId: req.body.defaultGroupId || 'grp-1',
      defaultGroupName: req.body.defaultGroupName || 'Helpdesk L1',
      defaultPriority: req.body.defaultPriority || 'MEDIUM',
      slaHours: Number(req.body.slaHours) || 8,
      description: req.body.description || '',
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
    };
    categories.push(newCat as any);
    auditSuccess(user, Resource.DEPARTMENT, Action.CREATE, req, newCat.id);
    res.status(201).json(newCat);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create category: ' + err.message });
  }
});

// Update category (ADMIN / SUPER_ADMIN only)
router.put('/:id', authorize(Resource.DEPARTMENT, Action.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (![Role.ADMIN, Role.SUPER_ADMIN].includes(user.role)) {
      auditDenial(user, Resource.DEPARTMENT, Action.UPDATE, req, req.params.id, 'Admin required to update category');
      return res.status(403).json({ error: 'FORBIDDEN: Only administrators can update service categories' });
    }
    const { id } = req.params;
    const idx = categories.findIndex(c => c.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Category not found' });
    }
    const { name, departmentId, departmentName, defaultGroupId, defaultGroupName, defaultPriority, slaHours, description, isActive } = req.body || {};
    const patch: Record<string, any> = {};
    if (name !== undefined) patch.name = String(name).trim();
    if (departmentId !== undefined) patch.departmentId = departmentId;
    if (departmentName !== undefined) patch.departmentName = departmentName;
    if (defaultGroupId !== undefined) patch.defaultGroupId = defaultGroupId;
    if (defaultGroupName !== undefined) patch.defaultGroupName = defaultGroupName;
    if (defaultPriority !== undefined) patch.defaultPriority = defaultPriority;
    if (slaHours !== undefined) patch.slaHours = Number(slaHours);
    if (description !== undefined) patch.description = description;
    if (isActive !== undefined) patch.isActive = Boolean(isActive);

    categories[idx] = { ...categories[idx], ...patch };
    auditSuccess(user, Resource.DEPARTMENT, Action.UPDATE, req, id);
    res.json(categories[idx]);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update category: ' + err.message });
  }
});

// Delete category (ADMIN / SUPER_ADMIN only)
router.delete('/:id', authorize(Resource.DEPARTMENT, Action.DELETE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (![Role.ADMIN, Role.SUPER_ADMIN].includes(user.role)) {
      auditDenial(user, Resource.DEPARTMENT, Action.DELETE, req, req.params.id, 'Admin required to delete category');
      return res.status(403).json({ error: 'FORBIDDEN: Only administrators can delete service categories' });
    }
    const { id } = req.params;
    categories = categories.filter(c => c.id !== id);
    auditSuccess(user, Resource.DEPARTMENT, Action.DELETE, req, id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete category: ' + err.message });
  }
});

export default router;
