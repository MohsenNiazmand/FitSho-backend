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
const { DEFAULT_MEAL_SLOTS } = await import(
  '../../../src/application/dietProfile/dietProfileOptionsConfig.js'
);

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09124445566';
const TEST_DEVICE_ID = 'dd0e8400-e29b-41d4-a716-446655440008';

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
    await prisma.dietPlan.deleteMany({ where: { userId: user.id } });
    await prisma.dietProfile.deleteMany({ where: { userId: user.id } });
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}`);
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}:device`);
}

describe('Diet plans API', () => {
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

  it('returns 400 when generating without a diet profile', async () => {
    const accessToken = await getAccessToken();

    const response = await request(app)
      .post('/api/v1/diet-plans/generate')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toContain('diet profile');
  });

  it('generates and returns an active weekly diet plan', async () => {
    const accessToken = await getAccessToken();

    await request(app)
      .put('/api/v1/diet-profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(profileBody);

    const response = await request(app)
      .post('/api/v1/diet-plans/generate')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      id: expect.any(String),
      status: 'active',
      dailyCalorieTarget: 2000,
      days: expect.any(Array),
    });
    expect(response.body.data.days).toHaveLength(7);
    expect(mockGenerate).toHaveBeenCalledTimes(1);

    const activeResponse = await request(app)
      .get('/api/v1/diet-plans')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(activeResponse.status).toBe(200);
    expect(activeResponse.body.data.id).toBe(response.body.data.id);

    const historyResponse = await request(app)
      .get('/api/v1/diet-plans/history')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(historyResponse.status).toBe(200);
    expect(historyResponse.body.data.items.length).toBeGreaterThanOrEqual(1);
  });

  it('archives previous plan when generating a new one', async () => {
    const accessToken = await getAccessToken();

    await request(app)
      .put('/api/v1/diet-profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(profileBody);

    const first = await request(app)
      .post('/api/v1/diet-plans/generate')
      .set('Authorization', `Bearer ${accessToken}`);

    const second = await request(app)
      .post('/api/v1/diet-plans/generate')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(second.body.data.id).not.toBe(first.body.data.id);

    const historyResponse = await request(app)
      .get('/api/v1/diet-plans/history?page=1&limit=10')
      .set('Authorization', `Bearer ${accessToken}`);

    const statuses = historyResponse.body.data.items.map((item) => item.status);
    expect(statuses).toContain('archived');
    expect(statuses).toContain('active');
  });
});
