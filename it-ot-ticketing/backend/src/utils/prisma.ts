import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

// Automatically generate prisma client and sync schema on load exactly once
try {
  const guardPath = path.join(__dirname, '../../.db_reset_done');
  if (!fs.existsSync(guardPath)) {
    console.log('⏳ Synchronizing Prisma database client & schema...');
    // Run prisma generate first
    execSync('npx prisma generate', { cwd: path.join(__dirname, '../..'), stdio: 'inherit' });
    // Run prisma db push
    execSync('npx prisma db push --accept-data-loss', { cwd: path.join(__dirname, '../..'), stdio: 'inherit' });
    fs.writeFileSync(guardPath, 'done');
    console.log('✅ Prisma client generation and schema sync complete.');
  }
} catch (err: any) {
  console.error('⚠️ Prisma auto-sync error:', err.message || err);
}

export const prisma = new PrismaClient();
