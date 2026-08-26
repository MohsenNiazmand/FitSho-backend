import express from 'express';
import {
  deleteDietPlan,
  generateDietPlan,
  getActiveDietPlan,
  listDietPlanHistory,
} from '../controllers/dietPlanController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.post('/generate', authMiddleware, generateDietPlan);
router.get('/history', authMiddleware, listDietPlanHistory);
router.delete('/:id', authMiddleware, deleteDietPlan);
router.get('/', authMiddleware, getActiveDietPlan);

export default router;
