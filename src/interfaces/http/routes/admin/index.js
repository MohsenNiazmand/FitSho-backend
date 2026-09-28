import express from 'express';
import adminAuthRoutes from './adminAuth.js';
import adminDashboardRoutes from './adminDashboard.js';
import adminUsersRoutes from './adminUsers.js';
import adminExercisesRoutes from './adminExercises.js';
import adminMetadataRoutes from './adminMetadata.js';

const router = express.Router();

router.use('/auth', adminAuthRoutes);
router.use('/dashboard', adminDashboardRoutes);
router.use('/users', adminUsersRoutes);
router.use('/exercises', adminExercisesRoutes);
router.use('/metadata', adminMetadataRoutes);

export default router;
