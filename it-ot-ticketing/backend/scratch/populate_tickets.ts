import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.user.findFirst({ where: { email: 'admin@example.com' } });
  const depts = await prisma.department.findMany();

  if (!admin || depts.length === 0) return;

  await prisma.ticket.create({
    data: {
      title: 'Server down in OT area',
      description: '<p>The main SCADA server is unreachable.</p>',
      status: 'OPEN',
      priority: 'CRITICAL',
      createdById: admin.id,
      assignedDeptId: depts.find(d => d.name === 'OT Security')?.id,
    }
  });

  await prisma.ticket.create({
    data: {
      title: 'Need new laptop',
      description: '<p>My old laptop is broken.</p>',
      status: 'IN_PROGRESS',
      priority: 'MEDIUM',
      createdById: admin.id,
      assignedDeptId: depts.find(d => d.name === 'Hardware')?.id,
    }
  });

  await prisma.ticket.create({
    data: {
      title: 'Network latency issues',
      description: '<p>Experiencing high ping in building A.</p>',
      status: 'COMPLETED',
      priority: 'HIGH',
      createdById: admin.id,
      assignedDeptId: depts.find(d => d.name === 'Network')?.id,
    }
  });

  console.log('Tickets created successfully');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
