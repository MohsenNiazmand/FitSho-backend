import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import redisClient from '../../../src/infrastructure/redis/client.js';

const OTP_KEY_PREFIX = 'otp:';
const TEST_MOBILE = '09129990010';
const TEST_DEVICE_ID = 'dd0e8400-e29b-41d4-a716-446655440010';

async function getAccessToken() {
  await request(app)
    .post('/api/v1/auth/otp/request')
    .send({ mobileNumber: TEST_MOBILE, deviceId: TEST_DEVICE_ID });

  const verifyResponse = await request(app)
    .post('/api/v1/auth/otp/verify')
    .send({ mobileNumber: TEST_MOBILE, otpCode: '123456', deviceId: TEST_DEVICE_ID });

  return verifyResponse.body.accessToken;
}

async function createDietProfile(userId) {
  return prisma.dietProfile.create({
    data: { userId, age: 28, heightCm: 175, weightKg: 75, gender: 'male', goal: 'fitness', activityLevel: 'moderate' },
  });
}

async function cleanupTestData() {
  const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
  if (user) {
    await prisma.workoutPlan.deleteMany({ where: { userId: user.id } });
    await prisma.workoutProfile.deleteMany({ where: { userId: user.id } });
    await prisma.dietProfile.deleteMany({ where: { userId: user.id } });
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await redisClient.del(`${OTP_KEY_PREFIX}${TEST_MOBILE}`);
}

describe('GET /api/v1/workout-profile/options — Revision 2 contract', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
    if (redisClient.isOpen) await redisClient.quit();
  });

  it('should return separate injuryAreas and medicalConditions arrays', async () => {
    const token = await getAccessToken();
    const response = await request(app)
      .get('/api/v1/workout-profile/options')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    const data = response.body.data;

    expect(Array.isArray(data.injuryAreas)).toBe(true);
    expect(Array.isArray(data.medicalConditions)).toBe(true);
    expect(data.injuryAreas.length).toBeGreaterThan(0);
    expect(data.medicalConditions.length).toBeGreaterThan(0);
  });

  it('should return minSessionMinutes and maxSessionMinutes in options', async () => {
    const token = await getAccessToken();
    const response = await request(app)
      .get('/api/v1/workout-profile/options')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    const data = response.body.data;

    expect(data.minSessionMinutes).toBe(10);
    expect(data.maxSessionMinutes).toBe(180);
  });

  it('should return level items with both label and description', async () => {
    const token = await getAccessToken();
    const response = await request(app)
      .get('/api/v1/workout-profile/options')
      .set('Authorization', `Bearer ${token}`);

    const data = response.body.data;
    expect(Array.isArray(data.levels)).toBe(true);

    data.levels.forEach((lvl) => {
      expect(typeof lvl.label).toBe('string');
      expect(lvl.label.length).toBeGreaterThan(0);
      expect(typeof lvl.description).toBe('string');
      expect(lvl.description.length).toBeGreaterThan(0);
    });
  });
});

describe('PUT /api/v1/workout-profile — Revision 2 contract', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
    if (redisClient.isOpen) await redisClient.quit();
  });

  const validPayload = {
    disciplines: ['bodybuilding'],
    styles: { bodybuilding: 'full_body' },
    primaryGoal: 'muscle_gain',
    level: 'beginner',
    daysPerWeek: 3,
    sessionMinutes: 60,
    location: 'gym',
    equipment: ['dumbbell', 'bench'],
    injuryAreas: [],
    medicalConditions: [],
    painLevel: 0,
  };

  it('should save and return primaryGoal and secondaryGoal fields', async () => {
    const token = await getAccessToken();
    const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
    await createDietProfile(user.id);

    const response = await request(app)
      .put('/api/v1/workout-profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validPayload, secondaryGoal: 'fat_loss' });

    expect(response.status).toBe(200);
    expect(response.body.data.primaryGoal).toBe('muscle_gain');
    expect(response.body.data.secondaryGoal).toBe('fat_loss');
  });

  it('should save injuryAreas and medicalConditions separately', async () => {
    const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
    const session = await prisma.session.findFirst({ where: { userId: user.id } });

    const response = await request(app)
      .put('/api/v1/workout-profile')
      .set('Authorization', `Bearer ${session.token}`)
      .send({
        ...validPayload,
        injuryAreas: ['knee'],
        medicalConditions: ['hypertension'],
        painLevel: 3,
      });

    expect(response.status).toBe(200);
    expect(response.body.data.injuryAreas).toContain('knee');
    expect(response.body.data.medicalConditions).toContain('hypertension');
  });

  it('should reject more than 2 injuryAreas', async () => {
    const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
    const session = await prisma.session.findFirst({ where: { userId: user.id } });

    const response = await request(app)
      .put('/api/v1/workout-profile')
      .set('Authorization', `Bearer ${session.token}`)
      .send({ ...validPayload, injuryAreas: ['knee', 'shoulder', 'wrist'], painLevel: 3 });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/Maximum two unique injury areas/);
  });

  it('should accept bodybuilding + fitness as a valid pair', async () => {
    const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
    const session = await prisma.session.findFirst({ where: { userId: user.id } });

    const response = await request(app)
      .put('/api/v1/workout-profile')
      .set('Authorization', `Bearer ${session.token}`)
      .send({
        disciplines: ['bodybuilding', 'fitness'],
        styles: { bodybuilding: 'full_body', fitness: 'circuit' },
        primaryGoal: 'muscle_gain',
        level: 'beginner',
        daysPerWeek: 3,
        sessionMinutes: 45,
        location: 'gym',
        equipment: ['dumbbell'],
        injuryAreas: [],
        medicalConditions: [],
        painLevel: 0,
      });

    expect(response.status).toBe(200);
    expect(response.body.data.disciplines).toContain('bodybuilding');
    expect(response.body.data.disciplines).toContain('fitness');
  });

  it('should accept arbitrary sessionMinutes=47 (not in suggestion chips)', async () => {
    const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
    const session = await prisma.session.findFirst({ where: { userId: user.id } });

    const response = await request(app)
      .put('/api/v1/workout-profile')
      .set('Authorization', `Bearer ${session.token}`)
      .send({ ...validPayload, sessionMinutes: 47 });

    expect(response.status).toBe(200);
    expect(response.body.data.sessionMinutes).toBe(47);
  });

  it('should reject sessionMinutes below 10', async () => {
    const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
    const session = await prisma.session.findFirst({ where: { userId: user.id } });

    const response = await request(app)
      .put('/api/v1/workout-profile')
      .set('Authorization', `Bearer ${session.token}`)
      .send({ ...validPayload, sessionMinutes: 5 });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/10 and 180/);
  });

  it('should return 422 MEDICAL_REFERRAL_REQUIRED when heart_condition is selected and generation is attempted', async () => {
    const user = await prisma.user.findUnique({ where: { mobile: TEST_MOBILE } });
    const session = await prisma.session.findFirst({ where: { userId: user.id } });

    // Save profile with referral-required medical condition
    await request(app)
      .put('/api/v1/workout-profile')
      .set('Authorization', `Bearer ${session.token}`)
      .send({ ...validPayload, medicalConditions: ['heart_condition'] });

    const genResponse = await request(app)
      .post('/api/v1/workout-plans/generate')
      .set('Authorization', `Bearer ${session.token}`);

    expect(genResponse.status).toBe(422);
    expect(genResponse.body.code).toBe('MEDICAL_REFERRAL_REQUIRED');
  });
});
