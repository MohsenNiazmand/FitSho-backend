import defaultPrisma from '../../infrastructure/database/prisma.js';
import { ConflictError, NotFoundError, ValidationError } from '../../domain/errors/AppError.js';

export const ALLOWED_EXERCISE_LEVELS = ['beginner', 'intermediate', 'advanced'];

function validateLevels(levels) {
  if (levels === undefined || levels === null) return;
  if (!Array.isArray(levels)) {
    throw new ValidationError('Exercise levels must be an array');
  }
  for (const lvl of levels) {
    if (!ALLOWED_EXERCISE_LEVELS.includes(lvl)) {
      throw new ValidationError(`Invalid exercise level: ${lvl}`);
    }
  }
}

export class AdminExerciseService {
  constructor(prisma = defaultPrisma) {
    this.prisma = prisma;
  }

  async listExercises({ page = 1, limit = 20, search = '', category = '', primaryMuscle = '', isActive, discipline = '', equipment = '', location = '' } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const AND = [];

    if (search && search.trim()) {
      const term = search.trim();
      AND.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { key: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    if (category) {
      if (category === 'corrective') {
        AND.push({
          OR: [
            { category: 'corrective' },
            { disciplines: { has: 'corrective' } },
          ],
        });
      } else {
        AND.push({ category });
      }
    }

    if (discipline) {
      AND.push({ disciplines: { has: discipline } });
    }

    if (primaryMuscle) {
      AND.push({ primaryMuscle });
    }

    if (equipment) {
      AND.push({ equipment: { has: equipment } });
    }

    if (location) {
      AND.push({ locations: { has: location } });
    }

    if (isActive !== undefined && isActive !== '') {
      AND.push({ isActive: isActive === true || isActive === 'true' });
    }

    const where = AND.length > 0 ? { AND } : {};

    const [total, exercises] = await Promise.all([
      this.prisma.exercise.count({ where }),
      this.prisma.exercise.findMany({
        where,
        skip,
        take: limitNum,
        orderBy: { name: 'asc' },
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
      exercises,
      pagination,
      data: {
        exercises,
        pagination,
      },
    };
  }

  async getExerciseById(id) {
    const exercise = await this.prisma.exercise.findUnique({
      where: { id },
    });

    if (!exercise) {
      throw new NotFoundError('Exercise not found');
    }

    return {
      success: true,
      exercise,
      data: exercise,
    };
  }

  async createExercise(data) {
    const { key, name, category, pattern, primaryMuscle } = data;

    if (!key || !key.trim()) {
      throw new ValidationError('Exercise key is required');
    }
    if (!name || !name.trim()) {
      throw new ValidationError('Exercise name is required');
    }
    if (!category || !category.trim()) {
      throw new ValidationError('Exercise category is required');
    }
    if (!pattern || !pattern.trim()) {
      throw new ValidationError('Exercise pattern is required');
    }
    if (!primaryMuscle || !primaryMuscle.trim()) {
      throw new ValidationError('Exercise primaryMuscle is required');
    }

    const normalizedKey = key.trim().toLowerCase();

    const existing = await this.prisma.exercise.findUnique({
      where: { key: normalizedKey },
    });

    if (existing) {
      throw new ConflictError(`Exercise with key '${normalizedKey}' already exists`);
    }

    validateLevels(data.levels);

    const exercise = await this.prisma.exercise.create({
      data: {
        key: normalizedKey,
        name: name.trim(),
        category: category.trim(),
        pattern: pattern.trim(),
        primaryMuscle: primaryMuscle.trim(),
        secondaryMuscles: Array.isArray(data.secondaryMuscles) ? data.secondaryMuscles : [],
        equipment: Array.isArray(data.equipment) ? data.equipment : [],
        locations: Array.isArray(data.locations) ? data.locations : [],
        levels: Array.isArray(data.levels) ? data.levels : [],
        disciplines: Array.isArray(data.disciplines) ? data.disciplines : [],
        contraindications: Array.isArray(data.contraindications) ? data.contraindications : [],
        cue: data.cue || null,
        gifUrl: data.gifUrl || null,
        videoUrl: data.videoUrl || null,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
        isCustomized: data.isCustomized !== undefined ? Boolean(data.isCustomized) : true,
      },
    });

    return {
      success: true,
      exercise,
      data: exercise,
    };
  }

  async updateExercise(id, data) {
    const existing = await this.prisma.exercise.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundError('Exercise not found');
    }

    if (data.key && data.key.trim().toLowerCase() !== existing.key) {
      const keyConflict = await this.prisma.exercise.findUnique({
        where: { key: data.key.trim().toLowerCase() },
      });
      if (keyConflict) {
        throw new ConflictError(`Exercise with key '${data.key}' already exists`);
      }
    }

    const updatePayload = {};
    if (data.key !== undefined) updatePayload.key = data.key.trim().toLowerCase();
    if (data.name !== undefined) updatePayload.name = data.name.trim();
    if (data.category !== undefined) updatePayload.category = data.category.trim();
    if (data.pattern !== undefined) updatePayload.pattern = data.pattern.trim();
    if (data.primaryMuscle !== undefined) updatePayload.primaryMuscle = data.primaryMuscle.trim();
    if (data.secondaryMuscles !== undefined) updatePayload.secondaryMuscles = data.secondaryMuscles;
    if (data.equipment !== undefined) updatePayload.equipment = data.equipment;
    if (data.locations !== undefined) updatePayload.locations = data.locations;
    if (data.levels !== undefined) {
      validateLevels(data.levels);
      updatePayload.levels = data.levels;
    }
    if (data.disciplines !== undefined) updatePayload.disciplines = data.disciplines;
    if (data.contraindications !== undefined) updatePayload.contraindications = data.contraindications;
    if (data.cue !== undefined) updatePayload.cue = data.cue;
    if (data.gifUrl !== undefined) updatePayload.gifUrl = data.gifUrl;
    if (data.videoUrl !== undefined) updatePayload.videoUrl = data.videoUrl;
    if (data.isActive !== undefined) updatePayload.isActive = Boolean(data.isActive);
    if (data.isCustomized !== undefined) {
      updatePayload.isCustomized = Boolean(data.isCustomized);
    } else {
      updatePayload.isCustomized = true;
    }

    const exercise = await this.prisma.exercise.update({
      where: { id },
      data: updatePayload,
    });

    return {
      success: true,
      exercise,
      data: exercise,
    };
  }
}
