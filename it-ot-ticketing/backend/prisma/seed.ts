import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // Create departments
  const depts = await Promise.all([
    prisma.department.upsert({ where: { name: 'Network' }, update: {}, create: { name: 'Network', type: 'it' } }),
    prisma.department.upsert({ where: { name: 'OT Security' }, update: {}, create: { name: 'OT Security', type: 'ot' } }),
    prisma.department.upsert({ where: { name: 'Hardware' }, update: {}, create: { name: 'Hardware', type: 'it' } }),
    prisma.department.upsert({ where: { name: 'General' }, update: {}, create: { name: 'General', type: 'general' } }),
  ]);

  // Create admin user
  const adminEmail = 'admin@example.com';
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: await bcrypt.hash('admin123', 10),
        role: 'ADMIN',
      },
    });
    console.log('Admin created: admin@example.com / admin123');
  }
}

main().catch(console.error);
