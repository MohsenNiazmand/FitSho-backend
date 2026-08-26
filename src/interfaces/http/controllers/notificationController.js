import { FcmTokenRepository } from '../../../infrastructure/database/FcmTokenRepository.js';
import {
  RegisterFcmTokenUseCase,
  UnregisterFcmTokenUseCase,
} from '../../../application/notifications/RegisterFcmTokenUseCase.js';

const fcmTokenRepository = new FcmTokenRepository();
const registerFcmTokenUseCase = new RegisterFcmTokenUseCase(fcmTokenRepository);
const unregisterFcmTokenUseCase = new UnregisterFcmTokenUseCase(fcmTokenRepository);

export async function registerFcmToken(req, res, next) {
  try {
    const result = await registerFcmTokenUseCase.execute(req.user.id, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function unregisterFcmToken(req, res, next) {
  try {
    const result = await unregisterFcmTokenUseCase.execute(req.user.id, req.params.token);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
