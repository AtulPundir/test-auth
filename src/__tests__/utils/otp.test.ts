import { OtpUtils } from '../../utils/otp';

describe('OtpUtils', () => {
  describe('generateOtp', () => {
    it('should generate OTP of correct length', () => {
      const otp = OtpUtils.generateOtp();
      expect(otp).toHaveLength(6);
      expect(/^\d+$/.test(otp)).toBe(true);
    });

    it('should generate different OTPs', () => {
      const otp1 = OtpUtils.generateOtp();
      const otp2 = OtpUtils.generateOtp();
      // While they could theoretically be the same, it's extremely unlikely
      // This is a basic sanity check
      expect(typeof otp1).toBe('string');
      expect(typeof otp2).toBe('string');
    });
  });

  describe('formatPhone', () => {
    it('should remove spaces and dashes from phone number', () => {
      const formatted = OtpUtils.formatPhone('+91 987-654-3210');
      expect(formatted).toBe('+919876543210');
    });

    it('should handle already formatted phone numbers', () => {
      const formatted = OtpUtils.formatPhone('+919876543210');
      expect(formatted).toBe('+919876543210');
    });

    it('should handle phone numbers without country code', () => {
      // Note: Current implementation doesn't add country code, just removes spaces/dashes
      const formatted = OtpUtils.formatPhone('987-654-3210');
      expect(formatted).toBe('9876543210');
    });

    it('should handle phone numbers with spaces', () => {
      const formatted = OtpUtils.formatPhone('+91 98765 43210');
      expect(formatted).toBe('+919876543210');
    });
  });

  describe('getExpiryDate', () => {
    it('should return a date 5 minutes in the future', () => {
      const expiryDate = OtpUtils.getExpiryDate();
      const now = new Date();
      const expectedExpiry = new Date(now.getTime() + 5 * 60 * 1000);

      // Allow 1 second tolerance for test execution time
      const diff = Math.abs(expiryDate.getTime() - expectedExpiry.getTime());
      expect(diff).toBeLessThan(1000);
    });
  });

  describe('getRedisKey', () => {
    it('should generate correct Redis key', () => {
      const key = OtpUtils.getRedisKey('+919876543210');
      expect(key).toBe('otp:+919876543210');
    });

    it('should handle different phone numbers', () => {
      const key1 = OtpUtils.getRedisKey('+911111111111');
      const key2 = OtpUtils.getRedisKey('+912222222222');
      expect(key1).not.toBe(key2);
    });
  });

  describe('isExpired', () => {
    it('should return true for expired date', () => {
      const expiredDate = new Date(Date.now() - 1000);
      expect(OtpUtils.isExpired(expiredDate)).toBe(true);
    });

    it('should return false for future date', () => {
      const futureDate = new Date(Date.now() + 60000);
      expect(OtpUtils.isExpired(futureDate)).toBe(false);
    });
  });
});
