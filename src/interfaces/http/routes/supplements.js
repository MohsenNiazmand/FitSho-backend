import express from 'express';
import {
  addSupplement,
  listSupplements,
  removeSupplement,
  updateSupplement,
} from '../controllers/supplementController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.get('/', authMiddleware, listSupplements);
router.post('/', authMiddleware, addSupplement);
router.patch('/:id', authMiddleware, updateSupplement);
router.delete('/:id', authMiddleware, removeSupplement);

export default router;
