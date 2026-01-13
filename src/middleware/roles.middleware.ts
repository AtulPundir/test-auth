import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { ForbiddenError } from '../utils/errors';

/**
 * Middleware to check if user has required roles
 */
export const requireRoles = (...allowedRoles: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized',
          message: 'Authentication required',
        });
      }

      const hasRole = allowedRoles.includes(req.user.role);

      if (!hasRole) {
        throw new ForbiddenError('Insufficient permissions');
      }

      next();
    } catch (error) {
      if (error instanceof ForbiddenError) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden',
          message: error.message,
        });
      }

      return res.status(500).json({
        success: false,
        error: 'Internal Server Error',
        message: 'An error occurred while checking permissions',
      });
    }
  };
};

/**
 * Shorthand for admin-only routes
 */
export const requireAdmin = requireRoles(Role.ADMIN);

/**
 * Shorthand for user or admin routes
 */
export const requireUser = requireRoles(Role.USER, Role.ADMIN);
