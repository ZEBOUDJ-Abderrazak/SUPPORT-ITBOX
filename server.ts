import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import http from 'http';
import path from 'path';
import multer from 'multer';
import { Server } from 'socket.io';

import authRoutes from './server/api/auth';
import ticketRoutes from './server/api/tickets';
import adminRoutes from './server/api/admin';
import messageRoutes from './server/api/messages';
import paymentRoutes from './server/api/payments';
import customerRoutes from './server/api/customers';
import assetRoutes from './server/api/assets';
import fieldServiceRoutes from './server/api/fieldService';
import callRoutes from './server/api/calls';
import contractRoutes from './server/api/contracts';
import automationRoutes from './server/api/automation';
import analyticsRoutes from './server/api/analytics';
import supportGroupRoutes from './server/api/supportGroups';
import categoryRoutes from './server/api/categories';
import infrastructureRoutes from './server/api/infrastructure';
import problemChangeRoutes from './server/api/problemChanges';
import userRoutes from './server/api/users';
import assignmentsRoutes from './server/api/assignments';
import csatRoutes from './server/api/csat';
import systemHealthRoutes from './server/api/systemHealth';
import { authMiddleware } from './server/middleware/auth';
import { attachSocket } from './server/socket/rooms';
import {
  saveLocalFile,
  getLocalFileUrl,
  validateUploadFile,
  resolveSafeUploadPath,
  registerUploadMetadata,
  getUploadMetadata,
} from './server/utils/localStorage';
import { getJwtSecret } from './server/utils/jwt';
import { prisma } from './server/utils/prisma';
import { guardTicketAccess, Role } from './server/middleware/rbac';
import { Action, Resource } from './shared/rbac';
import { auditDenial } from './server/utils/accessLog';
import { requestTelemetryMiddleware } from './server/services/telemetryCollector';
import { startSystemMonitor } from './server/services/systemHealthService';
import fs from 'fs';

dotenv.config();
getJwtSecret();

function isAllowedOrigin(origin?: string): boolean {
  if (!origin) return true; // same-origin, curl, or test harness
  if (origin === 'http://localhost:3000' || origin === 'http://127.0.0.1:3000') return true;
  if (process.env.APP_URL && origin === process.env.APP_URL) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.run.app')) return true;
    if ((parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') && parsed.port === '3000') return true;
  } catch {
    return false;
  }
  return false;
}

const corsOriginHandler = (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
  if (isAllowedOrigin(origin)) {
    return callback(null, true);
  }
  return callback(new Error('Not allowed by CORS policy'));
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: corsOriginHandler, credentials: true } });

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: false,
  crossOriginOpenerPolicy: false,
  frameguard: false,
}));
app.use((req, res, next) => {
  res.removeHeader('X-Frame-Options');
  next();
});
app.use(cors({ origin: corsOriginHandler, credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(morgan('dev'));
app.use(requestTelemetryMiddleware());

// Attach correlation ID to every request
app.use((req: any, res, next) => {
  const cid = (req.headers['x-correlation-id'] as string) || `cor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  req.correlationId = cid;
  res.setHeader('X-Correlation-Id', cid);
  next();
});

// Lightweight sliding-window rate limiter (active outside test suite)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (process.env.NODE_ENV === 'test') return next();
    const key = `${req.ip || 'local'}:${req.baseUrl}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'TOO_MANY_REQUESTS: Rate limit exceeded. Please retry shortly.' });
    }
    return next();
  };
}

const prismaClient = prisma as any;

async function handleAuthenticatedUpload(req: any, res: express.Response) {
  try {
    const rawName = String(req.params.filename || '');
    const safeBase = path.basename(rawName);
    if (!safeBase || safeBase !== rawName || rawName.includes('..')) {
      return res.status(400).json({ error: 'INVALID_FILENAME' });
    }
    const filePath = resolveSafeUploadPath(safeBase);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    const user = req.user;
    const role = user?.role as string;
    const isGlobal = [Role.SUPER_ADMIN, Role.ADMIN, Role.AUDITOR, Role.FINANCE].includes(role as Role);
    let permitted = isGlobal;

    if (!permitted) {
      // 1. Check ticket attachment ownership/scope
      const attachments = await prismaClient.attachment.findMany();
      const matchingAttachment = attachments.find((a: any) => path.basename(a.storagePath || a.s3Path || '') === safeBase);
      if (matchingAttachment?.ticketId) {
        const ticket = await prismaClient.ticket.findUnique({ where: { id: Number(matchingAttachment.ticketId) } });
        if (ticket) {
          const guard = guardTicketAccess(user, ticket, Action.READ);
          if (guard.allowed) permitted = true;
        }
      }
    }

    if (!permitted) {
      // 2. Check invoice payment proof ownership/scope
      const invoices = await prismaClient.invoice.findMany({ include: { payments: true } });
      for (const inv of invoices) {
        const matchesInvoiceProof =
          (inv.paymentProof && path.basename(inv.paymentProof) === safeBase) ||
          (Array.isArray(inv.payments) && inv.payments.some((p: any) => p.proofImage && path.basename(p.proofImage) === safeBase));
        if (matchesInvoiceProof) {
          if (inv.clientId === user.id) {
            permitted = true;
            break;
          }
          if (role === Role.CLIENT_ADMIN && user.organizationId) {
            const invClient = await prismaClient.user.findUnique({ where: { id: inv.clientId } });
            if (invClient?.organizationId === user.organizationId) {
              permitted = true;
              break;
            }
          }
        }
      }
    }

    if (!permitted) {
      // 3. Check upload metadata (author, org admin, or same-dept staff)
      const meta = getUploadMetadata(safeBase);
      if (meta) {
        if (meta.uploadedBy === user.id) {
          permitted = true;
        } else if (role === Role.CLIENT_ADMIN && user.organizationId && meta.organizationId === user.organizationId) {
          permitted = true;
        } else if (
          [Role.DEPT_MANAGER, Role.AGENT_L3, Role.AGENT_L2].includes(role as Role) &&
          meta.departmentId &&
          (user.departmentId || user.defaultDeptId) === meta.departmentId
        ) {
          permitted = true;
        }
      }
    }

    if (!permitted) {
      auditDenial(user, Resource.ATTACHMENT, Action.READ, req, safeBase, 'Unauthorized upload file access');
      return res.status(403).json({ error: 'FORBIDDEN: You are not authorized to access this file' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.sendFile(filePath);
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Unable to serve uploaded file' });
  }
}

app.get('/uploads/:filename', authMiddleware, handleAuthenticatedUpload);
app.get('/api/uploads/:filename', authMiddleware, handleAuthenticatedUpload);

// Make io accessible in routes
app.set('io', io);
attachSocket(io);

// Health Check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'ITBOX Support Pro API',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', createRateLimiter(120, 60_000), authRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/tickets', messageRoutes);
app.use('/api/admin', authMiddleware, adminRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/field-service', fieldServiceRoutes);
app.use('/api/calls', callRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/automation', automationRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/support-groups', supportGroupRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/infrastructure', infrastructureRoutes);
app.use('/api/problems-changes', problemChangeRoutes);
app.use('/api/users', userRoutes);
app.use('/api/csat', csatRoutes);
app.use('/api/system-health', createRateLimiter(120, 60_000), systemHealthRoutes);
app.use('/api', assignmentsRoutes);

// Image upload route for rich text editor
const upload = multer({ storage: multer.memoryStorage() });
app.post('/api/upload-image', authMiddleware, upload.single('image'), async (req: any, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image provided' });
    }
    const validation = validateUploadFile(req.file);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.reason || 'Invalid file upload' });
    }
    const storagePath = await saveLocalFile(req.file, 0);
    registerUploadMetadata(storagePath, {
      uploadedBy: req.user?.id || 'unknown',
      organizationId: req.user?.organizationId || null,
      departmentId: req.user?.departmentId || req.user?.defaultDeptId || null,
    });
    const url = await getLocalFileUrl(storagePath);
    res.json({ url });
  } catch (err: any) {
    console.error('Image upload error:', err);
    res.status(400).json({ error: err?.message || 'Image upload failed' });
  }
});

const isProduction = process.env.NODE_ENV === 'production';
const PORT = 3000;
const HOST = '0.0.0.0';

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: HOST,
        port: PORT,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(`ITBOX Support Pro server running on http://${HOST}:${PORT}`);
    startSystemMonitor(io);
  });
}

if (process.env.NODE_ENV !== 'test') {
  startServer();
}

export { app, server };
