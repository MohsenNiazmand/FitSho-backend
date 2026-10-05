import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import { TokenService } from '../../../src/infrastructure/auth/TokenService.js';
import { SessionRepository } from '../../../src/infrastructure/database/SessionRepository.js';

const TEST_ADMIN_MOBILE = '09129990003';
const TEST_USER_MOBILE = '09129990004';
const DEVICE_ID = 'test-dashboard-device';

describe('Admin Dashboard Stats Integration Tests', () => {
  let adminToken;
  let regularUserToken;
  const tokenService = new TokenService();
  const sessionRepository = new SessionRepository();

  beforeAll(async () => {
    const password = await bcrypt.hash('password123', 10);

    // Clean up if existing
    await prisma.session.deleteMany({
      where: { user: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } } },
    });
    await prisma.user.deleteMany({
      where: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } },
    });

    const admin = await prisma.user.create({
      data: {
        mobile: TEST_ADMIN_MOBILE,
        name: 'Dashboard Admin',
        role: 'ADMIN',
        password,
      },
    });

    const user = await prisma.user.create({
      data: {
        mobile: TEST_USER_MOBILE,
        name: 'Dashboard User',
        role: 'USER',
        password,
      },
    });

    adminToken = tokenService.generateAccessToken(admin.id, DEVICE_ID);
    await sessionRepository.create({
      userId: admin.id,
      refreshToken: tokenService.generateRefreshToken(admin.id, DEVICE_ID),
      deviceId: DEVICE_ID,
      expiresAt: tokenService.getRefreshTokenExpiry(),
    });

    regularUserToken = tokenService.generateAccessToken(user.id, DEVICE_ID);
    await sessionRepository.create({
      userId: user.id,
      refreshToken: tokenService.generateRefreshToken(user.id, DEVICE_ID),
      deviceId: DEVICE_ID,
      expiresAt: tokenService.getRefreshTokenExpiry(),
    });
  });

  afterAll(async () => {
    await prisma.session.deleteMany({
      where: { user: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } } },
    });
    await prisma.user.deleteMany({
      where: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } },
    });
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/v1/admin/dashboard/stats');
    expect(res.status).toBe(401);
  });

  it('rejects regular users with 403 Forbidden', async () => {
    const res = await request(app)
      .get('/api/v1/admin/dashboard/stats')
      .set('Authorization', `Bearer ${regularUserToken}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('allows admin and returns statistics with 200', async () => {
    const res = await request(app)
      .get('/api/v1/admin/dashboard/stats')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toBeDefined();
    expect(typeof res.body.data.totalUsers).toBe('number');
    expect(typeof res.body.data.totalWorkoutPlans).toBe('number');
    expect(typeof res.body.data.totalDietPlans).toBe('number');
    expect(typeof res.body.data.totalExercises).toBe('number');
  });
});
