import prisma from '../database/prisma.js';

const OTP_TTL_SECONDS = 300;

export class OtpRepository {
  async save(mobileNumber, otp, deviceId) {
    const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000);

    await prisma.otp.upsert({
      where: { mobile: mobileNumber },
      update: {
        code: otp,
        deviceId,
        expiresAt,
        createdAt: new Date(),
      },
      create: {
        mobile: mobileNumber,
        code: otp,
        deviceId,
        expiresAt,
      },
    });
  }

  async get(mobileNumber) {
    const entry = await prisma.otp.findUnique({
      where: { mobile: mobileNumber },
    });

    if (!entry || entry.expiresAt < new Date()) {
      return null;
    }

    return {
      otp: entry.code,
      deviceId: entry.deviceId,
    };
  }

  async delete(mobileNumber) {
    try {
      await prisma.otp.delete({
        where: { mobile: mobileNumber },
      });
    } catch (error) {
      // Ignore if not found
    }
  }
}
