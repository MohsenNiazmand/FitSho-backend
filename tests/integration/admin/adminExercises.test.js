import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import { TokenService } from '../../../src/infrastructure/auth/TokenService.js';
import { SessionRepository } from '../../../src/infrastructure/database/SessionRepository.js';

const TEST_ADMIN_MOBILE = '09129990007';
const TEST_USER_MOBILE = '09129990008';
const DEVICE_ID = 'test-exercises-device';

describe('Admin Exercises Management Integration Tests', () => {
  let adminToken;
  let regularUserToken;
  let createdExerciseId;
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
    await prisma.exercise.deleteMany({
      where: { key: { in: ['test_admin_exercise', 'test_admin_exercise_updated'] } },
    });

    const admin = await prisma.user.create({
      data: {
        mobile: TEST_ADMIN_MOBILE,
        name: 'Exercise Admin',
        role: 'ADMIN',
        password,
      },
    });

    const user = await prisma.user.create({
      data: {
        mobile: TEST_USER_MOBILE,
        name: 'Regular User',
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
    await prisma.exercise.deleteMany({
      where: { key: { in: ['test_admin_exercise', 'test_admin_exercise_updated'] } },
    });
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/v1/admin/exercises');
    expect(res.status).toBe(401);
  });

  it('rejects regular users with 403', async () => {
    const res = await request(app)
      .get('/api/v1/admin/exercises')
      .set('Authorization', `Bearer ${regularUserToken}`);
    expect(res.status).toBe(403);
  });

  it('allows admin to list exercises with 200', async () => {
    const res = await request(app)
      .get('/api/v1/admin/exercises')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.exercises)).toBe(true);
    expect(res.body.data.pagination).toBeDefined();
  });

  it('allows admin to create a new exercise with 201', async () => {
    const res = await request(app)
      .post('/api/v1/admin/exercises')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        key: 'test_admin_exercise',
        name: 'تست ادمین تمرین',
        category: 'strength',
        pattern: 'push',
        primaryMuscle: 'chest',
        equipment: ['dumbbell'],
        gifUrl: 'https://example.com/test.gif',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.exercise.key).toBe('test_admin_exercise');
    expect(res.body.exercise.gifUrl).toBe('https://example.com/test.gif');
    createdExerciseId = res.body.exercise.id;
  });

  it('allows admin to update exercise gifUrl with 200', async () => {
    const res = await request(app)
      .put(`/api/v1/admin/exercises/${createdExerciseId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        gifUrl: 'https://example.com/updated_test.gif',
        name: 'تست تمرین به‌روزشده',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.exercise.gifUrl).toBe('https://example.com/updated_test.gif');
    expect(res.body.exercise.name).toBe('تست تمرین به‌روزشده');
  });
});
