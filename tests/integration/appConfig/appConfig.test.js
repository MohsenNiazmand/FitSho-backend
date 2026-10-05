import request from 'supertest';
import app from '../../../src/interfaces/http/app.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
import redisClient from '../../../src/infrastructure/redis/client.js';

describe('GET /api/v1/app-config', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  });

  it('returns the app version gate without requiring authentication', async () => {
    const response = await request(app).get('/api/v1/app-config');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: {
        latestVersion: expect.any(String),
        minSupportedVersion: expect.any(String),
        forceUpdate: expect.any(Boolean),
        updateUrl: expect.anything(),
        releaseNotes: expect.any(Array),
      },
    });
  });
});
