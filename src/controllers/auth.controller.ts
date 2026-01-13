import { Request, Response, NextFunction } from 'express';
import authService from '../services/auth.service';
import type {
  SendOtpInput,
  VerifyOtpInput,
  SignupInput,
  LoginPasskeyInput,
  SetPasskeyInput,
  RefreshTokenInput,
} from '../types';

export class AuthController {
  /**
   * POST /auth/send-otp
   * Send OTP to phone number
   */
  async sendOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const input: SendOtpInput = req.body;
      const result = await authService.sendOtp(input);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/verify-otp
   * Verify OTP and return tokens (creates user if new)
   */
  async verifyOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const input: VerifyOtpInput & { name?: string } = req.body;
      const result = await authService.verifyOtp(input);

      return res.status(200).json({
        success: true,
        data: result,
        message: 'OTP verified successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/signup
   * Signup with phone and name (sends OTP)
   */
  async signup(req: Request, res: Response, next: NextFunction) {
    try {
      const input: SignupInput = req.body;
      const result = await authService.signup(input);

      return res.status(200).json({
        success: true,
        data: result,
        message: 'OTP sent to your phone',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/login-otp
   * Login with OTP (sends OTP)
   */
  async loginOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const input: SendOtpInput = req.body;
      const result = await authService.sendOtp(input);

      return res.status(200).json({
        success: true,
        data: result,
        message: 'OTP sent to your phone',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/login-passkey
   * Login with phone and passkey
   */
  async loginPasskey(req: Request, res: Response, next: NextFunction) {
    try {
      const input: LoginPasskeyInput = req.body;
      const result = await authService.loginWithPasskey(input);

      return res.status(200).json({
        success: true,
        data: result,
        message: 'Login successful',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/set-passkey
   * Set or update passkey (requires authentication)
   */
  async setPasskey(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized',
          message: 'Authentication required',
        });
      }

      const input: SetPasskeyInput = req.body;
      const result = await authService.setPasskey(req.user.userId, input);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/refresh
   * Refresh access token using refresh token
   */
  async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const input: RefreshTokenInput = req.body;
      const result = await authService.refreshToken(input.refreshToken);

      return res.status(200).json({
        success: true,
        data: result,
        message: 'Token refreshed successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/logout
   * Logout user (invalidate refresh token)
   */
  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized',
          message: 'Authentication required',
        });
      }

      const { refreshToken } = req.body;
      const result = await authService.logout(req.user.userId, refreshToken);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /auth/me
   * Get current user info (requires authentication)
   */
  async getMe(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized',
          message: 'Authentication required',
        });
      }

      const user = await authService.getUserById(req.user.userId);

      return res.status(200).json({
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/cleanup/otps
   * Clean up expired OTPs (admin only)
   */
  async cleanupOtps(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.cleanupExpiredOtps();

      return res.status(200).json({
        success: true,
        data: result,
        message: 'Expired OTPs cleaned up',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/cleanup/tokens
   * Clean up expired refresh tokens (admin only)
   */
  async cleanupTokens(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.cleanupExpiredRefreshTokens();

      return res.status(200).json({
        success: true,
        data: result,
        message: 'Expired refresh tokens cleaned up',
      });
    } catch (error) {
      next(error);
    }
  }
}

export default new AuthController();
