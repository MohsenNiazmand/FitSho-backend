import { AdminAuthService } from '../../../../application/admin/AdminAuthService.js';
import { UserRepository } from '../../../../infrastructure/database/UserRepository.js';
import { SessionRepository } from '../../../../infrastructure/database/SessionRepository.js';
import { TokenService } from '../../../../infrastructure/auth/TokenService.js';

const userRepository = new UserRepository();
const sessionRepository = new SessionRepository();
const tokenService = new TokenService();

const adminAuthService = new AdminAuthService(
  userRepository,
  sessionRepository,
  tokenService
);

export async function adminLogin(req, res, next) {
  try {
    const { username, mobile, identifier, password, deviceId } = req.body;
    const result = await adminAuthService.login({
      username: username || identifier,
      mobile,
      password,
      deviceId,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
