// src/lib/prisma.ts
import { PrismaClient } from '@prisma/client';

// PrismaClient is attached to the `global` object in development to prevent
// exhausting your database connection limit.
//
// Learn more:
// https://pris.ly/d/help/next-js-best-practices

const globalForPrisma = global as unknown as {
  prisma: PrismaClient | undefined;
};

// When using the Data Proxy, the Prisma Client is instantiated without any arguments.
// It automatically knows to use the Data Proxy connection string from the `DATABASE_URL` environment variable.
// The `log` configuration can be added here if needed, but the basic instantiation is parameter-less.
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export default prisma;
