import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';

const TEST_MOBILE = '09121234567';
const TEST_DEVICE_ID = '550e8400-e29b-41d4-a716-446655440000';

describe('POST /api/v1/auth/otp/request', () => {
  afterAll(async () => {
    await prisma.otp.deleteMany({ where: { mobile: TEST_MOBILE } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.otp.deleteMany({ where: { mobile: TEST_MOBILE } });
  });

  it('should return success when mobile number and deviceId are valid', async () => {
    const response = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ mobileNumber: TEST_MOBILE, deviceId: TEST_DEVICE_ID });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: 'OTP sent successfully',
    });
  });

  it('should store OTP and deviceId in Database with 5-minute expiration', async () => {
    await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ mobileNumber: TEST_MOBILE, deviceId: TEST_DEVICE_ID });

    const storedOtpEntry = await prisma.otp.findUnique({
      where: { mobile: TEST_MOBILE },
    });

    expect(storedOtpEntry).not.toBeNull();
    expect(storedOtpEntry.code).toBe('123456');
    expect(storedOtpEntry.deviceId).toBe(TEST_DEVICE_ID);
    expect(storedOtpEntry.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(storedOtpEntry.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 300000);
  });

  it('should return 400 when mobile number format is invalid', async () => {
    const response = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ mobileNumber: '12345', deviceId: TEST_DEVICE_ID });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('success', false);
    expect(response.body).toHaveProperty('message');
  });

  it('should return 400 when deviceId is missing', async () => {
    const response = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ mobileNumber: TEST_MOBILE });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('success', false);
    expect(response.body).toHaveProperty('message');
  });
});
