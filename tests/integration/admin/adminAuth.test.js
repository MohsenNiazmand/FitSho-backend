import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';

const TEST_ADMIN_MOBILE = '09129990001';
const TEST_USER_MOBILE = '09129990002';
const TEST_PASSWORD = 'password123';

describe('Admin Authentication Integration Tests', () => {
  let adminUser;
  let regularUser;

  beforeAll(async () => {
    const hashedPassword = await bcrypt.hash(TEST_PASSWORD, 10);

    // Clean up if existing
    await prisma.session.deleteMany({
      where: { user: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } } },
    });
    await prisma.user.deleteMany({
      where: { mobile: { in: [TEST_ADMIN_MOBILE, TEST_USER_MOBILE] } },
    });

    adminUser = await prisma.user.create({
      data: {
        mobile: TEST_ADMIN_MOBILE,
        name: 'Admin Test',
        role: 'ADMIN',
        password: hashedPassword,
      },
    });

    regularUser = await prisma.user.create({
      data: {
        mobile: TEST_USER_MOBILE,
        name: 'Regular Test',
        role: 'USER',
        password: hashedPassword,
      },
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

  it('fails with 400 if username or password is missing', async () => {
    const res = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ username: TEST_ADMIN_MOBILE });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('fails with 401 if password is wrong', async () => {
    const res = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ username: TEST_ADMIN_MOBILE, password: 'wrongpassword' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('fails with 401 if user is not an admin', async () => {
    const res = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ username: TEST_USER_MOBILE, password: TEST_PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('successfully logs in admin and returns token and user payload', async () => {
    const res = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ username: TEST_ADMIN_MOBILE, password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();
    expect(res.body.user).toMatchObject({
      id: adminUser.id,
      mobile: TEST_ADMIN_MOBILE,
      role: 'ADMIN',
    });
  });
});
