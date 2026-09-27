import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import redisClient from '../../../src/infrastructure/redis/client.js';

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09129990003';
const TEST_DEVICE_ID = 'dd0e8400-e29b-41d4-a716-446655440003';

async function getAccessToken() {
  await request(app)
    .post('/api/v1/auth/otp/request')
    .send({ mobileNumber: TEST_MOBILE, deviceId: TEST_DEVICE_ID });

  const verifyResponse = await request(app)
    .post('/api/v1/auth/otp/verify')
    .send({
      mobileNumber: TEST_MOBILE,
      otpCode: '123456',
      deviceId: TEST_DEVICE_ID,
    });

  return verifyResponse.body.accessToken;
}

async function createProfiles(userId, { painLevel = 0, injuryAreas = [], medicalConditions = [] } = {}) {
  await prisma.dietProfile.create({
    data: {
      userId,
      age: 28,
      heightCm: 175,
      weightKg: 75,
      gender: 'male',
      goal: 'fitness',
      activityLevel: 'moderate',
    },
  });

  return prisma.workoutProfile.create({
    data: {
      userId,
      disciplines: ['bodybuilding'],
      styles: { bodybuilding: 'full_body' },
      primaryGoal: 'muscle_gain',
      level: 'beginner',
      daysPerWeek: 3,
      sessionMinutes: 60,
      location: 'gym',
      equipment: ['dumbbell', 'bench'],
      injuryAreas,
      medicalConditions,
      painLevel,
    },
  });
}

async function cleanupTestData() {
  const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
  if (user) {
    await prisma.workoutPlan.deleteMany({ where: { userId: user.id } });
    await prisma.workoutProfile.deleteMany({ where: { userId: user.id } });
    await prisma.dietProfile.deleteMany({ where: { userId: user.id } });
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}`);
}

async function seedTestExercises() {
  const count = await prisma.exercise.count();
  if (count === 0) {
    const { EXERCISE_CATALOG } = await import('../../../src/application/workout/exerciseCatalog.js');
    for (const item of EXERCISE_CATALOG.slice(0, 50)) { // Seed a subset for speed
      await prisma.exercise.create({
        data: {
          key: item.id,
          name: item.name,
          category: item.category,
          pattern: item.pattern,
          primaryMuscle: item.primaryMuscle,
          secondaryMuscles: item.secondaryMuscles || [],
          equipment: item.equipment || [],
          locations: item.locations || [],
          levels: item.levels || [],
          disciplines: item.disciplines || [],
          contraindications: item.contraindications || [],
          isActive: true,
        },
      });
    }
  }
}

describe('POST /api/v1/workout-plans/generate Integration Tests', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
    await cleanupTestData();
    await seedTestExercises();
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  });

  it('should return 401 when unauthenticated', async () => {
    const response = await request(app).post('/api/v1/workout-plans/generate');
    expect(response.status).toBe(401);
  });

  it('should return 400 when WorkoutProfile is missing', async () => {
    const token = await getAccessToken();

    const response = await request(app)
      .post('/api/v1/workout-plans/generate')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/Complete your diet profile first/);
  });

  it('should return 422 MEDICAL_REFERRAL_REQUIRED when painLevel >= 7', async () => {
    const token = await getAccessToken();
    const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });

    await createProfiles(user.id, { painLevel: 8, injuryAreas: ['low_back_disc'] });

    const response = await request(app)
      .post('/api/v1/workout-plans/generate')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('MEDICAL_REFERRAL_REQUIRED');
  });
});
