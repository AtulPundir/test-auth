// Test setup and teardown
import { prisma } from '../config/prisma';
import { redis } from '../config/redis';

// Mock environment variables for tests
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-testing-only';
process.env.JWT_ACCESS_TOKEN_EXPIRY = '15m';
process.env.JWT_REFRESH_TOKEN_EXPIRY = '7d';
process.env.PHONE_OTP_LENGTH = '6';
process.env.OTP_EXPIRY_MINUTES = '5';

// Clean up after all tests
afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});
