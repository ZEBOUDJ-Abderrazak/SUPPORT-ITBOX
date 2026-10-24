import { Router } from 'express';
import { prisma } from '../utils/prisma';
import { adminOnly } from '../middleware/auth';
import bcrypt from 'bcryptjs';

const router = Router();

router.get('/departments', async (req, res) => {
  const depts = await prisma.department.findMany();
  res.json(depts);
});

router.post('/departments', adminOnly, async (req, res) => {
  const { name, type, slaHours } = req.body;
  try {
    const dept = await prisma.department.create({
      data: {
        name,
        type: type || 'IT',
        slaHours: parseInt(slaHours) || 24
      }
    });
    res.json(dept);
  } catch (error: any) {
    res.status(400).json({ error: 'Department name already exists or is invalid.' });
  }
});


router.get('/stats', adminOnly, async (req, res) => {
  const [total, open, inProgress, completed, closed, critical, high] = await Promise.all([
    prisma.ticket.count(),
    prisma.ticket.count({ where: { status: 'OPEN' } }),
    prisma.ticket.count({ where: { status: 'IN_PROGRESS' } }),
    prisma.ticket.count({ where: { status: 'COMPLETED' } }),
    prisma.ticket.count({ where: { status: 'CLOSED' } }),
    prisma.ticket.count({ where: { priority: 'CRITICAL' } }),
    prisma.ticket.count({ where: { priority: 'HIGH' } }),
  ]);

  const byDept = await prisma.ticket.groupBy({
    by: ['assignedDeptId'],
    _count: true,
  });

  const depts = await prisma.department.findMany();
  const byDeptNamed = byDept.map(d => ({
    dept: depts.find(dep => dep.id === d.assignedDeptId)?.name || 'Unassigned',
    count: d._count,
  }));

  const recentTickets = await prisma.ticket.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
    include: { assignedDept: true, createdBy: { select: { email: true, fullName: true } } },
  });

  res.json({ total, open, inProgress, completed, closed, critical, high, byDept: byDeptNamed, recentTickets });
});

router.get('/users', adminOnly, async (req, res) => {
  const users = await prisma.user.findMany({ include: { defaultDept: true } });
  res.json(users);
});

router.post('/users', adminOnly, async (req, res) => {
  const { email, password, role, defaultDeptId, fullName, isBlocked } = req.body;
  const hashed = await bcrypt.hash(password, 10);
  const user = await (prisma.user as any).create({
    data: { 
      email, 
      passwordHash: hashed, 
      role, 
      defaultDeptId: defaultDeptId || null, 
      fullName: fullName || null,
      isBlocked: isBlocked !== undefined ? Boolean(isBlocked) : false
    }
  });
  res.json(user);
});

router.put('/users/:id', adminOnly, async (req, res) => {
  const { id } = req.params;
  const { email, password, role, defaultDeptId, fullName, isBlocked } = req.body;
  
  let data: any = {
    email,
    role: (req as any).user?.id === id ? 'ADMIN' : role,
    defaultDeptId: defaultDeptId || null,
    fullName: fullName || null
  };

  if (isBlocked !== undefined) {
    data.isBlocked = Boolean(isBlocked);
  }

  if (password) {
    data.passwordHash = await bcrypt.hash(password, 10);
  }

  try {
    const user = await (prisma.user as any).update({
      where: { id },
      data
    });
    res.json(user);
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to update user. Email might be in use.' });
  }
});

router.delete('/users/:id', adminOnly, async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.auditLog.deleteMany({ where: { performedBy: id } });
    await prisma.ticketMessage.deleteMany({ where: { senderId: id } });
    await prisma.ticket.updateMany({
      where: { assignedToUserId: id },
      data: { assignedToUserId: null }
    });
    await prisma.ticket.deleteMany({
      where: { createdById: id }
    });
    await prisma.user.delete({
      where: { id }
    });
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to delete user: ' + error.message });
  }
});

router.put('/departments/:id', adminOnly, async (req, res) => {
  const { id } = req.params;
  const { name, type, slaHours, isActive } = req.body;
  try {
    const dept = await prisma.department.update({
      where: { id },
      data: {
        name,
        type: type || 'IT',
        slaHours: parseInt(slaHours) || 24,
        isActive: isActive !== undefined ? isActive : true
      }
    });
    res.json(dept);
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to update department. Name might be in use.' });
  }
});

router.delete('/departments/:id', adminOnly, async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.ticket.updateMany({
      where: { assignedDeptId: id },
      data: { assignedDeptId: null }
    });
    await prisma.user.updateMany({
      where: { defaultDeptId: id },
      data: { defaultDeptId: null }
    });
    await prisma.department.delete({
      where: { id }
    });
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to delete department: ' + error.message });
  }
});

export default router;
