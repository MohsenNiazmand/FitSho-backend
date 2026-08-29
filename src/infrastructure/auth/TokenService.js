import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';

const DEFAULT_ACCESS_TOKEN_EXPIRES_IN = '15m';
const DEFAULT_REFRESH_TOKEN_EXPIRES_IN = '7d';
const DURATION_UNIT_MS = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
const DURATION_PATTERN = /^(\d+)(s|m|h|d)$/;

function durationToMs(duration, fallback) {
  const match = DURATION_PATTERN.exec(duration);
  if (!match) {
    return durationToMs(fallback);
  }

  const [, amount, unit] = match;
  return Number(amount) * DURATION_UNIT_MS[unit];
}

export class TokenService {
  generateAccessToken(userId, deviceId) {
    return jwt.sign({ userId, deviceId, jti: randomUUID() }, this._getSecret(), {
      expiresIn: this._getAccessTokenExpiresIn(),
    });
  }

  generateRefreshToken(userId, deviceId) {
    return jwt.sign({ userId, deviceId, jti: randomUUID() }, this._getSecret(), {
      expiresIn: this._getRefreshTokenExpiresIn(),
    });
  }

  verifyAccessToken(token) {
    return jwt.verify(token, this._getSecret());
  }

  verifyRefreshToken(token) {
    return jwt.verify(token, this._getSecret());
  }

  getRefreshTokenExpiry() {
    const ttlMs = durationToMs(this._getRefreshTokenExpiresIn(), DEFAULT_REFRESH_TOKEN_EXPIRES_IN);
    return new Date(Date.now() + ttlMs);
  }

  _getAccessTokenExpiresIn() {
    return process.env.JWT_ACCESS_EXPIRES_IN || DEFAULT_ACCESS_TOKEN_EXPIRES_IN;
  }

  _getRefreshTokenExpiresIn() {
    return process.env.JWT_REFRESH_EXPIRES_IN || DEFAULT_REFRESH_TOKEN_EXPIRES_IN;
  }

  _getSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is not configured');
    }
    return secret;
  }
}
