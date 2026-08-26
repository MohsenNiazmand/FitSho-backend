import { IFcmTokenRepository } from '../../application/notifications/IFcmTokenRepository.js';
import prisma from './prisma.js';

export class FcmTokenRepository extends IFcmTokenRepository {
  async upsert(userId, data) {
    return prisma.fcmToken.upsert({
      where: { token: data.token },
      create: {
        userId,
        token: data.token,
        deviceId: data.deviceId,
        platform: data.platform,
      },
      update: {
        userId,
        deviceId: data.deviceId,
        platform: data.platform,
      },
    });
  }

  async deleteByUserAndToken(userId, token) {
    return prisma.fcmToken.deleteMany({
      where: { userId, token },
    });
  }

  async listByUserId(userId) {
    return prisma.fcmToken.findMany({ where: { userId } });
  }
}
