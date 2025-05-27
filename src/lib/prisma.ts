// src/lib/prisma.ts
import { PrismaClient } from '@prisma/client';

let prisma: PrismaClient;

if (process.env.NODE_ENV === 'production') {
  prisma = new PrismaClient({
    log: ['error', 'warn'],
  });
} else {
  // Ensure the prisma instance is re-used during hot-reloading
  // Prevents too many connections during development.
  // Cast to any to satisfy TypeScript for globalThis.prisma
  if (!(globalThis as any).prisma) {
    (globalThis as any).prisma = new PrismaClient({
      log: ['query', 'info', 'warn', 'error'],
    });
  }
  prisma = (globalThis as any).prisma;
}

export default prisma;
