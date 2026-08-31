import express from 'express';
import { swapMeal } from '../controllers/mealSwapController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.post('/', authMiddleware, swapMeal);

export default router;
