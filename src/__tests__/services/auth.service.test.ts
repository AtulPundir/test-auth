import { AuthService } from '../../services/auth.service';
import { prisma } from '../../config/prisma';
import { redis } from '../../config/redis';
import { Role, UserStatus } from '@prisma/client';
import bcrypt from 'bcrypt';
import { UnauthorizedError, BadRequestError, NotFoundError, ConflictError } from '../../utils/errors';

// Mock the logger and audit service to avoid side effects
jest.mock('../../utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
  logAuth: {
    signup: jest.fn(),
    login: jest.fn(),
    otpSent: jest.fn(),
    otpVerified: jest.fn(),
    tokenRefreshed: jest.fn(),
    logout: jest.fn(),
    passkeySet: jest.fn(),
    failed: jest.fn(),
  },
}));

jest.mock('../../services/audit.service', () => ({
  __esModule: true,
  default: {
    logSignup: jest.fn(),
    logLoginOtp: jest.fn(),
    logLoginPasskey: jest.fn(),
    logOtpSent: jest.fn(),
    logOtpVerified: jest.fn(),
    logPasskeySet: jest.fn(),
    logTokenRefresh: jest.fn(),
    logLogout: jest.fn(),
  },
}));

describe('AuthService', () => {
  let authService: AuthService;
  const testPhone = '+919876543210';
  const testName = 'Test User';
  let testUserId: string;

  beforeAll(() => {
    authService = new AuthService();
  });

  beforeEach(async () => {
    // Clean up database before each test
    await prisma.refreshToken.deleteMany({});
    await prisma.otpCode.deleteMany({});
    await prisma.auditLog.deleteMany({});
    await prisma.user.deleteMany({});

    // Clear Redis
    await redis.flushdb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await redis.quit();
  });

  describe('sendOtp', () => {
    it('should send OTP and store in Redis and database', async () => {
      const result = await authService.sendOtp({ phone: testPhone });

      expect(result.message).toBe('OTP sent successfully');
      expect(result.expiresIn).toBe(5 * 60); // 5 minutes in seconds

      // Check Redis
      const redisOtp = await redis.get(`otp:${testPhone}`);
      expect(redisOtp).toBeTruthy();
      expect(redisOtp).toHaveLength(6);

      // Check database
      const dbOtp = await prisma.otpCode.findFirst({
        where: { phone: testPhone },
      });
      expect(dbOtp).toBeTruthy();
      expect(dbOtp?.code).toBe(redisOtp);
      expect(dbOtp?.used).toBe(false);
    });

    it('should format phone number correctly', async () => {
      await authService.sendOtp({ phone: '9876543210' });

      const redisOtp = await redis.get(`otp:${testPhone}`);
      expect(redisOtp).toBeTruthy();
    });

    it('should set TTL on Redis key', async () => {
      await authService.sendOtp({ phone: testPhone });

      const ttl = await redis.ttl(`otp:${testPhone}`);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(5 * 60);
    });
  });

  describe('verifyOtp - New User Signup', () => {
    it('should create new user and return tokens on valid OTP', async () => {
      // Send OTP first
      await authService.sendOtp({ phone: testPhone });
      const otp = await redis.get(`otp:${testPhone}`);

      // Verify OTP
      const result = await authService.verifyOtp({
        phone: testPhone,
        otp: otp!,
        name: testName,
      });

      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
      expect(result.user).toMatchObject({
        phone: testPhone,
        name: testName,
        role: Role.USER,
      });

      // Check user was created
      const user = await prisma.user.findUnique({
        where: { phone: testPhone },
      });
      expect(user).toBeTruthy();
      expect(user?.name).toBe(testName);

      testUserId = user!.id;
    });

    it('should require name for new user', async () => {
      await authService.sendOtp({ phone: testPhone });
      const otp = await redis.get(`otp:${testPhone}`);

      await expect(
        authService.verifyOtp({ phone: testPhone, otp: otp! })
      ).rejects.toThrow(BadRequestError);
    });

    it('should delete OTP from Redis after successful verification', async () => {
      await authService.sendOtp({ phone: testPhone });
      const otp = await redis.get(`otp:${testPhone}`);

      await authService.verifyOtp({
        phone: testPhone,
        otp: otp!,
        name: testName,
      });

      const redisOtp = await redis.get(`otp:${testPhone}`);
      expect(redisOtp).toBeNull();
    });

    it('should mark database OTP as used', async () => {
      await authService.sendOtp({ phone: testPhone });
      const otp = await redis.get(`otp:${testPhone}`);

      await authService.verifyOtp({
        phone: testPhone,
        otp: otp!,
        name: testName,
      });

      const dbOtp = await prisma.otpCode.findFirst({
        where: { phone: testPhone },
      });
      expect(dbOtp?.used).toBe(true);
    });

    it('should reject invalid OTP', async () => {
      await authService.sendOtp({ phone: testPhone });

      await expect(
        authService.verifyOtp({
          phone: testPhone,
          otp: '000000',
          name: testName,
        })
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should reject expired OTP from database', async () => {
      // Create expired OTP in database
      await prisma.otpCode.create({
        data: {
          phone: testPhone,
          code: '123456',
          expiresAt: new Date(Date.now() - 1000), // Expired 1 second ago
          used: false,
        },
      });

      await expect(
        authService.verifyOtp({
          phone: testPhone,
          otp: '123456',
          name: testName,
        })
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('verifyOtp - Existing User Login', () => {
    beforeEach(async () => {
      // Create existing user
      const user = await prisma.user.create({
        data: {
          phone: testPhone,
          name: testName,
          role: Role.USER,
          status: UserStatus.ACTIVE,
        },
      });
      testUserId = user.id;
    });

    it('should login existing user without requiring name', async () => {
      await authService.sendOtp({ phone: testPhone });
      const otp = await redis.get(`otp:${testPhone}`);

      const result = await authService.verifyOtp({
        phone: testPhone,
        otp: otp!,
      });

      expect(result.accessToken).toBeTruthy();
      expect(result.user.id).toBe(testUserId);
    });

    it('should reject login for suspended user', async () => {
      await prisma.user.update({
        where: { id: testUserId },
        data: { status: UserStatus.SUSPENDED },
      });

      await authService.sendOtp({ phone: testPhone });
      const otp = await redis.get(`otp:${testPhone}`);

      await expect(
        authService.verifyOtp({ phone: testPhone, otp: otp! })
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('signup', () => {
    it('should send OTP for new user', async () => {
      const result = await authService.signup({
        phone: testPhone,
        name: testName,
      });

      expect(result.message).toBe('OTP sent successfully');
      expect(result.expiresIn).toBe(5 * 60);
    });

    it('should reject signup for existing user', async () => {
      await prisma.user.create({
        data: {
          phone: testPhone,
          name: testName,
          role: Role.USER,
        },
      });

      await expect(
        authService.signup({ phone: testPhone, name: testName })
      ).rejects.toThrow(ConflictError);
    });
  });

  describe('setPasskey', () => {
    beforeEach(async () => {
      const user = await prisma.user.create({
        data: {
          phone: testPhone,
          name: testName,
          role: Role.USER,
        },
      });
      testUserId = user.id;
    });

    it('should set passkey for user', async () => {
      const passkey = 'securePasskey123';

      const result = await authService.setPasskey(testUserId, { passkey });

      expect(result.message).toBe('Passkey set successfully');

      const user = await prisma.user.findUnique({
        where: { id: testUserId },
      });
      expect(user?.passkeyHash).toBeTruthy();

      // Verify passkey is hashed
      const isValid = await bcrypt.compare(passkey, user!.passkeyHash!);
      expect(isValid).toBe(true);
    });

    it('should update existing passkey', async () => {
      const oldPasskey = 'oldPasskey123';
      const newPasskey = 'newPasskey456';

      await authService.setPasskey(testUserId, { passkey: oldPasskey });
      await authService.setPasskey(testUserId, { passkey: newPasskey });

      const user = await prisma.user.findUnique({
        where: { id: testUserId },
      });

      const isOldValid = await bcrypt.compare(oldPasskey, user!.passkeyHash!);
      const isNewValid = await bcrypt.compare(newPasskey, user!.passkeyHash!);

      expect(isOldValid).toBe(false);
      expect(isNewValid).toBe(true);
    });

    it('should reject for non-existent user', async () => {
      await expect(
        authService.setPasskey('non-existent-id', { passkey: 'test' })
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('loginWithPasskey', () => {
    const testPasskey = 'securePasskey123';

    beforeEach(async () => {
      const user = await prisma.user.create({
        data: {
          phone: testPhone,
          name: testName,
          role: Role.USER,
          status: UserStatus.ACTIVE,
        },
      });
      testUserId = user.id;

      await authService.setPasskey(testUserId, { passkey: testPasskey });
    });

    it('should login with valid passkey', async () => {
      const result = await authService.loginWithPasskey({
        phone: testPhone,
        passkey: testPasskey,
      });

      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
      expect(result.user.id).toBe(testUserId);
    });

    it('should reject invalid passkey', async () => {
      await expect(
        authService.loginWithPasskey({
          phone: testPhone,
          passkey: 'wrongPasskey',
        })
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should reject login for user without passkey', async () => {
      const newUser = await prisma.user.create({
        data: {
          phone: '+919999999999',
          name: 'No Passkey User',
          role: Role.USER,
        },
      });

      await expect(
        authService.loginWithPasskey({
          phone: newUser.phone,
          passkey: 'anyPasskey',
        })
      ).rejects.toThrow(BadRequestError);
    });

    it('should reject login for non-existent user', async () => {
      await expect(
        authService.loginWithPasskey({
          phone: '+911111111111',
          passkey: 'anyPasskey',
        })
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should reject login for suspended user', async () => {
      await prisma.user.update({
        where: { id: testUserId },
        data: { status: UserStatus.SUSPENDED },
      });

      await expect(
        authService.loginWithPasskey({
          phone: testPhone,
          passkey: testPasskey,
        })
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('refreshToken', () => {
    let refreshToken: string;

    beforeEach(async () => {
      const user = await prisma.user.create({
        data: {
          phone: testPhone,
          name: testName,
          role: Role.USER,
        },
      });
      testUserId = user.id;

      // Send and verify OTP to get tokens
      await authService.sendOtp({ phone: testPhone });
      const otp = await redis.get(`otp:${testPhone}`);
      const result = await authService.verifyOtp({
        phone: testPhone,
        otp: otp!,
      });
      refreshToken = result.refreshToken;
    });

    it('should generate new tokens with valid refresh token', async () => {
      const result = await authService.refreshToken(refreshToken);

      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
      expect(result.refreshToken).not.toBe(refreshToken); // Should be a new token
    });

    it('should delete old refresh token', async () => {
      await authService.refreshToken(refreshToken);

      const oldToken = await prisma.refreshToken.findUnique({
        where: { token: refreshToken },
      });
      expect(oldToken).toBeNull();
    });

    it('should reject invalid refresh token', async () => {
      await expect(
        authService.refreshToken('invalid-token')
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should reject non-existent refresh token', async () => {
      // Delete the token from database
      await prisma.refreshToken.delete({
        where: { token: refreshToken },
      });

      await expect(
        authService.refreshToken(refreshToken)
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should reject expired refresh token', async () => {
      // Update token to be expired
      await prisma.refreshToken.updateMany({
        where: { token: refreshToken },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      await expect(
        authService.refreshToken(refreshToken)
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('logout', () => {
    let refreshToken: string;

    beforeEach(async () => {
      const user = await prisma.user.create({
        data: {
          phone: testPhone,
          name: testName,
          role: Role.USER,
        },
      });
      testUserId = user.id;

      await authService.sendOtp({ phone: testPhone });
      const otp = await redis.get(`otp:${testPhone}`);
      const result = await authService.verifyOtp({
        phone: testPhone,
        otp: otp!,
      });
      refreshToken = result.refreshToken;
    });

    it('should logout and delete specific refresh token', async () => {
      const result = await authService.logout(testUserId, refreshToken);

      expect(result.message).toBe('Logged out successfully');

      const token = await prisma.refreshToken.findUnique({
        where: { token: refreshToken },
      });
      expect(token).toBeNull();
    });

    it('should logout from all devices when no refresh token provided', async () => {
      // Create multiple tokens
      await authService.sendOtp({ phone: testPhone });
      const otp = await redis.get(`otp:${testPhone}`);
      await authService.verifyOtp({ phone: testPhone, otp: otp! });

      const result = await authService.logout(testUserId);

      expect(result.message).toBe('Logged out successfully');

      const tokens = await prisma.refreshToken.findMany({
        where: { userId: testUserId },
      });
      expect(tokens).toHaveLength(0);
    });
  });

  describe('getUserById', () => {
    beforeEach(async () => {
      const user = await prisma.user.create({
        data: {
          phone: testPhone,
          name: testName,
          role: Role.USER,
        },
      });
      testUserId = user.id;
    });

    it('should return user details', async () => {
      const user = await authService.getUserById(testUserId);

      expect(user.id).toBe(testUserId);
      expect(user.phone).toBe(testPhone);
      expect(user.name).toBe(testName);
      expect(user.role).toBe(Role.USER);
    });

    it('should not expose passkeyHash', async () => {
      await authService.setPasskey(testUserId, { passkey: 'test' });

      const user = await authService.getUserById(testUserId);

      expect(user).not.toHaveProperty('passkeyHash');
    });

    it('should throw error for non-existent user', async () => {
      await expect(
        authService.getUserById('non-existent-id')
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('cleanupExpiredOtps', () => {
    it('should delete expired OTPs', async () => {
      // Create expired OTP
      await prisma.otpCode.create({
        data: {
          phone: testPhone,
          code: '123456',
          expiresAt: new Date(Date.now() - 1000),
          used: false,
        },
      });

      const result = await authService.cleanupExpiredOtps();

      expect(result.deleted).toBe(1);

      const otps = await prisma.otpCode.findMany({});
      expect(otps).toHaveLength(0);
    });

    it('should delete used OTPs', async () => {
      await prisma.otpCode.create({
        data: {
          phone: testPhone,
          code: '123456',
          expiresAt: new Date(Date.now() + 60000),
          used: true,
        },
      });

      const result = await authService.cleanupExpiredOtps();

      expect(result.deleted).toBe(1);
    });

    it('should not delete valid unused OTPs', async () => {
      await prisma.otpCode.create({
        data: {
          phone: testPhone,
          code: '123456',
          expiresAt: new Date(Date.now() + 60000),
          used: false,
        },
      });

      const result = await authService.cleanupExpiredOtps();

      expect(result.deleted).toBe(0);

      const otps = await prisma.otpCode.findMany({});
      expect(otps).toHaveLength(1);
    });
  });

  describe('cleanupExpiredRefreshTokens', () => {
    it('should delete expired refresh tokens', async () => {
      const user = await prisma.user.create({
        data: {
          phone: testPhone,
          name: testName,
          role: Role.USER,
        },
      });

      await prisma.refreshToken.create({
        data: {
          token: 'expired-token',
          userId: user.id,
          expiresAt: new Date(Date.now() - 1000),
        },
      });

      const result = await authService.cleanupExpiredRefreshTokens();

      expect(result.deleted).toBe(1);

      const tokens = await prisma.refreshToken.findMany({});
      expect(tokens).toHaveLength(0);
    });

    it('should not delete valid refresh tokens', async () => {
      const user = await prisma.user.create({
        data: {
          phone: testPhone,
          name: testName,
          role: Role.USER,
        },
      });

      await prisma.refreshToken.create({
        data: {
          token: 'valid-token',
          userId: user.id,
          expiresAt: new Date(Date.now() + 60000),
        },
      });

      const result = await authService.cleanupExpiredRefreshTokens();

      expect(result.deleted).toBe(0);

      const tokens = await prisma.refreshToken.findMany({});
      expect(tokens).toHaveLength(1);
    });
  });
});
