import express from 'express';
import {
  createExercise,
  getExerciseById,
  listExercises,
  updateExercise,
} from '../../controllers/admin/adminExerciseController.js';
import { adminAuthMiddleware } from '../../middlewares/requireAdmin.js';

const router = express.Router();

router.use(adminAuthMiddleware);

router.get('/', listExercises);
router.get('/:id', getExerciseById);
router.post('/', createExercise);
router.put('/:id', updateExercise);

export default router;
