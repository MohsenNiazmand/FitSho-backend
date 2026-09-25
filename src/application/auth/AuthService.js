import {
  ValidationError,
  UnauthorizedError,
  InvalidOtpError,
  OtpExpiredError,
} from '../../domain/errors/AppError.js';
import { getOtpModeFromSmsConfig } from '../../infrastructure/sms/smsConfig.js';

const IRANIAN_MOBILE_REGEX = /^09\d{9}$/;
const DEV_OTP = '123456';

export class AuthService {
  constructor(
    otpRepository,
    userRepository,
    sessionRepository,
    tokenService,
    smsSender,
    options = {}
  ) {
    this.otpRepository = otpRepository;
    this.userRepository = userRepository;
    this.sessionRepository = sessionRepository;
    this.tokenService = tokenService;
    this.smsSender = smsSender;
    this.otpMode = options.otpMode ?? getOtpModeFromSmsConfig();
    this.allowDevOtpBypass =
      options.allowDevOtpBypass ?? process.env.NODE_ENV === 'development';
  }

  async requestOtp(mobileNumber, deviceId) {
    if (!deviceId) {
      throw new ValidationError('deviceId is required');
    }

    if (!IRANIAN_MOBILE_REGEX.test(mobileNumber)) {
      throw new ValidationError('Invalid Iranian mobile number format');
    }

    const otp = this._createOtpForCurrentMode();

    if (this.otpMode !== 'noop') {
      await this.smsSender.sendVerificationCode({ mobileNumber, code: otp });
    }

    await this.otpRepository.save(mobileNumber, otp, deviceId);

    return { success: true, message: 'OTP sent successfully' };
  }

  async verifyOtp(mobileNumber, otpCode, deviceId) {
    if (!deviceId) {
      throw new ValidationError('deviceId is required');
    }

    if (!otpCode) {
      throw new ValidationError('otpCode is required');
    }

    if (!IRANIAN_MOBILE_REGEX.test(mobileNumber)) {
      throw new ValidationError('Invalid Iranian mobile number format');
    }

    const normalizedOtpCode = normalizeOtpCode(otpCode);
    const storedOtp = await this.otpRepository.get(mobileNumber);

    if (!storedOtp) {
      throw new OtpExpiredError();
    }

    const isValidOtp =
      normalizeOtpCode(storedOtp.otp) === normalizedOtpCode ||
      (this.allowDevOtpBypass && normalizedOtpCode === DEV_OTP);

    if (!isValidOtp) {
      throw new InvalidOtpError();
    }

    if (storedOtp.deviceId !== deviceId) {
      throw new ValidationError('deviceId does not match the OTP request');
    }

    await this.otpRepository.delete(mobileNumber);

    let user = await this.userRepository.findByMobile(mobileNumber);
    if (!user) {
      user = await this.userRepository.create(mobileNumber);
    }

    await this.sessionRepository.deleteByUserId(user.id);

    const accessToken = this.tokenService.generateAccessToken(user.id, deviceId);
    const refreshToken = this.tokenService.generateRefreshToken(user.id, deviceId);
    const expiresAt = this.tokenService.getRefreshTokenExpiry();

    await this.sessionRepository.create({
      userId: user.id,
      refreshToken,
      deviceId,
      expiresAt,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        mobileNumber: user.mobile,
      },
    };
  }

  async refreshAccessToken(refreshToken, deviceId) {
    if (!deviceId) {
      throw new ValidationError('deviceId is required');
    }

    if (!refreshToken) {
      throw new ValidationError('refreshToken is required');
    }

    let payload;
    try {
      payload = this.tokenService.verifyRefreshToken(refreshToken);
    } catch (error) {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    const session = await this.sessionRepository.findByToken(refreshToken);

    if (!session || session.deviceId !== deviceId || session.userId !== payload.userId) {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    // Rotate the refresh token so an active user's session slides forward
    // instead of hard-expiring a fixed time after the original login.
    const accessToken = this.tokenService.generateAccessToken(payload.userId, deviceId);
    const newRefreshToken = this.tokenService.generateRefreshToken(payload.userId, deviceId);
    const expiresAt = this.tokenService.getRefreshTokenExpiry();

    await this.sessionRepository.rotateToken(session.id, newRefreshToken, expiresAt);

    return { accessToken, refreshToken: newRefreshToken };
  }

  async logout(userId, deviceId) {
    if (!userId) {
      throw new ValidationError('userId is required');
    }

    await this.sessionRepository.deleteByUserAndDevice(userId, deviceId);
    return { success: true, message: 'Logged out successfully' };
  }

  _createOtpForCurrentMode() {
    if (this.otpMode === 'noop') {
      return DEV_OTP;
    }

    return this._generateOtp();
  }

  _generateOtp() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function normalizeOtpCode(otpCode) {
  return String(otpCode)
    .trim()
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)));
}
