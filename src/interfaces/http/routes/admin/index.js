import express from 'express';
import adminAuthRoutes from './adminAuth.js';

const router = express.Router();

router.use('/auth', adminAuthRoutes);

export default router;
