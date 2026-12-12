import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../utils/prisma';
import { getJwtSecret } from '../utils/jwt';
import { auditDenial } from '../utils/accessLog';

export interface AuthRequest extends Request {
  user?: any;
  contextDeptId?: string;
}

export const authMiddleware = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : undefined;
  if (!token) return res.status(401).json({ error: 'Unauthorized: No token provided' });

  try {
    const decoded: any = jwt.verify(token, getJwtSecret());
    const user = await prisma.user.findUnique({ where: { id: decoded.userId || decoded.id } });
    if (!user) return res.status(401).json({ error: 'Unauthorized: User not found' });
    if ((user as any).isBlocked || (user as any).isActive === false) {
      auditDenial(user, 'AUTH', 'session', req, null, 'This account has been blocked or deactivated');
      return res.status(403).json({ error: 'This account has been blocked. Access denied.' });
    }
    req.user = {
      ...user,
      apiScopes: decoded.apiScopes || (user as any).apiScopes || [],
    };
    next();
  } catch (err: any) {
    if (err?.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Unauthorized: Token expired', code: 'TOKEN_EXPIRED' });
    }
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const adminOnly = (req: AuthRequest, res: Response, next: NextFunction) => {
  const role = req.user?.role;
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
    auditDenial(req.user, 'ADMIN', 'access', req, null, 'Administrator privilege required');
    return res.status(403).json({ error: 'Forbidden: Administrator access required' });
  }
  next();
};
