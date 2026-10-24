import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import http from 'http';
import path from 'path';
import { Server } from 'socket.io';
import bcrypt from 'bcryptjs';
import { prisma } from './utils/prisma';
import authRoutes from './api/auth';
import ticketRoutes from './api/tickets';
import adminRoutes from './api/admin';
import messageRoutes from './api/messages';
import paymentRoutes from './api/payments';
import { authMiddleware } from './middleware/auth';
import multer from 'multer';
import { uploadToS3, getDownloadUrl } from './utils/s3';
import * as fs from 'fs';
import { execSync } from 'child_process';

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Make io accessible in routes
app.set('io', io);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/tickets', authMiddleware, ticketRoutes);
app.use('/api/tickets', authMiddleware, messageRoutes);
app.use('/api/admin', authMiddleware, adminRoutes);
app.use('/api/payments', paymentRoutes);

// Image upload route
const upload = multer({ storage: multer.memoryStorage() });
app.post('/api/upload-image', authMiddleware, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image provided' });
    }
    // For rich text editor, we use ticketId = 0 as temporary
    const s3Path = await uploadToS3(req.file, 0); 
    const url = await getDownloadUrl(s3Path);
    res.json({ url });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Image upload failed' });
  }
});

io.on('connection', (socket) => {
  socket.on('joinDepartment', (deptId) => {
    socket.join(`dept:${deptId}`);
  });
  socket.on('joinTicket', (ticketId) => {
    socket.join(`ticket:${ticketId}`);
  });
});

const PORT = process.env.PORT || 5000;

async function seedAdmin() {
  try {
    // Check if the Invoice table exists in SQLite database to avoid nodemon restart loops
    try {
      const tableCheck = await prisma.$queryRawUnsafe<any[]>(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='Invoice';`
      );
      if (tableCheck.length === 0) {
        console.log('🔄 Invoice table not found. Executing Prisma DB Push programmatically...');
        execSync('npx prisma db push --accept-data-loss', { stdio: 'inherit' });
        console.log('✅ Programmatic Prisma DB Push completed successfully.');
        // Generate Prisma client for updated schema
        console.log('🔄 Generating Prisma client...');
        execSync('npx prisma generate', { stdio: 'inherit' });
        console.log('✅ Prisma client generated.');
      } else {
        console.log('ℹ️ Invoice table exists. Skipping DB Push.');
      }
    } catch (err) {
      console.log('🔄 Executing fallback Prisma DB Push...');
      try {
        execSync('npx prisma db push --accept-data-loss', { stdio: 'inherit' });
      } catch (innerErr) {
        console.error('❌ Programmatic Prisma DB Push failed:', innerErr);
      }
    }

    // Dynamic Schema Guard: ensure the is_blocked column exists in SQLite User table
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN "is_blocked" BOOLEAN NOT NULL DEFAULT 0;`);
      console.log('✅ Dynamically added is_blocked column to User table successfully.');
    } catch (err: any) {
      const msg = String(err.message || err);
      if (msg.includes('duplicate column name') || msg.includes('already exists')) {
        console.log('ℹ️ is_blocked column is verified.');
      } else {
        console.log('ℹ️ is_blocked column status:', msg);
      }
    }

    const defaultDepts = ['Network', 'OT Security', 'Hardware', 'General'];
    for (const name of defaultDepts) {
      await prisma.department.upsert({
        where: { name },
        update: {},
        create: { name, type: name === 'OT Security' ? 'OT' : 'IT' }
      });
    }

    const adminEmail = 'admin@example.com';
    const hashedPassword = await bcrypt.hash('admin123', 10);
    await (prisma.user as any).upsert({
      where: { email: adminEmail },
      update: {
        passwordHash: hashedPassword,
        role: 'ADMIN',
        fullName: 'System Administrator',
        isBlocked: false
      },
      create: {
        email: adminEmail,
        passwordHash: hashedPassword,
        role: 'ADMIN',
        fullName: 'System Administrator',
        isBlocked: false
      }
    });
    console.log('✅ Admin user ensured/reset successfully: admin@example.com / admin123');

    // Reset all other users in the system to USER role to restore clean client access
    const resetResult = await (prisma.user as any).updateMany({
      where: {
        NOT: {
          email: 'admin@example.com'
        }
      },
      data: {
        role: 'USER'
      }
    });
    console.log(`✅ Reset all other users (${resetResult.count}) to USER role to restore clean client access.`);

  } catch (err) {
    console.error('❌ Error during auto-seeding:', err);
  }
}

server.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);
  await seedAdmin();
});
// Trigger restart
