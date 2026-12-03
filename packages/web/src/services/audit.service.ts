import { AuditLogEntry } from './audit.types';
import { prisma } from '@/services/prisma.service';

export class AuditService {
  async logEvent(eventType: string, userId: string, assessmentId: string, details: Record<string, any>) {
    try {
      const logEntry: AuditLogEntry = {
        eventType,
        userId,
        assessmentId,
        details,
        timestamp: new Date().toISOString(),
        ipAddress: this.getClientIP(),
        userAgent: this.getUserAgent(),
        action: details.action || 'unknown',
        metadata: {
          ...details,
          step: details.step || 'unknown',
        },
      };
      
      await prisma.auditLog.create({ data: logEntry });
      return logEntry;
    } catch (error) {
      console.error('Audit log failed:', error);
      // Fallback to console logging in case of failure
      console.log('Audit log failed, falling back to console:', {
        eventType,
        userId,
        assessmentId,
        details,
        error: error.message,
      });
      return { success: false, error: error.message };
    }
  }

  private getClientIP(): string {
    // In production, this would get the actual client IP from headers
    // For now, return a placeholder
    return '127.0.0.1';
  }

  private getUserAgent(): string {
    // In production, this would get the actual user agent
    // For now, return a placeholder
    return 'FAIR-Risk-Platform/1.0';
  }

  async getAuditLogs(assessmentId: string): Promise<AuditLogEntry[]> {
    try {
      return await prisma.auditLog.findMany({
        where: { assessmentId },
        orderBy: { timestamp: 'desc' },
      });
    } catch (error) {
      console.error('Failed to get audit logs:', error);
      return [];
    }
  }

  async getUserAuditLogs(userId: string): Promise<AuditLogEntry[]> {
    try {
      return await prisma.auditLog.findMany({
        where: { userId },
        orderBy: { timestamp: 'desc' },
      });
    } catch (error) {
      console.error('Failed to get user audit logs:', error);
      return [];
    }
  }
}

// ============================================================================
// Audit Types
// ============================================================================

export interface AuditLogEntry {
  id: string;
  eventType: string;
  userId: string;
  assessmentId: string;
  details: Record<string, any>;
  timestamp: string;
  ipAddress: string;
  userAgent: string;
  action: string;
  metadata: Record<string, any>;
}