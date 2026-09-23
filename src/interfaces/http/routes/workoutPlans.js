import express from 'express';
import {
  deleteWorkoutPlan,
  generateWeeklyWorkoutPlan,
  getActiveWorkoutPlan,
  listWorkoutPlansHistory,
  swapExercise,
} from '../controllers/workoutPlanController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.post('/generate', authMiddleware, generateWeeklyWorkoutPlan);
router.get('/', authMiddleware, getActiveWorkoutPlan);
router.get('/history', authMiddleware, listWorkoutPlansHistory);
router.post('/:id/swap-exercise', authMiddleware, swapExercise);
router.delete('/:id', authMiddleware, deleteWorkoutPlan);

export default router;
