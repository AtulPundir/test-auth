import crypto from 'crypto';
import { env } from '../config/env';

export class OtpUtils {
  /**
   * Generate a random OTP of specified length
   */
  static generateOtp(length: number = env.otp.length): string {
    const digits = '0123456789';
    let otp = '';

    for (let i = 0; i < length; i++) {
      const randomIndex = crypto.randomInt(0, digits.length);
      otp += digits[randomIndex];
    }

    return otp;
  }

  /**
   * Get OTP expiry date
   */
  static getExpiryDate(minutes: number = env.otp.expiryMinutes): Date {
    return new Date(Date.now() + minutes * 60 * 1000);
  }

  /**
   * Check if OTP is expired
   */
  static isExpired(expiryDate: Date): boolean {
    return new Date() > expiryDate;
  }

  /**
   * Generate Redis key for OTP storage
   */
  static getRedisKey(phone: string): string {
    return `otp:${phone}`;
  }

  /**
   * Format phone number (remove spaces, dashes)
   */
  static formatPhone(phone: string): string {
    return phone.replace(/[\s-]/g, '');
  }
}

export default OtpUtils;
