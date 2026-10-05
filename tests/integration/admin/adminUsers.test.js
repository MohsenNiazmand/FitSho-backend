import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import { TokenService } from '../../../src/infrastructure/auth/TokenService.js';
import { SessionRepository } from '../../../src/infrastructure/database/SessionRepository.js';

const TEST_ADMIN_MOBILE = '09129990005';
const TEST_USER_MOBILE = '09129990006';
const DEVICE_ID = 'test-users-device';

describe('Admin Users Management Integration Tests', () => {
  let adminToken;
  let regularUserToken;
  let targetUser;
  const tokenService = new TokenService();
  const sessionRepository = new SessionRepository();

  beforeAll(async () => {
    const password = await bcrypt.hash('password123', 10);

    // Clean up
    await prisma.session.deleteMany({
      where: { user: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } } },
    });
    await prisma.user.deleteMany({
      where: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } },
    });

    const admin = await prisma.user.create({
      data: {
        mobile: TEST_ADMIN_MOBILE,
        name: 'Super Admin',
        role: 'ADMIN',
        password,
      },
    });

    targetUser = await prisma.user.create({
      data: {
        mobile: TEST_USER_MOBILE,
        name: 'Target User',
        role: 'USER',
        password,
        dietProfile: {
          create: {
            age: 28,
            heightCm: 180,
            weightKg: 78,
            gender: 'male',
            goal: 'hypertrophy',
            activityLevel: 'moderate',
          },
        },
      },
      include: {
        dietProfile: true,
      },
    });

    adminToken = tokenService.generateAccessToken(admin.id, DEVICE_ID);
    await sessionRepository.create({
      userId: admin.id,
      refreshToken: tokenService.generateRefreshToken(admin.id, DEVICE_ID),
      deviceId: DEVICE_ID,
      expiresAt: tokenService.getRefreshTokenExpiry(),
    });

    regularUserToken = tokenService.generateAccessToken(targetUser.id, DEVICE_ID);
    await sessionRepository.create({
      userId: targetUser.id,
      refreshToken: tokenService.generateRefreshToken(targetUser.id, DEVICE_ID),
      deviceId: DEVICE_ID,
      expiresAt: tokenService.getRefreshTokenExpiry(),
    });
  });

  afterAll(async () => {
    await prisma.session.deleteMany({
      where: { user: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } } },
    });
    await prisma.dietProfile.deleteMany({
      where: { userId: targetUser.id },
    });
    await prisma.user.deleteMany({
      where: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } },
    });
  });

  it('rejects unauthenticated requests to /api/v1/admin/users', async () => {
    const res = await request(app).get('/api/v1/admin/users');
    expect(res.status).toBe(401);
  });

  it('rejects non-admin users with 403', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${regularUserToken}`);
    expect(res.status).toBe(403);
  });

  it('returns users list and pagination with 200 for admin', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users?page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.users)).toBe(true);
    expect(res.body.data.pagination).toBeDefined();
    expect(res.body.data.pagination.page).toBe(1);
    expect(res.body.data.pagination.limit).toBe(10);
  });

  it('filters users by search query', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/users?search=${TEST_USER_MOBILE}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.users.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.users[0].mobile).toBe(TEST_USER_MOBILE);
  });

  it('returns full user details with relations for valid ID', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/users/${targetUser.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBe(targetUser.id);
    expect(res.body.data.dietProfile).toBeDefined();
    expect(res.body.data.dietProfile.goal).toBe('hypertrophy');
    expect(res.body.data.password).toBeUndefined();
  });

  it('returns 404 for non-existent user ID', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('resets user quotas for valid ID and returns refreshed user with reset quotas', async () => {
    // First simulate some quota usage on dietProfile
    await prisma.dietProfile.updateMany({
      where: { userId: targetUser.id },
      data: {
        fullDietGenerationsCount: 2,
        dailyMealSwapsCount: 4,
        lastFullDietGenerationAt: new Date(),
        lastMealSwapAt: new Date(),
      },
    });

    const res = await request(app)
      .post(`/api/v1/admin/users/${targetUser.id}/reset-quotas`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ target: 'all' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.quotas.diet.used).toBe(0);
    expect(res.body.data.quotas.diet.remaining).toBe(3);
    expect(res.body.data.quotas.diet.swapsUsed).toBe(0);
    expect(res.body.data.quotas.diet.swapsRemaining).toBe(5);
  });

  it('returns 404 when resetting quotas for non-existent user ID', async () => {
    const res = await request(app)
      .post('/api/v1/admin/users/00000000-0000-0000-0000-000000000000/reset-quotas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ target: 'all' });

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('rejects non-admin requests to reset-quotas with 403', async () => {
    const res = await request(app)
      .post(`/api/v1/admin/users/${targetUser.id}/reset-quotas`)
      .set('Authorization', `Bearer ${regularUserToken}`)
      .send({ target: 'all' });

    expect(res.status).toBe(403);
  });
});

