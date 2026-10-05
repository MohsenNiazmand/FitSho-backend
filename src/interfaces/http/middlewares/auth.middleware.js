import { UnauthorizedError } from '../../../domain/errors/AppError.js';
import { TokenService } from '../../../infrastructure/auth/TokenService.js';
import { SessionRepository } from '../../../infrastructure/database/SessionRepository.js';
import { UserRepository } from '../../../infrastructure/database/UserRepository.js';

const tokenService = new TokenService();
const sessionRepository = new SessionRepository();
const userRepository = new UserRepository();

function readBearerToken(authorizationHeader) {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authorizationHeader.slice(7).trim();
  return token || null;
}

async function resolveAuthenticatedUser(authorizationHeader) {
  const token = readBearerToken(authorizationHeader);
  if (!token) {
    return null;
  }

  const payload = tokenService.verifyAccessToken(token);
  const session = await sessionRepository.findActiveSession(payload.userId, payload.deviceId);

  if (!session) {
    throw new UnauthorizedError('Invalid or expired session');
  }

  const user = await userRepository.findById(payload.userId);
  if (!user) {
    throw new UnauthorizedError('Invalid or expired session');
  }

  return {
    id: user.id,
    deviceId: payload.deviceId,
    mobileNumber: user.mobile,
    name: user.name,
    role: user.role,
  };
}

function handleAuthMiddlewareError(error, next) {
  if (error instanceof UnauthorizedError) {
    return next(error);
  }

  if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    return next(new UnauthorizedError('Invalid or expired token'));
  }

  next(error);
}

export async function authMiddleware(req, res, next) {
  try {
    const user = await resolveAuthenticatedUser(req.headers.authorization);

    if (!user) {
      throw new UnauthorizedError('Authentication token is required');
    }

    req.user = user;
    next();
  } catch (error) {
    handleAuthMiddlewareError(error, next);
  }
}

export async function optionalAuthMiddleware(req, res, next) {
  try {
    const user = await resolveAuthenticatedUser(req.headers.authorization);

    if (user) {
      req.user = user;
    }

    next();
  } catch (error) {
    handleAuthMiddlewareError(error, next);
  }
}
