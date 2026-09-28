import express from 'express';
import healthRoutes from './health.js';
import authRoutes from './auth.js';
import appConfigRoutes from './appConfig.js';
import dietProfileRoutes from './dietProfile.js';
import dietPlanRoutes from './dietPlans.js';
import mealLogRoutes from './mealLogs.js';
import notificationRoutes from './notifications.js';
import supplementRoutes from './supplements.js';
import mealSwapRoutes from './mealSwap.js';
import workoutProfileRoutes from './workoutProfile.js';
import workoutPlanRoutes from './workoutPlans.js';
import metadataRoutes from './metadataRoutes.js';
import adminRoutes from './admin/index.js';

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/api/v1/app-config', appConfigRoutes);
router.use('/api/v1/auth', authRoutes);
router.use('/api/v1/metadata', metadataRoutes);
router.use('/api/v1/diet-profile', dietProfileRoutes);
router.use('/api/v1/diet-plans', dietPlanRoutes);
router.use('/api/v1/meal-logs', mealLogRoutes);
router.use('/api/v1/notifications', notificationRoutes);
router.use('/api/v1/supplements', supplementRoutes);
router.use('/api/v1/diet-plans/swap-meal', mealSwapRoutes);
router.use('/api/v1/workout-profile', workoutProfileRoutes);
router.use('/api/v1/workout-plans', workoutPlanRoutes);
router.use('/api/v1/admin', adminRoutes);

export default router;
