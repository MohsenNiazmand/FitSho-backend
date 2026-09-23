import express from 'express';
import { getWorkoutProfileOptions } from '../controllers/workoutController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.get('/options', authMiddleware, getWorkoutProfileOptions);

export default router;
