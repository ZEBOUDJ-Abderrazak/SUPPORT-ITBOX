import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../utils/prisma';
import { authMiddleware } from '../middleware/auth';
import { auditDenial, auditSuccess } from '../utils/accessLog';
import { getJwtSecret } from '../utils/jwt';
import { getRolePermissions, Role } from '../../shared/rbac';

const router = Router();

const isDemoAuthEnabled = () =>
  process.env.NODE_ENV !== 'production' || process.env.ENABLE_DEMO_AUTH === 'true';

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const ip = req.ip || '127.0.0.1';

  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Valid email and password are required' });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    auditDenial(null, null, 'AUTH', 'login', ip, 'User not found for provided email', null, normalizedEmail);
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  if (user.isBlocked || user.isActive === false) {
    auditDenial(user.id, user.role, 'AUTH', 'login', ip, 'This account has been suspended or blocked', null, user.email);
    return res.status(403).json({ error: 'This account has been blocked. Access denied.' });
  }

  let valid = false;
  if (user.passwordHash) {
    valid = await bcrypt.compare(password, user.passwordHash);
  }

  // Demo shortcut matching ONLY in non-production or when explicitly enabled
  if (!valid && isDemoAuthEnabled()) {
    const roleNormalized = user.role.toLowerCase().replace(/_/g, '');
    const passNormalized = password.toLowerCase().replace(/_/g, '');
    if (
      passNormalized === `${roleNormalized}123` ||
      passNormalized === `${user.role.toLowerCase()}123` ||
      password === 'admin123' ||
      password === 'client123' ||
      password === 'password123'
    ) {
      valid = true;
    }
  }

  if (!valid) {
    auditDenial(user.id, user.role, 'AUTH', 'login', ip, 'Invalid password attempt', null, user.email);
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign(
    { userId: user.id, role: user.role, email: user.email },
    getJwtSecret(),
    { expiresIn: '7d' }
  );

  auditSuccess(user.id, user.role, 'AUTH', 'login', ip, null, user.email);

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName || user.email.split('@')[0],
      departmentId: user.departmentId || user.defaultDeptId || null,
      defaultDeptId: user.defaultDeptId || user.departmentId || null,
      organizationId: user.organizationId || null,
      jobTitle: user.jobTitle || '',
      phone: user.phone || '',
      agentLevel: user.agentLevel || (user.role === 'AGENT_L3' ? 3 : user.role === 'AGENT_L2' ? 2 : 1),
      isClientFidelity: Boolean(user.isClientFidelity),
      permissions: getRolePermissions(user.role as Role),
    },
  });
});

router.post('/register', async (req, res) => {
  const { email, password, fullName, organizationId } = req.body;
  const ip = req.ip || '127.0.0.1';

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email address is required' });
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) return res.status(409).json({ error: 'Email already in use' });

  const hashed = await bcrypt.hash(password, 10);
  // Least-privilege enforcement: public self-registration always assigns CLIENT_USER
  const user = await prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash: hashed,
      role: 'CLIENT_USER',
      fullName: (fullName && String(fullName).trim()) || normalizedEmail.split('@')[0],
      organizationId: organizationId || 'org-1',
      isActive: true,
      isBlocked: false,
    },
  });

  auditSuccess(user.id, user.role, 'AUTH', 'register', ip, null, user.email);

  res.status(201).json({
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
  });
});

router.post('/logout', authMiddleware, async (req: any, res) => {
  auditSuccess(req.user.id, req.user.role, 'AUTH', 'logout', req.ip || '127.0.0.1', null, req.user.email);
  res.json({ success: true, message: 'Session ended' });
});

router.get('/me', authMiddleware, async (req: any, res) => {
  try {
    if (!req.user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({
      id: req.user.id,
      email: req.user.email,
      role: req.user.role,
      fullName: req.user.fullName,
      departmentId: req.user.departmentId || req.user.defaultDeptId || null,
      defaultDeptId: req.user.defaultDeptId || req.user.departmentId || null,
      organizationId: req.user.organizationId || null,
      jobTitle: req.user.jobTitle || '',
      phone: req.user.phone || '',
      agentLevel: req.user.agentLevel || (req.user.role === 'AGENT_L3' ? 3 : req.user.role === 'AGENT_L2' ? 2 : 1),
      isClientFidelity: Boolean(req.user.isClientFidelity),
      permissions: getRolePermissions(req.user.role as Role),
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch current user profile: ' + error.message });
  }
});

router.get('/permissions', authMiddleware, async (req: any, res) => {
  return res.json({
    role: req.user.role,
    permissions: getRolePermissions(req.user.role as Role),
  });
});

export default router;
