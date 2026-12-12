import { mockPrisma } from './mockDb';

let prisma: any = mockPrisma;

try {
  // If PrismaClient is available and configured, attempt to instantiate
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PrismaClient } = require('@prisma/client');
  if (process.env.DATABASE_URL && PrismaClient) {
    const realPrisma = new PrismaClient();
    prisma = realPrisma;
    console.log('[AI Studio] Connected to database via PrismaClient');
  } else {
    console.log('[AI Studio] Using in-memory mock database store with seeded admin & departments');
  }
} catch {
  console.log('[AI Studio] Using in-memory mock database store with seeded admin & departments');
  prisma = mockPrisma;
}

export { prisma };
