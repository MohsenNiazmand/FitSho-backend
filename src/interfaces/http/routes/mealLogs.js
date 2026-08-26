import express from 'express';
import {
  getLastMeal,
  getMealLogStats,
  getTodayMealLogs,
  logMealConsumed,
} from '../controllers/mealLogController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.post('/', authMiddleware, logMealConsumed);
router.get('/last', authMiddleware, getLastMeal);
router.get('/today', authMiddleware, getTodayMealLogs);
router.get('/stats', authMiddleware, getMealLogStats);

export default router;
