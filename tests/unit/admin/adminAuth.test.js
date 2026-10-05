import { jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import { AdminAuthService } from '../../../src/application/admin/AdminAuthService.js';
import { requireAdmin } from '../../../src/interfaces/http/middlewares/requireAdmin.js';
import { ForbiddenError, UnauthorizedError, ValidationError } from '../../../src/domain/errors/AppError.js';

describe('AdminAuthService', () => {
  let userRepository;
  let sessionRepository;
  let tokenService;
  let adminAuthService;

  beforeEach(() => {
    userRepository = {
      findByMobile: jest.fn(),
    };
    sessionRepository = {
      deleteByUserAndDevice: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockResolvedValue(undefined),
    };
    tokenService = {
      generateAccessToken: jest.fn().mockReturnValue('mock-access-token'),
      generateRefreshToken: jest.fn().mockReturnValue('mock-refresh-token'),
      getRefreshTokenExpiry: jest.fn().mockReturnValue(new Date('2026-12-31')),
    };
    adminAuthService = new AdminAuthService(userRepository, sessionRepository, tokenService);
  });

  it('throws ValidationError when identifier is missing', async () => {
    await expect(adminAuthService.login({ password: '123' })).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError when password is missing', async () => {
    await expect(adminAuthService.login({ username: 'admin' })).rejects.toThrow(ValidationError);
  });

  it('throws UnauthorizedError when user is not found', async () => {
    userRepository.findByMobile.mockResolvedValue(null);
    await expect(
      adminAuthService.login({ username: 'unknown', password: '123' })
    ).rejects.toThrow(UnauthorizedError);
  });

  it('throws UnauthorizedError when user role is not ADMIN', async () => {
    userRepository.findByMobile.mockResolvedValue({
      id: 'u1',
      mobile: '09121111111',
      role: 'USER',
      password: await bcrypt.hash('secret', 10),
    });
    await expect(
      adminAuthService.login({ username: '09121111111', password: 'secret' })
    ).rejects.toThrow(UnauthorizedError);
  });

  it('throws UnauthorizedError when password does not match', async () => {
    userRepository.findByMobile.mockResolvedValue({
      id: 'u1',
      mobile: 'admin',
      role: 'ADMIN',
      password: await bcrypt.hash('correct-password', 10),
    });
    await expect(
      adminAuthService.login({ username: 'admin', password: 'wrong-password' })
    ).rejects.toThrow(UnauthorizedError);
  });

  it('successfully logs in admin and returns tokens and user info', async () => {
    const hashedPassword = await bcrypt.hash('admin123456', 10);
    userRepository.findByMobile.mockResolvedValue({
      id: 'admin-1',
      name: 'System Admin',
      mobile: 'admin',
      role: 'ADMIN',
      password: hashedPassword,
    });

    const result = await adminAuthService.login({
      username: 'admin',
      password: 'admin123456',
      deviceId: 'web-panel',
    });

    expect(result.success).toBe(true);
    expect(result.accessToken).toBe('mock-access-token');
    expect(result.user).toEqual({
      id: 'admin-1',
      name: 'System Admin',
      mobile: 'admin',
      role: 'ADMIN',
    });
    expect(sessionRepository.deleteByUserAndDevice).toHaveBeenCalledWith('admin-1', 'web-panel');
    expect(sessionRepository.create).toHaveBeenCalledWith({
      userId: 'admin-1',
      refreshToken: 'mock-refresh-token',
      deviceId: 'web-panel',
      expiresAt: expect.any(Date),
    });
  });
});

describe('requireAdmin middleware', () => {
  it('throws UnauthorizedError when req.user is missing', () => {
    const req = {};
    const res = {};
    const next = jest.fn();

    expect(() => requireAdmin(req, res, next)).toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });

  it('throws ForbiddenError when req.user.role is not ADMIN', () => {
    const req = { user: { id: 'u1', role: 'USER' } };
    const res = {};
    const next = jest.fn();

    expect(() => requireAdmin(req, res, next)).toThrow(ForbiddenError);
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next when req.user.role is ADMIN', () => {
    const req = { user: { id: 'u1', role: 'ADMIN' } };
    const res = {};
    const next = jest.fn();

    requireAdmin(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
