import bcrypt from 'bcryptjs';
import { UnauthorizedError, ValidationError } from '../../domain/errors/AppError.js';

export class AdminAuthService {
  constructor(userRepository, sessionRepository, tokenService) {
    this.userRepository = userRepository;
    this.sessionRepository = sessionRepository;
    this.tokenService = tokenService;
  }

  async login({ username, mobile, password, deviceId = 'admin-web' }) {
    const identifier = (username || mobile || '').trim();

    if (!identifier) {
      throw new ValidationError('Username or mobile number is required');
    }

    if (!password) {
      throw new ValidationError('Password is required');
    }

    let user = await this.userRepository.findByMobile(identifier);

    if (!user && identifier.toLowerCase() === 'admin') {
      user = await this.userRepository.findByMobile('09120000000');
    }

    if (!user || user.role !== 'ADMIN') {
      throw new UnauthorizedError('Invalid credentials');
    }

    if (!user.password) {
      throw new UnauthorizedError('Admin password not set');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid credentials');
    }

    const accessToken = this.tokenService.generateAccessToken(user.id, deviceId);
    const refreshToken = this.tokenService.generateRefreshToken(user.id, deviceId);
    const expiresAt = this.tokenService.getRefreshTokenExpiry();

    await this.sessionRepository.deleteByUserAndDevice(user.id, deviceId);
    await this.sessionRepository.create({
      userId: user.id,
      refreshToken,
      deviceId,
      expiresAt,
    });

    return {
      success: true,
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        mobile: user.mobile,
        role: user.role,
      },
      data: {
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          name: user.name,
          mobile: user.mobile,
          role: user.role,
        },
      },
    };
  }
}
