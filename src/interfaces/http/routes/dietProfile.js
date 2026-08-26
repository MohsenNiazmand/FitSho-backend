import express from 'express';
import {
  getDietProfile,
  getDietProfileOptions,
  updateDietProfile,
  updateMealSlots,
} from '../controllers/dietProfileController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.get('/options', authMiddleware, getDietProfileOptions);
router.get('/', authMiddleware, getDietProfile);
router.put('/', authMiddleware, updateDietProfile);
router.put('/meal-slots', authMiddleware, updateMealSlots);

export default router;
