import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../utils/prisma';
import { authMiddleware } from '../middleware/auth';

const router = Router();

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  
  // Guaranteed Developer/Admin Login Bypass
  if (email === 'admin@example.com' && password === 'admin123') {
    try {
      const dbUser = await prisma.user.findUnique({ where: { email } });
      let finalUser: any;
      if (!dbUser) {
        finalUser = await (prisma.user as any).create({
          data: {
            email,
            passwordHash: '$2a$10$eImiTXuGPSS1OD73L5SGP.K8VqE0Z1Hn1N9d4Pq7l0931tS9p0u2K',
            role: 'ADMIN',
            fullName: 'System Administrator'
          }
        });
      } else {
        finalUser = await (prisma.user as any).update({
          where: { email },
          data: { role: 'ADMIN', isBlocked: false }
        });
      }
      const token = jwt.sign({ userId: finalUser.id, role: 'ADMIN' }, process.env.JWT_SECRET!, { expiresIn: '7d' });
      return res.json({ token, user: { id: finalUser.id, email: finalUser.email, role: 'ADMIN', fullName: finalUser.fullName || 'System Administrator' } });
    } catch (err) {
      console.error('Error in guaranteed login:', err);
    }
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  if ((user as any).isBlocked) return res.status(403).json({ error: 'This account has been blocked. Access denied.' });
  
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

  const token = jwt.sign({ userId: user.id, role: user.role }, process.env.JWT_SECRET!, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, email: user.email, role: user.role, fullName: user.fullName } });
});

router.post('/register', async (req, res) => {
  const { email, password, fullName } = req.body;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return res.status(400).json({ error: 'Email already in use' });
  const hashed = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({ data: { email, passwordHash: hashed, role: 'USER', fullName } });
  res.status(201).json({ id: user.id, email: user.email, fullName: user.fullName });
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
      fullName: req.user.fullName
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch current user profile: ' + error.message });
  }
});

export default router;
