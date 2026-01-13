import { z } from 'zod';
import { Role } from '@prisma/client';

// Phone validation (international format)
export const phoneSchema = z.string()
  .regex(/^\+?[1-9]\d{1,14}$/, 'Invalid phone number format');

// Validation Schemas
export const sendOtpSchema = z.object({
  phone: phoneSchema,
});

export const verifyOtpSchema = z.object({
  phone: phoneSchema,
  otp: z.string().length(6, 'OTP must be 6 digits'),
});

export const signupSchema = z.object({
  phone: phoneSchema,
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
});

export const loginPasskeySchema = z.object({
  phone: phoneSchema,
  passkey: z.string().min(6, 'Passkey must be at least 6 characters'),
});

export const setPasskeySchema = z.object({
  passkey: z.string().min(6, 'Passkey must be at least 6 characters').max(128),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

// Types
export type SendOtpInput = z.infer<typeof sendOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type LoginPasskeyInput = z.infer<typeof loginPasskeySchema>;
export type SetPasskeyInput = z.infer<typeof setPasskeySchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;

export interface JwtPayload {
  userId: string;
  phone: string;
  role: Role;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends AuthTokens {
  user: {
    id: string;
    phone: string;
    name: string;
    role: Role;
  };
}

export interface ApiError {
  error: string;
  message: string;
  statusCode: number;
}

export interface ApiSuccess<T = unknown> {
  success: true;
  data: T;
  message?: string;
}
