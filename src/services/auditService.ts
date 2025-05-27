// src/services/auditService.ts
'use server';

import prisma from '@/lib/prisma';
import type { AuditTrail, Prisma } from '@prisma/client';

interface AuditLogData {
  userId?: string | null; // Changed to nullable as per schema for system actions
  action: string;
  entity?: string;
  entityId?: string;
  changes?: Record<string, any> | Prisma.JsonValue;
  ipAddress?: string;
  userAgent?: string;
  status?: string; // 'SUCCESS', 'FAILURE', 'INITIATED'
  details?: Record<string, any> | Prisma.JsonValue;
}

class AuditService {
  async log(data: AuditLogData): Promise<AuditTrail> {
    console.info(`[AUDIT_LOG_INTERNAL]: User: ${data.userId || 'SYSTEM'}, Action: ${data.action}, Entity: ${data.entity || 'N/A'}-${data.entityId || 'N/A'}, Status: ${data.status || 'INFO'}`);
    
    // In a real application, you'd have more robust error handling here
    // For now, we'll just log and proceed.
    try {
      const auditEntry = await prisma.auditTrail.create({
        data: {
          userId: data.userId === null ? undefined : data.userId, // Handle null for prisma
          action: data.action,
          entity: data.entity,
          entityId: data.entityId,
          changes: data.changes === undefined ? Prisma.JsonNull : data.changes,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          status: data.status || 'INFO', // Default status if not provided
          details: data.details === undefined ? Prisma.JsonNull : data.details,
        },
      });
      return auditEntry;
    } catch (error) {
      console.error('[AUDIT_SERVICE_ERROR] Failed to write audit log to database:', error);
      // Fallback: Log to console if DB write fails, but don't break the calling operation
      // A more robust system might queue failed audit logs for retry
      const fallbackLog = {
        ...data,
        timestamp: new Date().toISOString(),
        dbError: (error as Error).message,
      };
      console.error(`[AUDIT_SERVICE_DB_FAILURE_FALLBACK_LOG]: ${JSON.stringify(fallbackLog)}`);
      // Return a mock AuditTrail object or rethrow if audit logging is absolutely critical
      // For this prototype, we'll just log and not break the caller.
      // This means if the DB is down, audit logs might be lost.
      throw new Error(`Failed to log audit trail: ${(error as Error).message}`);
    }
  }
}

export const auditService = new AuditService();
