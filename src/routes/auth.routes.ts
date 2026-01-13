import { Router } from 'express';
import authController from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/roles.middleware';
import { validateBody } from '../middleware/validation.middleware';
import {
  sendOtpSchema,
  verifyOtpSchema,
  signupSchema,
  loginPasskeySchema,
  setPasskeySchema,
  refreshTokenSchema,
} from '../types';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

const router = Router();

// Rate limiter for OTP endpoints (5 requests per minute per IP)
const otpLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.maxRequests,
  message: {
    success: false,
    error: 'Too Many Requests',
    message: 'Too many OTP requests, please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiter for login endpoints (10 requests per minute per IP)
const loginLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.maxRequests * 2,
  message: {
    success: false,
    error: 'Too Many Requests',
    message: 'Too many login attempts, please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Public routes
 */

// Send OTP
router.post(
  '/send-otp',
  otpLimiter,
  validateBody(sendOtpSchema),
  authController.sendOtp.bind(authController)
);

// Verify OTP (can include name for signup)
router.post(
  '/verify-otp',
  validateBody(verifyOtpSchema.extend({ name: signupSchema.shape.name.optional() })),
  authController.verifyOtp.bind(authController)
);

// Signup (sends OTP)
router.post(
  '/signup',
  otpLimiter,
  validateBody(signupSchema),
  authController.signup.bind(authController)
);

// Login with OTP (sends OTP)
router.post(
  '/login-otp',
  otpLimiter,
  validateBody(sendOtpSchema),
  authController.loginOtp.bind(authController)
);

// Login with passkey
router.post(
  '/login-passkey',
  loginLimiter,
  validateBody(loginPasskeySchema),
  authController.loginPasskey.bind(authController)
);

// Refresh token
router.post(
  '/refresh',
  validateBody(refreshTokenSchema),
  authController.refresh.bind(authController)
);

/**
 * Protected routes (require authentication)
 */

// Set passkey
router.post(
  '/set-passkey',
  authenticate,
  validateBody(setPasskeySchema),
  authController.setPasskey.bind(authController)
);

// Logout
router.post(
  '/logout',
  authenticate,
  authController.logout.bind(authController)
);

// Get current user
router.get(
  '/me',
  authenticate,
  authController.getMe.bind(authController)
);

/**
 * Admin routes
 */

// Cleanup expired OTPs
router.post(
  '/cleanup/otps',
  authenticate,
  requireAdmin,
  authController.cleanupOtps.bind(authController)
);

// Cleanup expired refresh tokens
router.post(
  '/cleanup/tokens',
  authenticate,
  requireAdmin,
  authController.cleanupTokens.bind(authController)
);

export default router;
