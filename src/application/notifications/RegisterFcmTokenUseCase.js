import { ValidationError } from '../../domain/errors/AppError.js';
import { IFcmTokenRepository } from './IFcmTokenRepository.js';

export class RegisterFcmTokenUseCase {
  constructor(fcmTokenRepository) {
    this.fcmTokenRepository = fcmTokenRepository;
  }

  async execute(userId, input) {
    const token = this._validateToken(input?.token);

    const saved = await this.fcmTokenRepository.upsert(userId, {
      token,
      deviceId: typeof input?.deviceId === 'string' ? input.deviceId.trim() : undefined,
      platform: typeof input?.platform === 'string' ? input.platform.trim() : undefined,
    });

    return {
      id: saved.id,
      token: saved.token,
      deviceId: saved.deviceId,
      platform: saved.platform,
      updatedAt: saved.updatedAt,
    };
  }

  _validateToken(token) {
    if (typeof token !== 'string' || token.trim().length === 0) {
      throw new ValidationError('token is required and must be a non-empty string');
    }

    return token.trim();
  }
}

export class UnregisterFcmTokenUseCase {
  constructor(fcmTokenRepository) {
    this.fcmTokenRepository = fcmTokenRepository;
  }

  async execute(userId, token) {
    const validToken = this._validateToken(token);
    await this.fcmTokenRepository.deleteByUserAndToken(userId, validToken);

    return { success: true, message: 'FCM token removed successfully' };
  }

  _validateToken(token) {
    if (typeof token !== 'string' || token.trim().length === 0) {
      throw new ValidationError('token is required and must be a non-empty string');
    }

    return token.trim();
  }
}
