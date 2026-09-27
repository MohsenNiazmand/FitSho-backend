import express from 'express';
import adminAuthRoutes from './adminAuth.js';
import adminDashboardRoutes from './adminDashboard.js';

const router = express.Router();

router.use('/auth', adminAuthRoutes);
router.use('/dashboard', adminDashboardRoutes);

export default router;
