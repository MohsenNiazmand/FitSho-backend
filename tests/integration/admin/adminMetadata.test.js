import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import { TokenService } from '../../../src/infrastructure/auth/TokenService.js';
import { SessionRepository } from '../../../src/infrastructure/database/SessionRepository.js';

const TEST_ADMIN_MOBILE = '09129990099';
const TEST_USER_MOBILE = '09129990098';
const DEVICE_ID = 'test-metadata-device';

describe('Admin Metadata Management Integration Tests', () => {
  let adminToken;
  let regularUserToken;
  let createdItemId;
  let secondItemId;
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
    await prisma.appMetadataItem.deleteMany({
      where: { key: { in: ['test_item_1', 'test_item_2', 'test_item_updated'] } },
    });

    const admin = await prisma.user.create({
      data: {
        mobile: TEST_ADMIN_MOBILE,
        name: 'Metadata Admin',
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
    await prisma.appMetadataItem.deleteMany({
      where: { key: { in: ['test_item_1', 'test_item_2', 'test_item_updated'] } },
    });
    await prisma.$disconnect();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/v1/admin/metadata');
    expect(res.status).toBe(401);
  });

  it('rejects regular users with 403', async () => {
    const res = await request(app)
      .get('/api/v1/admin/metadata')
      .set('Authorization', `Bearer ${regularUserToken}`);
    expect(res.status).toBe(403);
  });

  it('allows admin to list metadata with 200', async () => {
    const res = await request(app)
      .get('/api/v1/admin/metadata')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.pagination).toBeDefined();
  });

  it('validates input and returns 400 when required fields are missing on POST', async () => {
    const res = await request(app)
      .post('/api/v1/admin/metadata')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        type: 'muscle_group',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('allows admin to create metadata item with 201', async () => {
    const beforeVersion = await prisma.appMetadataVersion.findFirst();

    const res = await request(app)
      .post('/api/v1/admin/metadata')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        type: 'muscle_group',
        key: 'test_item_1',
        labelFa: 'عضله تستی ۱',
        labelEn: 'Test Muscle 1',
        order: 10,
        icon: 'test_icon',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.item.key).toBe('test_item_1');
    expect(res.body.item.type).toBe('muscle_group');
    createdItemId = res.body.item.id;

    // Check version bumped
    const afterVersion = await prisma.appMetadataVersion.findFirst();
    expect(afterVersion.version).toBeGreaterThan(beforeVersion.version);
  });

  it('creates a second metadata item for reorder testing', async () => {
    const res = await request(app)
      .post('/api/v1/admin/metadata')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        type: 'muscle_group',
        key: 'test_item_2',
        labelFa: 'عضله تستی ۲',
        labelEn: 'Test Muscle 2',
        order: 20,
      });

    expect(res.status).toBe(201);
    secondItemId = res.body.item.id;
  });

  it('allows admin to get metadata by ID with 200', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/metadata/${createdItemId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.item.id).toBe(createdItemId);
  });

  it('allows admin to update metadata item with 200', async () => {
    const res = await request(app)
      .put(`/api/v1/admin/metadata/${createdItemId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        labelFa: 'عضله تستی ۱ بروزرسانی شده',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.item.labelFa).toBe('عضله تستی ۱ بروزرسانی شده');
  });

  it('allows admin to reorder metadata items with 200', async () => {
    const res = await request(app)
      .patch('/api/v1/admin/metadata/reorder')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        type: 'muscle_group',
        orderedIds: [secondItemId, createdItemId],
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const first = await prisma.appMetadataItem.findUnique({ where: { id: secondItemId } });
    const second = await prisma.appMetadataItem.findUnique({ where: { id: createdItemId } });
    expect(first.order).toBe(1);
    expect(second.order).toBe(2);
  });

  it('allows admin to delete metadata item with 200', async () => {
    const res = await request(app)
      .delete(`/api/v1/admin/metadata/${createdItemId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const deleted = await prisma.appMetadataItem.findUnique({ where: { id: createdItemId } });
    expect(deleted).toBeNull();
  });
});
