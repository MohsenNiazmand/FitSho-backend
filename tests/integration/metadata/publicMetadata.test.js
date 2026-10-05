import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';

describe('Public Metadata API Integration Tests', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('GET /api/v1/metadata returns full catalog without requiring authentication', async () => {
    const res = await request(app).get('/api/v1/metadata');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.version).toBe('number');
    expect(res.body.updatedAt).toBeDefined();
    expect(res.body.catalog).toBeDefined();
    expect(Array.isArray(res.body.catalog.muscle_group)).toBe(true);
    expect(res.headers['cache-control']).toContain('public');
  });

  it('GET /api/v1/metadata?version=X returns upToDate: true when version matches', async () => {
    const initialRes = await request(app).get('/api/v1/metadata');
    const currentVersion = initialRes.body.version;

    const res = await request(app).get(`/api/v1/metadata?version=${currentVersion}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.upToDate).toBe(true);
    expect(res.body.version).toBe(currentVersion);
  });

  it('GET /api/v1/metadata/version returns lightweight version info', async () => {
    const res = await request(app).get('/api/v1/metadata/version');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.version).toBe('number');
    expect(res.body.updatedAt).toBeDefined();
    expect(res.body.catalog).toBeUndefined();
  });
});
