import express from 'express';
import { generateWeeklyWorkoutPlan } from '../controllers/workoutPlanController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.post('/generate', authMiddleware, generateWeeklyWorkoutPlan);

export default router;
