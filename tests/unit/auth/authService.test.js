import { jest } from '@jest/globals';
import { ExternalServiceError, ValidationError } from '../../../src/domain/errors/AppError.js';
import { AuthService } from '../../../src/application/auth/AuthService.js';

function makeAuthService({
  smsSender = { sendVerificationCode: jest.fn().mockResolvedValue(undefined) },
  otpMode = 'noop',
  allowDevOtpBypass = false,
} = {}) {
  const otpRepository = {
    save: jest.fn().mockResolvedValue(undefined),
    get: jest.fn(),
    delete: jest.fn(),
  };
  const userRepository = {
    findByMobile: jest.fn(),
    create: jest.fn(),
  };
  const sessionRepository = {
    deleteByUserId: jest.fn(),
    create: jest.fn(),
    findByToken: jest.fn(),
    deleteByUserAndDevice: jest.fn(),
  };
  const tokenService = {
    generateAccessToken: jest.fn(),
    generateRefreshToken: jest.fn(),
    getRefreshTokenExpiry: jest.fn(),
    verifyRefreshToken: jest.fn(),
  };

  const authService = new AuthService(
    otpRepository,
    userRepository,
    sessionRepository,
    tokenService,
    smsSender,
    { otpMode, allowDevOtpBypass }
  );

  return { authService, otpRepository, userRepository, sessionRepository, tokenService, smsSender };
}

describe('AuthService requestOtp with sms.ir', () => {
  it('stores dev OTP and skips sms sender in noop mode', async () => {
    const { authService, otpRepository, smsSender } = makeAuthService({ otpMode: 'noop' });

    const result = await authService.requestOtp('09123456789', 'device-1');

    expect(result).toEqual({ success: true, message: 'OTP sent successfully' });
    expect(smsSender.sendVerificationCode).not.toHaveBeenCalled();
    expect(otpRepository.save).toHaveBeenCalledWith('09123456789', '123456', 'device-1');
  });

  it('generates OTP, sends sms, then stores OTP in sandbox mode', async () => {
    const smsSender = { sendVerificationCode: jest.fn().mockResolvedValue(undefined) };
    const { authService, otpRepository } = makeAuthService({ smsSender, otpMode: 'sandbox' });

    const result = await authService.requestOtp('09123456789', 'device-1');

    expect(result.success).toBe(true);
    expect(smsSender.sendVerificationCode).toHaveBeenCalledWith({
      mobileNumber: '09123456789',
      code: expect.stringMatching(/^\d{6}$/),
    });

    const savedOtp = otpRepository.save.mock.calls[0][1];
    expect(savedOtp).toMatch(/^\d{6}$/);
    expect(savedOtp).toBe(smsSender.sendVerificationCode.mock.calls[0][0].code);
  });

  it('does not store OTP when sms delivery fails', async () => {
    const smsSender = {
      sendVerificationCode: jest.fn().mockRejectedValue(new ExternalServiceError('SMS failed')),
    };
    const { authService, otpRepository } = makeAuthService({ smsSender, otpMode: 'production' });

    await expect(authService.requestOtp('09123456789', 'device-1')).rejects.toThrow(
      ExternalServiceError
    );
    expect(otpRepository.save).not.toHaveBeenCalled();
  });

  it('throws ValidationError for invalid mobile number', async () => {
    const { authService } = makeAuthService();

    await expect(authService.requestOtp('12345', 'device-1')).rejects.toThrow(ValidationError);
  });
});

describe('AuthService verifyOtp', () => {
  it('accepts otpCode sent as a JSON number', async () => {
    const { authService, otpRepository, userRepository, sessionRepository, tokenService } =
      makeAuthService();

    otpRepository.get.mockResolvedValue({ otp: '482913', deviceId: 'device-1' });
    userRepository.findByMobile.mockResolvedValue({ id: 'user-1', mobile: '09123456789' });
    tokenService.generateAccessToken.mockReturnValue('access');
    tokenService.generateRefreshToken.mockReturnValue('refresh');
    tokenService.getRefreshTokenExpiry.mockReturnValue(new Date());

    const result = await authService.verifyOtp('09123456789', 482913, 'device-1');

    expect(result.accessToken).toBe('access');
    expect(otpRepository.delete).toHaveBeenCalledWith('09123456789');
  });

  it('accepts otpCode with Persian digits', async () => {
    const { authService, otpRepository, userRepository, sessionRepository, tokenService } =
      makeAuthService();

    otpRepository.get.mockResolvedValue({ otp: '482913', deviceId: 'device-1' });
    userRepository.findByMobile.mockResolvedValue({ id: 'user-1', mobile: '09123456789' });
    tokenService.generateAccessToken.mockReturnValue('access');
    tokenService.generateRefreshToken.mockReturnValue('refresh');
    tokenService.getRefreshTokenExpiry.mockReturnValue(new Date());

    const result = await authService.verifyOtp('09123456789', '۴۸۲۹۱۳', 'device-1');

    expect(result.accessToken).toBe('access');
  });

  it('throws InvalidOtpError when otpCode does not match', async () => {
    const { authService, otpRepository } = makeAuthService();

    otpRepository.get.mockResolvedValue({ otp: '482913', deviceId: 'device-1' });

    await expect(authService.verifyOtp('09123456789', '000000', 'device-1')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_OTP',
    });
  });

  it('throws OtpExpiredError when otp is missing in redis', async () => {
    const { authService, otpRepository } = makeAuthService();

    otpRepository.get.mockResolvedValue(null);

    await expect(authService.verifyOtp('09123456789', '123456', 'device-1')).rejects.toMatchObject({
      statusCode: 400,
      code: 'OTP_EXPIRED',
    });
  });

  it('accepts dev bypass code 123456 in development even when stored otp differs', async () => {
    const { authService, otpRepository, userRepository, tokenService } = makeAuthService({
      otpMode: 'sandbox',
      allowDevOtpBypass: true,
    });

    otpRepository.get.mockResolvedValue({ otp: '482913', deviceId: 'device-1' });
    userRepository.findByMobile.mockResolvedValue({ id: 'user-1', mobile: '09123456789' });
    tokenService.generateAccessToken.mockReturnValue('access');
    tokenService.generateRefreshToken.mockReturnValue('refresh');
    tokenService.getRefreshTokenExpiry.mockReturnValue(new Date());

    const result = await authService.verifyOtp('09123456789', '123456', 'device-1');

    expect(result.accessToken).toBe('access');
  });

  it('rejects dev bypass code 123456 in production mode', async () => {
    const { authService, otpRepository } = makeAuthService({
      otpMode: 'production',
      allowDevOtpBypass: false,
    });

    otpRepository.get.mockResolvedValue({ otp: '482913', deviceId: 'device-1' });

    await expect(authService.verifyOtp('09123456789', '123456', 'device-1')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_OTP',
    });
  });
});
