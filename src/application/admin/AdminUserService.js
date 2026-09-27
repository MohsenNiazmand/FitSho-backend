import defaultPrisma from '../../infrastructure/database/prisma.js';
import { NotFoundError } from '../../domain/errors/AppError.js';

export class AdminUserService {
  constructor(prisma = defaultPrisma) {
    this.prisma = prisma;
  }

  async listUsers({ page = 1, limit = 10, search = '' } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const where = {};
    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { mobile: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: limitNum,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          mobile: true,
          name: true,
          role: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              workoutPlans: true,
              dietPlans: true,
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limitNum) || 1;

    const pagination = {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages,
    };

    return {
      success: true,
      users,
      pagination,
      data: {
        users,
        pagination,
      },
    };
  }

  async getUserById(id) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        dietProfile: true,
        workoutProfile: true,
        dietPlans: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        workoutPlans: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        supplements: true,
      },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    const { password, ...safeUser } = user;

    return {
      success: true,
      user: safeUser,
      data: safeUser,
    };
  }
}
