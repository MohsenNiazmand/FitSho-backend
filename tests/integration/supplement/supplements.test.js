import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import redisClient from '../../../src/infrastructure/redis/client.js';

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09121112233';
const TEST_DEVICE_ID = 'aa0e8400-e29b-41d4-a716-446655440011';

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
    await prisma.supplement.deleteMany({ where: { userId: user.id } });
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}`);
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}:device`);
}

describe('Supplements API', () => {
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

  it('creates, lists, updates, and deletes supplements', async () => {
    const accessToken = await getAccessToken();

    const createResponse = await request(app)
      .post('/api/v1/supplements')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'مولتی ویتامین',
        dosageNote: 'یک عدد',
        times: ['08:00', '20:00'],
        linkedMealSlot: 'breakfast',
      });

    expect(createResponse.status).toBe(201);
    const supplementId = createResponse.body.data.id;

    const listResponse = await request(app)
      .get('/api/v1/supplements')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data).toHaveLength(1);

    const updateResponse = await request(app)
      .patch(`/api/v1/supplements/${supplementId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ isActive: false });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.isActive).toBe(false);

    const deleteResponse = await request(app)
      .delete(`/api/v1/supplements/${supplementId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(deleteResponse.status).toBe(200);
    expect(deleteResponse.body.data.success).toBe(true);
  });
});
