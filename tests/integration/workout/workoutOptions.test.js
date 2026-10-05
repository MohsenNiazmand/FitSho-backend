import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import redisClient from '../../../src/infrastructure/redis/client.js';

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09129990001';
const TEST_DEVICE_ID = 'dd0e8400-e29b-41d4-a716-446655440001';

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
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}`);
}

describe('GET /api/v1/workout-profile/options', () => {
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

  it('should return 401 Unauthorized when request lacks auth token', async () => {
    const response = await request(app).get('/api/v1/workout-profile/options');
    expect(response.status).toBe(401);
  });

  it('should return 200 with workout options data when authenticated', async () => {
    const token = await getAccessToken();

    const response = await request(app)
      .get('/api/v1/workout-profile/options')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    const data = response.body.data;
    expect(Array.isArray(data.disciplines)).toBe(true);
    expect(Array.isArray(data.styles)).toBe(true);
    expect(Array.isArray(data.goals)).toBe(true);
    expect(Array.isArray(data.levels)).toBe(true);
    expect(Array.isArray(data.sessionMinutes)).toBe(true);
    expect(Array.isArray(data.locations)).toBe(true);
    expect(Array.isArray(data.equipment)).toBe(true);
    expect(Array.isArray(data.injuries)).toBe(true);
    expect(data.maxDisciplines).toBe(2);
    expect(data.minDaysPerWeek).toBe(2);
    expect(data.maxDaysPerWeek).toBe(6);

    // Revision 2: separate injuryAreas and medicalConditions
    expect(Array.isArray(data.injuryAreas)).toBe(true);
    expect(Array.isArray(data.medicalConditions)).toBe(true);
    expect(data.injuryAreas.length).toBeGreaterThan(0);
    expect(data.medicalConditions.length).toBeGreaterThan(0);

    // Revision 2: session minute bounds
    expect(data.minSessionMinutes).toBe(10);
    expect(data.maxSessionMinutes).toBe(180);

    // Revision 2 & Phase B13: levels has exactly 3 items and description field
    expect(data.levels).toHaveLength(3);
    const levelIds = data.levels.map((l) => l.id);
    expect(levelIds).toEqual(['beginner', 'intermediate', 'advanced']);
    expect(levelIds).not.toContain('elite');
    data.levels.forEach((lvl) => {
      expect(typeof lvl.description).toBe('string');
      expect(lvl.description.length).toBeGreaterThan(0);
    });

    // Phase B12: styles expose recommendedDays satisfying minDays <= recommendedDays <= maxDays
    data.styles.forEach((style) => {
      expect(style).toHaveProperty('recommendedDays');
      expect(Number.isInteger(style.recommendedDays)).toBe(true);
      expect(style.recommendedDays).toBeGreaterThanOrEqual(style.minDays);
      expect(style.recommendedDays).toBeLessThanOrEqual(style.maxDays);
    });
  });
});
