import { JwtUtils } from '../../utils/jwt';
import { Role } from '@prisma/client';

describe('JwtUtils', () => {
  const testPayload = {
    userId: 'test-user-id',
    phone: '+919876543210',
    role: Role.USER,
  };

  describe('generateAccessToken', () => {
    it('should generate a valid access token', () => {
      const token = JwtUtils.generateAccessToken(testPayload);
      expect(token).toBeTruthy();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3);
    });

    it('should include correct payload in access token', () => {
      const token = JwtUtils.generateAccessToken(testPayload);
      const decoded = JwtUtils.verifyAccessToken(token);

      expect(decoded.userId).toBe(testPayload.userId);
      expect(decoded.phone).toBe(testPayload.phone);
      expect(decoded.role).toBe(testPayload.role);
    });
  });

  describe('generateRefreshToken', () => {
    it('should generate a valid refresh token', () => {
      const token = JwtUtils.generateRefreshToken('test-user-id');
      expect(token).toBeTruthy();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3);
    });

    it('should include userId in refresh token', () => {
      const userId = 'test-user-id';
      const token = JwtUtils.generateRefreshToken(userId);
      const decoded = JwtUtils.verifyRefreshToken(token);

      expect(decoded.userId).toBe(userId);
    });
  });

  describe('verifyAccessToken', () => {
    it('should verify valid access token', () => {
      const token = JwtUtils.generateAccessToken(testPayload);
      const decoded = JwtUtils.verifyAccessToken(token);

      expect(decoded).toBeTruthy();
      expect(decoded.userId).toBe(testPayload.userId);
    });

    it('should throw error for invalid access token', () => {
      expect(() => {
        JwtUtils.verifyAccessToken('invalid-token');
      }).toThrow();
    });
  });

  describe('verifyRefreshToken', () => {
    it('should verify valid refresh token', () => {
      const token = JwtUtils.generateRefreshToken('test-user-id');
      const decoded = JwtUtils.verifyRefreshToken(token);

      expect(decoded).toBeTruthy();
      expect(decoded.userId).toBe('test-user-id');
    });

    it('should throw error for invalid refresh token', () => {
      expect(() => {
        JwtUtils.verifyRefreshToken('invalid-token');
      }).toThrow();
    });
  });

  describe('token generation', () => {
    it('should generate different tokens each time', () => {
      const token1 = JwtUtils.generateAccessToken(testPayload);
      // Small delay to ensure different iat
      const token2 = JwtUtils.generateAccessToken(testPayload);

      // Tokens are different due to iat timestamp
      expect(token1).not.toBe(token2);
    });

    it('should generate valid tokens', () => {
      const accessToken = JwtUtils.generateAccessToken(testPayload);
      const refreshToken = JwtUtils.generateRefreshToken('test-user-id');

      expect(JwtUtils.verifyAccessToken(accessToken)).toBeTruthy();
      expect(JwtUtils.verifyRefreshToken(refreshToken)).toBeTruthy();
    });
  });
});
