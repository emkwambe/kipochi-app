// src/services/auditService.ts
'use server';

import prisma from '@/lib/prisma';
import type { AuditTrail, Prisma } from '@prisma/client';

interface AuditLogData {
  userId?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  changes?: Record<string, any> | Prisma.JsonValue;
  ipAddress?: string;
  userAgent?: string;
  status?: string;
  details?: Record<string, any> | Prisma.JsonValue;
}

class AuditService {
  async log(data: AuditLogData): Promise<AuditTrail | undefined> {
    console.info(`[AUDIT_LOG_INTERNAL]: User: ${data.userId || 'SYSTEM'}, Action: ${data.action}, Entity: ${data.entity || 'N/A'}-${data.entityId || 'N/A'}, Status: ${data.status || 'INFO'}`);
    
    try {
      const auditEntry = await prisma.auditTrail.create({
        data: {
          userId: data.userId === null ? undefined : data.userId,
          action: data.action,
          entity: data.entity,
          entityId: data.entityId,
          changes: data.changes === undefined ? Prisma.JsonNull : data.changes,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          status: data.status || 'INFO',
          details: data.details === undefined ? Prisma.JsonNull : data.details,
        },
      });
      return auditEntry;
    } catch (error) {
      console.error('[AUDIT_SERVICE_ERROR] Failed to write audit log to database:', error);
      const fallbackLog = {
        ...data,
        timestamp: new Date().toISOString(),
        dbError: (error as Error).message,
      };
      console.error(`[AUDIT_SERVICE_DB_FAILURE_FALLBACK_LOG]: ${JSON.stringify(fallbackLog)}`);
      // In a real app, might queue this or throw if critical
      return undefined;
    }
  }
}

export const auditService = new AuditService();
