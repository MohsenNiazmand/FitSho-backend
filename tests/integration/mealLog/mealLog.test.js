import { jest } from '@jest/globals';
import { validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

const mockGenerate = jest.fn();

jest.unstable_mockModule('../../../src/infrastructure/ai/dietPlanGeneratorFactory.js', () => ({
  createDietPlanGenerator: jest.fn().mockImplementation(() => ({
    generate: mockGenerate,
  })),
}));

const { default: request } = await import('supertest');
const { default: app } = await import('../../../src/interfaces/http/app.js');
const { default: prisma } = await import('../../../src/infrastructure/database/prisma.js');
const { default: redisClient } = await import('../../../src/infrastructure/redis/client.js');

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09123334455';
const TEST_DEVICE_ID = 'ee0e8400-e29b-41d4-a716-446655440009';

const profileBody = {
  age: 30,
  heightCm: 170,
  weightKg: 70,
  gender: 'male',
  goal: 'weight_loss',
  activityLevel: 'moderate',
  doesExercise: false,
  dietaryPreferences: [],
};

const mealSlotsBody = {
  mealSlots: {
    breakfast: { enabled: true, time: '07:30' },
    morning_snack: { enabled: true, time: '10:30' },
    lunch: { enabled: true, time: '13:30' },
    afternoon_snack: { enabled: false, time: '16:00' },
    dinner: { enabled: true, time: '20:30' },
  },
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
    await prisma.mealLog.deleteMany({ where: { userId: user.id } });
    await prisma.dietPlan.deleteMany({ where: { userId: user.id } });
    await prisma.dietProfile.deleteMany({ where: { userId: user.id } });
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}`);
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}:device`);
}

describe('Meal slots and meal logs API', () => {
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
    mockGenerate.mockReset();
    mockGenerate.mockResolvedValue(validWeeklyPlan);
  });

  it('updates meal slots and logs consumed meal', async () => {
    const accessToken = await getAccessToken();

    await request(app)
      .put('/api/v1/diet-profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(profileBody);

    await request(app)
      .post('/api/v1/diet-plans/generate')
      .set('Authorization', `Bearer ${accessToken}`);

    const slotsResponse = await request(app)
      .put('/api/v1/diet-profile/meal-slots')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(mealSlotsBody);

    expect(slotsResponse.status).toBe(200);
    expect(slotsResponse.body.data.mealSlots.breakfast.time).toBe('07:30');

    const logResponse = await request(app)
      .post('/api/v1/meal-logs')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ slot: 'breakfast', day: 'saturday' });

    expect(logResponse.status).toBe(201);
    expect(logResponse.body.data.mealTitle).toBe('saturday-breakfast');
    expect(logResponse.body.data.day).toBe('saturday');

    const lastResponse = await request(app)
      .get('/api/v1/meal-logs/last')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(lastResponse.status).toBe(200);
    expect(lastResponse.body.data.mealTitle).toBe('saturday-breakfast');

    const todayResponse = await request(app)
      .get('/api/v1/meal-logs/today')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(todayResponse.status).toBe(200);
    expect(todayResponse.body.data).toHaveLength(1);
    expect(todayResponse.body.data[0].mealTitle).toBe('saturday-breakfast');
    expect(todayResponse.body.data[0].day).toBe('saturday');
  });
});
