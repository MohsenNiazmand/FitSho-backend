import { OtpRepository } from '../../../infrastructure/redis/OtpRepository.js';
import { UserRepository } from '../../../infrastructure/database/UserRepository.js';
import { SessionRepository } from '../../../infrastructure/database/SessionRepository.js';
import { TokenService } from '../../../infrastructure/auth/TokenService.js';
import { AuthService } from '../../../application/auth/AuthService.js';
import { UpdateProfileUseCase } from '../../../application/user/UpdateProfileUseCase.js';
import { DeleteAccountUseCase } from '../../../application/user/DeleteAccountUseCase.js';
import { UsageQuotaRepository } from '../../../infrastructure/database/UsageQuotaRepository.js';
import { DietProfileOptionsService } from '../../../application/dietProfile/DietProfileOptionsService.js';
import { createSmsSender } from '../../../infrastructure/sms/smsSenderFactory.js';
import { getOtpModeFromSmsConfig } from '../../../infrastructure/sms/smsConfig.js';

const userRepository = new UserRepository();
const usageQuotaRepository = new UsageQuotaRepository();

const authService = new AuthService(
  new OtpRepository(),
  userRepository,
  new SessionRepository(),
  new TokenService(),
  createSmsSender(),
  { otpMode: getOtpModeFromSmsConfig() }
);

const updateProfileUseCase = new UpdateProfileUseCase(userRepository);
const deleteAccountUseCase = new DeleteAccountUseCase(userRepository, usageQuotaRepository);
const dietProfileOptionsService = new DietProfileOptionsService();

export async function requestOtp(req, res, next) {
  try {
    const { mobileNumber, deviceId } = req.body;
    const result = await authService.requestOtp(mobileNumber, deviceId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function verifyOtp(req, res, next) {
  try {
    const { mobileNumber, otpCode, deviceId } = req.body;
    const result = await authService.verifyOtp(mobileNumber, otpCode, deviceId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function me(req, res, next) {
  try {
    res.status(200).json({
      success: true,
      data: {
        id: req.user.id,
        mobileNumber: req.user.mobileNumber,
        name: req.user.name,
        dietProfileOptions: dietProfileOptionsService.getOptionsForUser(req.user),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const result = await updateProfileUseCase.execute(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function deleteAccount(req, res, next) {
  try {
    const result = await deleteAccountUseCase.execute(req.user.id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const { refreshToken, deviceId } = req.body;
    const result = await authService.refreshAccessToken(refreshToken, deviceId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const result = await authService.logout(req.user.id, req.user.deviceId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
