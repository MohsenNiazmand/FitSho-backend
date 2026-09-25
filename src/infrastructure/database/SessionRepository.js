import prisma from './prisma.js';

export class SessionRepository {
  async deleteByUserId(userId) {
    return prisma.session.deleteMany({ where: { userId } });
  }

  async create({ userId, refreshToken, deviceId, expiresAt }) {
    return prisma.session.create({
      data: {
        userId,
        token: refreshToken,
        deviceId,
        expiresAt,
      },
    });
  }

  async findActiveSession(userId, deviceId) {
    return prisma.session.findFirst({
      where: {
        userId,
        deviceId,
        expiresAt: {
          gt: new Date(),
        },
      },
    });
  }

  async findByToken(token) {
    return prisma.session.findFirst({
      where: {
        token,
        expiresAt: {
          gt: new Date(),
        },
      },
    });
  }

  async rotateToken(sessionId, token, expiresAt) {
    return prisma.session.update({
      where: { id: sessionId },
      data: { token, expiresAt },
    });
  }

  async deleteByToken(token) {
    return prisma.session.deleteMany({ where: { token } });
  }

  async deleteByUserAndDevice(userId, deviceId) {
    return prisma.session.deleteMany({ where: { userId, deviceId } });
  }
}
