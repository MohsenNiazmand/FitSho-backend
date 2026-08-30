import express from 'express';
import prisma from '../../../infrastructure/database/prisma.js';

const router = express.Router();

router.get('/', async (req, res) => {
  const healthCheck = {
    status: 'UP',
    timestamp: new Date().toISOString(),
    database: 'DOWN',
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    healthCheck.database = 'UP';
  } catch (error) {
    healthCheck.status = 'DEGRADED';
    healthCheck.database = 'DOWN';
  }

  res.status(healthCheck.status === 'UP' || healthCheck.status === 'DEGRADED' ? 200 : 503).json(healthCheck);
});

export default router;
