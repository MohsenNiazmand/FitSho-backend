import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import redisClient from '../../../src/infrastructure/redis/client.js';
import { DEFAULT_MEAL_SLOTS } from '../../../src/application/dietProfile/dietProfileOptionsConfig.js';

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09124567890';
const TEST_DEVICE_ID = 'cc0e8400-e29b-41d4-a716-446655440007';

const validProfileBody = {
  age: 28,
  heightCm: 170,
  weightKg: 72,
  gender: 'female',
  job: 'طراح',
  goal: 'fitness',
  goalNotes: 'تناسب اندام',
  activityLevel: 'active',
  doesExercise: true,
  exerciseType: 'یوگا',
  exerciseDaysPerWeek: 4,
  dietaryPreferences: ['vegetarian'],
  allergiesNotes: 'بدون حساسیت',
};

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

async function cleanupTestData() {
  const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
  if (user) {
    await prisma.dietProfile.deleteMany({ where: { userId: user.id } });
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}`);
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}:device`);
}

describe('Diet profile API', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  });

  beforeEach(async () => {
    await cleanupTestData();
  });

  it('returns 401 when no access token is provided', async () => {
    const response = await request(app).get('/api/v1/diet-profile');

    expect(response.status).toBe(401);
  });

  it('returns 404 when diet profile does not exist', async () => {
    const accessToken = await getAccessToken();

    const response = await request(app)
      .get('/api/v1/diet-profile')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(404);
    expect(response.body.message).toBe('Diet profile not found');
  });

  it('creates and returns a diet profile via PUT', async () => {
    const accessToken = await getAccessToken();

    const response = await request(app)
      .put('/api/v1/diet-profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(validProfileBody);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      age: 28,
      heightCm: 170,
      weightKg: 72,
      gender: 'female',
      goal: 'fitness',
      doesExercise: true,
      exerciseType: 'یوگا',
      exerciseDaysPerWeek: 4,
      dietaryPreferences: ['vegetarian'],
      mealSlots: DEFAULT_MEAL_SLOTS,
    });

    const getResponse = await request(app)
      .get('/api/v1/diet-profile')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(getResponse.status).toBe(200);
    expect(getResponse.body.data.goal).toBe('fitness');
  });

  it('returns diet profile options', async () => {
    const accessToken = await getAccessToken();

    const response = await request(app)
      .get('/api/v1/diet-profile/options')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      genders: expect.any(Array),
      goals: expect.any(Array),
      activityLevels: expect.any(Array),
      dietaryPreferences: expect.any(Array),
    });
  });

  it('returns 400 for invalid profile data', async () => {
    const accessToken = await getAccessToken();

    const response = await request(app)
      .put('/api/v1/diet-profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ ...validProfileBody, age: 200 });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });
});
