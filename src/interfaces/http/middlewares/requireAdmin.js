import { ForbiddenError, UnauthorizedError } from '../../../domain/errors/AppError.js';
import { authMiddleware } from './auth.middleware.js';

export function requireAdmin(req, res, next) {
  if (!req.user) {
    throw new UnauthorizedError('Authentication token is required');
  }

  if (req.user.role !== 'ADMIN') {
    throw new ForbiddenError('Access forbidden: Admin privilege required');
  }

  next();
}

export const adminAuthMiddleware = [authMiddleware, requireAdmin];
