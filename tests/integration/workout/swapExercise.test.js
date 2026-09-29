import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import redisClient from '../../../src/infrastructure/redis/client.js';

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09129990005';
const TEST_DEVICE_ID = 'dd0e8400-e29b-41d4-a716-446655440005';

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

async function createProfilesAndPlan(userId) {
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

  await prisma.workoutProfile.create({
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
      injuryAreas: [],
      medicalConditions: [],
    },
  });

  return prisma.workoutPlan.create({
    data: {
      userId,
      status: 'active',
      profileSnapshot: {},
      summary: 'برنامه برای تعویض',
      notes: { progression: 'پویا', safety: [] },
      sessions: [
        {
          sessionId: 'session_1',
          sessionNumber: 1,
          warmup: [],
          main: [
            {
              itemId: 'item_101',
              exerciseId: 'dumbbell_bench_press',
              name: 'پرس سینه دمبل',
              sets: 3,
              reps: '8-10',
              durationSec: null,
              restSec: 90,
              rpe: 8,
              notes: 'تمرکز روی کنترل',
            },
          ],
          cooldown: [],
        },
      ],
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
  await prisma.exercise.upsert({
    where: { key: 'dumbbell_bench_press' },
    update: { isActive: true },
    create: {
      key: 'dumbbell_bench_press',
      name: 'پرس سینه دمبل',
      category: 'strength',
      pattern: 'horizontal_push',
      primaryMuscle: 'chest',
      equipment: ['dumbbell'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['bodybuilding', 'fitness'],
      contraindications: [],
      isActive: true,
    },
  });

  await prisma.exercise.upsert({
    where: { key: 'incline_dumbbell_press' },
    update: { isActive: true },
    create: {
      key: 'incline_dumbbell_press',
      name: 'پرس بالا سینه دمبل',
      category: 'strength',
      pattern: 'horizontal_push',
      primaryMuscle: 'chest',
      equipment: ['dumbbell'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['bodybuilding', 'fitness'],
      contraindications: [],
      isActive: true,
    },
  });
}

describe('POST /api/v1/workout-plans/:id/swap-exercise Integration Tests', () => {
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
    const response = await request(app).post(
      '/api/v1/workout-plans/00000000-0000-0000-0000-000000000000/swap-exercise'
    );
    expect(response.status).toBe(401);
  });

  it('should return 200 and swapped exercise item when valid request is sent', async () => {
    const token = await getAccessToken();
    const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });

    const plan = await createProfilesAndPlan(user.id);

    const response = await request(app)
      .post(`/api/v1/workout-plans/${plan.id}/swap-exercise`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        sessionId: 'session_1',
        itemId: 'item_101',
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toHaveProperty('item');
    expect(response.body.data.item.exerciseId).not.toBe('dumbbell_bench_press');
    expect(response.body.data).toHaveProperty('remaining_exercise_swaps');
  });
});
