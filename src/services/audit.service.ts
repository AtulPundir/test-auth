import { prisma } from '../config/prisma';
import { AuditAction } from '@prisma/client';
import logger from '../utils/logger';

export interface AuditLogData {
  userId?: string;
  action: AuditAction;
  phone?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, any>;
  success?: boolean;
}

export class AuditService {
  /**
   * Create an audit log entry
   */
  async log(data: AuditLogData): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          userId: data.userId,
          action: data.action,
          phone: data.phone,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          metadata: data.metadata as any,
          success: data.success ?? true,
        },
      });

      // Also log to Winston for immediate visibility
      logger.info('Audit log created', {
        action: data.action,
        userId: data.userId,
        phone: data.phone ? maskPhone(data.phone) : undefined,
        success: data.success,
      });
    } catch (error) {
      // Audit logging should never break the main flow
      logger.error('Failed to create audit log', {
        error: error instanceof Error ? error.message : 'Unknown error',
        data,
      });
    }
  }

  /**
   * Log user signup
   */
  async logSignup(phone: string, userId: string, ipAddress?: string, userAgent?: string): Promise<void> {
    await this.log({
      userId,
      action: AuditAction.USER_SIGNUP,
      phone,
      ipAddress,
      userAgent,
      success: true,
    });
  }

  /**
   * Log user login (OTP)
   */
  async logLoginOtp(phone: string, userId: string, ipAddress?: string, userAgent?: string, success: boolean = true): Promise<void> {
    await this.log({
      userId,
      action: AuditAction.USER_LOGIN_OTP,
      phone,
      ipAddress,
      userAgent,
      success,
    });
  }

  /**
   * Log user login (Passkey)
   */
  async logLoginPasskey(phone: string, userId?: string, ipAddress?: string, userAgent?: string, success: boolean = true): Promise<void> {
    await this.log({
      userId,
      action: success ? AuditAction.USER_LOGIN_PASSKEY : AuditAction.PASSKEY_LOGIN_FAILED,
      phone,
      ipAddress,
      userAgent,
      success,
      metadata: success ? undefined : { reason: 'Invalid credentials' },
    });
  }

  /**
   * Log OTP sent
   */
  async logOtpSent(phone: string, ipAddress?: string): Promise<void> {
    await this.log({
      action: AuditAction.OTP_SENT,
      phone,
      ipAddress,
      success: true,
    });
  }

  /**
   * Log OTP verification
   */
  async logOtpVerified(phone: string, userId?: string, success: boolean = true, reason?: string): Promise<void> {
    await this.log({
      userId,
      action: success ? AuditAction.OTP_VERIFIED : AuditAction.OTP_FAILED,
      phone,
      success,
      metadata: reason ? { reason } : undefined,
    });
  }

  /**
   * Log passkey set
   */
  async logPasskeySet(userId: string, ipAddress?: string, userAgent?: string): Promise<void> {
    await this.log({
      userId,
      action: AuditAction.PASSKEY_SET,
      ipAddress,
      userAgent,
      success: true,
    });
  }

  /**
   * Log token refresh
   */
  async logTokenRefresh(userId: string, ipAddress?: string): Promise<void> {
    await this.log({
      userId,
      action: AuditAction.TOKEN_REFRESHED,
      ipAddress,
      success: true,
    });
  }

  /**
   * Log user logout
   */
  async logLogout(userId: string, ipAddress?: string): Promise<void> {
    await this.log({
      userId,
      action: AuditAction.USER_LOGOUT,
      ipAddress,
      success: true,
    });
  }

  /**
   * Get audit logs for a user
   */
  async getUserAuditLogs(userId: string, limit: number = 50) {
    return prisma.auditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        action: true,
        phone: true,
        ipAddress: true,
        userAgent: true,
        success: true,
        createdAt: true,
        metadata: true,
      },
    });
  }

  /**
   * Get audit logs by phone number
   */
  async getPhoneAuditLogs(phone: string, limit: number = 50) {
    return prisma.auditLog.findMany({
      where: { phone },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        action: true,
        ipAddress: true,
        userAgent: true,
        success: true,
        createdAt: true,
        metadata: true,
      },
    });
  }

  /**
   * Get recent failed authentication attempts
   */
  async getFailedAttempts(phone?: string, userId?: string, hours: number = 24) {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    return prisma.auditLog.findMany({
      where: {
        success: false,
        createdAt: { gte: since },
        ...(phone && { phone }),
        ...(userId && { userId }),
        action: {
          in: [
            AuditAction.OTP_FAILED,
            AuditAction.PASSKEY_LOGIN_FAILED,
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Clean up old audit logs (run as cron job)
   */
  async cleanupOldLogs(daysToKeep: number = 90): Promise<{ deleted: number }> {
    const cutoffDate = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);

    const result = await prisma.auditLog.deleteMany({
      where: {
        createdAt: { lt: cutoffDate },
      },
    });

    logger.info('Cleaned up old audit logs', {
      deleted: result.count,
      cutoffDate: cutoffDate.toISOString(),
    });

    return { deleted: result.count };
  }
}

// Helper function to mask phone
function maskPhone(phone: string): string {
  if (phone.length <= 4) return phone;
  return phone.slice(0, -4).replace(/./g, '*') + phone.slice(-4);
}

export default new AuditService();
