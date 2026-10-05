import express from 'express';
import { getDashboardStats } from '../../controllers/admin/adminDashboardController.js';
import { adminAuthMiddleware } from '../../middlewares/requireAdmin.js';

const router = express.Router();

router.get('/stats', adminAuthMiddleware, getDashboardStats);

export default router;
