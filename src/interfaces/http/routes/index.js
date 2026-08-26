import express from 'express';
import healthRoutes from './health.js';
import authRoutes from './auth.js';
import dietProfileRoutes from './dietProfile.js';
import dietPlanRoutes from './dietPlans.js';
import mealLogRoutes from './mealLogs.js';
import notificationRoutes from './notifications.js';
import supplementRoutes from './supplements.js';

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/api/auth', authRoutes);
router.use('/api/diet-profile', dietProfileRoutes);
router.use('/api/diet-plans', dietPlanRoutes);
router.use('/api/meal-logs', mealLogRoutes);
router.use('/api/notifications', notificationRoutes);
router.use('/api/supplements', supplementRoutes);

export default router;
