import bcrypt from 'bcrypt';
import { prisma } from '../config/prisma';
import { redis } from '../config/redis';
import { env } from '../config/env';
import { JwtUtils } from '../utils/jwt';
import { OtpUtils } from '../utils/otp';
import { logAuth } from '../utils/logger';
import auditService from './audit.service';
import {
  BadRequestError,
  UnauthorizedError,
  NotFoundError,
  ConflictError,
} from '../utils/errors';
import type {
  SendOtpInput,
  VerifyOtpInput,
  SignupInput,
  LoginPasskeyInput,
  SetPasskeyInput,
  AuthResponse,
  AuthTokens,
} from '../types';
import { Role, UserStatus } from '@prisma/client';

export class AuthService {
  private readonly SALT_ROUNDS = 12;

  /**
   * Send OTP to phone number
   */
  async sendOtp(input: SendOtpInput): Promise<{ message: string; expiresIn: number }> {
    const { phone } = input;
    const formattedPhone = OtpUtils.formatPhone(phone);

    // Generate OTP
    const otp = OtpUtils.generateOtp();
    const expiresAt = OtpUtils.getExpiryDate();

    // Store in Redis with TTL
    const redisKey = OtpUtils.getRedisKey(formattedPhone);
    const expirySeconds = env.otp.expiryMinutes * 60;
    await redis.setex(redisKey, expirySeconds, otp);

    // Also store in database as backup
    await prisma.otpCode.create({
      data: {
        phone: formattedPhone,
        code: otp,
        expiresAt,
        used: false,
      },
    });

    // Log OTP sent
    logAuth.otpSent(formattedPhone, expirySeconds);
    await auditService.logOtpSent(formattedPhone);

    // In production, send SMS via Twilio/SNS/etc
    if (env.server.nodeEnv === 'development') {
      console.log(`📱 OTP for ${formattedPhone}: ${otp}`);
    }

    return {
      message: 'OTP sent successfully',
      expiresIn: expirySeconds,
    };
  }

  /**
   * Verify OTP and create user if doesn't exist
   */
  async verifyOtp(input: VerifyOtpInput & { name?: string }): Promise<AuthResponse> {
    const { phone, otp, name } = input;
    const formattedPhone = OtpUtils.formatPhone(phone);

    // Try Redis first (faster)
    const redisKey = OtpUtils.getRedisKey(formattedPhone);
    const storedOtp = await redis.get(redisKey);

    if (!storedOtp) {
      // Fallback to database
      const dbOtp = await prisma.otpCode.findFirst({
        where: {
          phone: formattedPhone,
          code: otp,
          used: false,
          expiresAt: { gte: new Date() },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!dbOtp) {
        throw new UnauthorizedError('Invalid or expired OTP');
      }

      // Mark as used
      await prisma.otpCode.update({
        where: { id: dbOtp.id },
        data: { used: true },
      });
    } else {
      // Verify OTP from Redis
      if (storedOtp !== otp) {
        throw new UnauthorizedError('Invalid OTP');
      }

      // Delete OTP from Redis after successful verification
      await redis.del(redisKey);

      // Mark database OTPs as used
      await prisma.otpCode.updateMany({
        where: {
          phone: formattedPhone,
          used: false,
        },
        data: { used: true },
      });
    }

    // Log successful OTP verification
    logAuth.otpVerified(formattedPhone, true);

    // Find or create user
    let user = await prisma.user.findUnique({
      where: { phone: formattedPhone },
    });

    if (!user) {
      if (!name) {
        await auditService.logOtpVerified(formattedPhone, undefined, false, 'Name required for new user');
        throw new BadRequestError('Name is required for new users');
      }

      user = await prisma.user.create({
        data: {
          phone: formattedPhone,
          name,
          role: Role.USER,
          status: UserStatus.ACTIVE,
        },
      });

      // Log signup
      logAuth.signup(formattedPhone, true, user.id);
      await auditService.logSignup(formattedPhone, user.id);
    } else {
      // Log login for existing user
      logAuth.login(formattedPhone, 'otp', true, user.id);
      await auditService.logLoginOtp(formattedPhone, user.id, undefined, undefined, true);
    }

    // Check if user is active
    if (user.status !== UserStatus.ACTIVE) {
      logAuth.failed('login', 'Account not active', formattedPhone, user.id);
      throw new UnauthorizedError('Account is suspended or deleted');
    }

    // Log OTP verification success
    await auditService.logOtpVerified(formattedPhone, user.id, true);

    // Generate tokens
    const tokens = await this.generateTokens(user.id, formattedPhone, user.role);

    return {
      ...tokens,
      user: {
        id: user.id,
        phone: user.phone,
        name: user.name,
        role: user.role,
      },
    };
  }

  /**
   * Signup with phone and name (sends OTP)
   */
  async signup(input: SignupInput): Promise<{ message: string; expiresIn: number }> {
    const { phone } = input;
    const formattedPhone = OtpUtils.formatPhone(phone);

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { phone: formattedPhone },
    });

    if (existingUser) {
      throw new ConflictError('User with this phone number already exists');
    }

    // Send OTP
    return this.sendOtp({ phone: formattedPhone });
  }

  /**
   * Login with passkey
   */
  async loginWithPasskey(input: LoginPasskeyInput): Promise<AuthResponse> {
    const { phone, passkey } = input;
    const formattedPhone = OtpUtils.formatPhone(phone);

    const user = await prisma.user.findUnique({
      where: { phone: formattedPhone },
    });

    if (!user) {
      logAuth.failed('passkey-login', 'User not found', formattedPhone);
      await auditService.logLoginPasskey(formattedPhone, undefined, undefined, undefined, false);
      throw new UnauthorizedError('Invalid phone or passkey');
    }

    if (!user.passkeyHash) {
      logAuth.failed('passkey-login', 'Passkey not set', formattedPhone, user.id);
      throw new BadRequestError('Passkey not set. Please use OTP login or set a passkey first');
    }

    if (user.status !== UserStatus.ACTIVE) {
      logAuth.failed('passkey-login', 'Account not active', formattedPhone, user.id);
      throw new UnauthorizedError('Account is suspended or deleted');
    }

    // Verify passkey
    const isValid = await bcrypt.compare(passkey, user.passkeyHash);
    if (!isValid) {
      logAuth.failed('passkey-login', 'Invalid passkey', formattedPhone, user.id);
      await auditService.logLoginPasskey(formattedPhone, user.id, undefined, undefined, false);
      throw new UnauthorizedError('Invalid phone or passkey');
    }

    // Log successful passkey login
    logAuth.login(formattedPhone, 'passkey', true, user.id);
    await auditService.logLoginPasskey(formattedPhone, user.id, undefined, undefined, true);

    // Generate tokens
    const tokens = await this.generateTokens(user.id, user.phone, user.role);

    return {
      ...tokens,
      user: {
        id: user.id,
        phone: user.phone,
        name: user.name,
        role: user.role,
      },
    };
  }

  /**
   * Set or update passkey for user
   */
  async setPasskey(userId: string, input: SetPasskeyInput): Promise<{ message: string }> {
    const { passkey } = input;

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Hash passkey
    const passkeyHash = await bcrypt.hash(passkey, this.SALT_ROUNDS);

    // Update user
    await prisma.user.update({
      where: { id: userId },
      data: { passkeyHash },
    });

    // Log passkey set
    logAuth.passkeySet(userId);
    await auditService.logPasskeySet(userId);

    return {
      message: 'Passkey set successfully',
    };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(refreshTokenString: string): Promise<AuthTokens> {
    // Verify refresh token
    try {
      JwtUtils.verifyRefreshToken(refreshTokenString);
    } catch {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // Check if refresh token exists in database
    const storedToken = await prisma.refreshToken.findUnique({
      where: { token: refreshTokenString },
      include: { user: true },
    });

    if (!storedToken) {
      throw new UnauthorizedError('Refresh token not found');
    }

    // Check if token is expired
    if (new Date() > storedToken.expiresAt) {
      // Delete expired token
      await prisma.refreshToken.delete({
        where: { id: storedToken.id },
      });
      throw new UnauthorizedError('Refresh token expired');
    }

    // Check if user is active
    if (storedToken.user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError('Account is suspended or deleted');
    }

    // Generate new tokens
    const tokens = await this.generateTokens(
      storedToken.user.id,
      storedToken.user.phone,
      storedToken.user.role
    );

    // Delete old refresh token
    await prisma.refreshToken.delete({
      where: { id: storedToken.id },
    });

    // Log token refresh
    logAuth.tokenRefreshed(storedToken.user.id);
    await auditService.logTokenRefresh(storedToken.user.id);

    return tokens;
  }

  /**
   * Logout user (invalidate refresh token)
   */
  async logout(userId: string, refreshToken?: string): Promise<{ message: string }> {
    if (refreshToken) {
      // Delete specific refresh token
      await prisma.refreshToken.deleteMany({
        where: {
          userId,
          token: refreshToken,
        },
      });
    } else {
      // Delete all refresh tokens for user (logout from all devices)
      await prisma.refreshToken.deleteMany({
        where: { userId },
      });
    }

    // Log logout
    logAuth.logout(userId);
    await auditService.logLogout(userId);

    return {
      message: 'Logged out successfully',
    };
  }

  /**
   * Generate access and refresh tokens
   */
  private async generateTokens(
    userId: string,
    phone: string,
    role: Role
  ): Promise<AuthTokens> {
    // Generate access token
    const accessToken = JwtUtils.generateAccessToken({
      userId,
      phone,
      role,
    });

    // Generate refresh token
    const refreshToken = JwtUtils.generateRefreshToken(userId);

    // Store refresh token in database
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
    };
  }

  /**
   * Get user by ID
   */
  async getUserById(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        name: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    return user;
  }

  /**
   * Clean up expired OTPs (can be run as a cron job)
   */
  async cleanupExpiredOtps(): Promise<{ deleted: number }> {
    const result = await prisma.otpCode.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: new Date() } },
          { used: true },
        ],
      },
    });

    return { deleted: result.count };
  }

  /**
   * Clean up expired refresh tokens (can be run as a cron job)
   */
  async cleanupExpiredRefreshTokens(): Promise<{ deleted: number }> {
    const result = await prisma.refreshToken.deleteMany({
      where: {
        expiresAt: { lt: new Date() },
      },
    });

    return { deleted: result.count };
  }
}

export default new AuthService();
