import prisma from '../database/prisma.js';

export class UserRepository {
  async findByMobile(mobile) {
    return prisma.user.findUnique({ where: { mobile } });
  }

  async findById(id) {
    return prisma.user.findUnique({ where: { id } });
  }

  async findByIdWithDietProfile(id) {
    return prisma.user.findUnique({
      where: { id },
      include: { dietProfile: true },
    });
  }

  async findByIdWithProfiles(id) {
    return prisma.user.findUnique({
      where: { id },
      include: { dietProfile: true, workoutProfile: true },
    });
  }

  async create(mobile) {
    return prisma.user.create({ data: { mobile } });
  }

  async updateName(id, name) {
    return prisma.user.update({
      where: { id },
      data: { name },
    });
  }

  async deleteById(id, tx = prisma) {
    const client = tx ?? prisma;
    return client.user.delete({ where: { id } });
  }
}
