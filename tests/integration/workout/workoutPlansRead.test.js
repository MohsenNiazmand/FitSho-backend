import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import redisClient from '../../../src/infrastructure/redis/client.js';

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09129990004';
const TEST_DEVICE_ID = 'dd0e8400-e29b-41d4-a716-446655440004';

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
      summary: 'تست برنامه هفنگی',
      notes: { progression: 'پویا', safety: [] },
      sessions: [],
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

describe('Workout Plans Read, History, and Delete Integration Tests', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  });

  describe('GET /api/v1/workout-plans', () => {
    it('should return 401 when unauthenticated', async () => {
      const response = await request(app).get('/api/v1/workout-plans');
      expect(response.status).toBe(401);
    });

    it('should return 404 when active workout plan does not exist', async () => {
      const token = await getAccessToken();

      const response = await request(app)
        .get('/api/v1/workout-plans')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(404);
      expect(response.body.message).toMatch(/Active workout plan not found/i);
    });

    it('should return active workout plan and limits when found', async () => {
      const token = await getAccessToken();
      const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });

      await createProfilesAndPlan(user.id);

      const response = await request(app)
        .get('/api/v1/workout-plans')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.status).toBe('active');
      expect(response.body.data).toHaveProperty('remaining_full_generations');
      expect(response.body.data).toHaveProperty('remaining_exercise_swaps');
    });
  });

  describe('GET /api/v1/workout-plans/history', () => {
    it('should return paginated history of workout plans', async () => {
      const token = await getAccessToken();

      const response = await request(app)
        .get('/api/v1/workout-plans/history?page=1&limit=10')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data.items)).toBe(true);
      expect(response.body.data.pagination).toHaveProperty('total');
    });
  });

  describe('DELETE /api/v1/workout-plans/:id', () => {
    it('should return 404 for non-existent plan ID', async () => {
      const token = await getAccessToken();

      const response = await request(app)
        .delete('/api/v1/workout-plans/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(404);
    });

    it('should delete active workout plan successfully', async () => {
      const token = await getAccessToken();
      const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
      const plan = await prisma.workoutPlan.findFirst({ where: { userId: user.id } });

      const response = await request(app)
        .delete(`/api/v1/workout-plans/${plan.id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const checkDeleted = await prisma.workoutPlan.findUnique({ where: { id: plan.id } });
      expect(checkDeleted).toBeNull();
    });
  });
});
