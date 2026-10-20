import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import redisClient from '../../../src/infrastructure/redis/client.js';

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09129990002';
const TEST_DEVICE_ID = 'dd0e8400-e29b-41d4-a716-446655440002';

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

async function createDietProfile(userId) {
  return prisma.dietProfile.create({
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
}

async function cleanupTestData() {
  const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
  if (user) {
    await prisma.workoutProfile.deleteMany({ where: { userId: user.id } });
    await prisma.dietProfile.deleteMany({ where: { userId: user.id } });
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}`);
}

describe('WorkoutProfile API Integration Tests', () => {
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

  describe('GET /api/v1/workout-profile', () => {
    it('should return 401 when unauthenticated', async () => {
      const response = await request(app).get('/api/v1/workout-profile');
      expect(response.status).toBe(401);
    });

    it('should return 404 when workout profile does not exist', async () => {
      const token = await getAccessToken();

      const response = await request(app)
        .get('/api/v1/workout-profile')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('PUT /api/v1/workout-profile', () => {
    const validWorkoutProfilePayload = {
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
      injuryNotes: null,
      painLevel: 0,
    };

    it('should return 400 when DietProfile is missing', async () => {
      const token = await getAccessToken();

      const response = await request(app)
        .put('/api/v1/workout-profile')
        .set('Authorization', `Bearer ${token}`)
        .send(validWorkoutProfilePayload);

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/Complete your diet profile first/);
    });

    it('should create and return workout profile when DietProfile exists', async () => {
      const token = await getAccessToken();
      const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });

      await createDietProfile(user.id);

      const response = await request(app)
        .put('/api/v1/workout-profile')
        .set('Authorization', `Bearer ${token}`)
        .send(validWorkoutProfilePayload);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.disciplines).toEqual(['bodybuilding']);
      expect(response.body.data.primaryGoal).toBe('muscle_gain');
      expect(response.body.data.shouldRegeneratePlan).toBe(false);
    });

    it('should return profile on GET after creation', async () => {
      const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
      const session = await prisma.session.findFirst({ where: { userId: user.id } });

      const response = await request(app)
        .get('/api/v1/workout-profile')
        .set('Authorization', `Bearer ${session.token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.disciplines).toEqual(['bodybuilding']);
    });

    it('should accept PUT with widened day range for bro_split (3 daysPerWeek)', async () => {
      const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
      const session = await prisma.session.findFirst({ where: { userId: user.id } });

      const response = await request(app)
        .put('/api/v1/workout-profile')
        .set('Authorization', `Bearer ${session.token}`)
        .send({
          ...validWorkoutProfilePayload,
          level: 'intermediate',
          styles: { bodybuilding: 'bro_split' },
          daysPerWeek: 3,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.daysPerWeek).toBe(3);
      expect(response.body.data.styles).toEqual({ bodybuilding: 'bro_split' });
    });
  });
});
