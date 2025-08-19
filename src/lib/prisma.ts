// src/lib/prisma.ts
import { PrismaClient } from '@prisma/client';

let prisma: PrismaClient;

// The 'process.env.NODE_ENV' check ensures that in development,
// where file changes can cause the server to restart, we don't end up
// with multiple instances of PrismaClient, which can exhaust database connections.
// The 'if (prisma)' condition within the data proxy block specifically handles
// cases for serverless environments where initialization might differ.
if (process.env.NODE_ENV === 'production') {
  prisma = new PrismaClient();
} else {
  // Use a global object to store the PrismaClient instance in development
  // to avoid creating new connections on every hot-reload.
  const globalForPrisma = global as unknown as { prisma: PrismaClient };
  if (!globalForPrisma.prisma) {
    // When using the Data Proxy, you instantiate PrismaClient with no options.
    // The connection string from the `proxy` field in schema.prisma is used automatically.
    globalForPrisma.prisma = new PrismaClient({
       log: ['query', 'info', 'warn', 'error'],
    });
  }
  prisma = globalForPrisma.prisma;
}

export default prisma;
