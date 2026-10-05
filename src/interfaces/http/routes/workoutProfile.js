import express from 'express';
import {
  getWorkoutProfile,
  getWorkoutProfileOptions,
  updateWorkoutProfile,
} from '../controllers/workoutController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.get('/options', authMiddleware, getWorkoutProfileOptions);
router.get('/', authMiddleware, getWorkoutProfile);
router.put('/', authMiddleware, updateWorkoutProfile);

export default router;
