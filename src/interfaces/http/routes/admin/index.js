import express from 'express';
import adminAuthRoutes from './adminAuth.js';
import adminDashboardRoutes from './adminDashboard.js';
import adminUsersRoutes from './adminUsers.js';

const router = express.Router();

router.use('/auth', adminAuthRoutes);
router.use('/dashboard', adminDashboardRoutes);
router.use('/users', adminUsersRoutes);

export default router;
