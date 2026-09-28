import express from 'express';
import {
  listMetadata,
  getMetadataById,
  createMetadata,
  updateMetadata,
  deleteMetadata,
  reorderMetadata,
} from '../../controllers/admin/adminMetadataController.js';
import { adminAuthMiddleware } from '../../middlewares/requireAdmin.js';

const router = express.Router();

router.use(adminAuthMiddleware);

router.get('/', listMetadata);
router.patch('/reorder', reorderMetadata);
router.get('/:id', getMetadataById);
router.post('/', createMetadata);
router.put('/:id', updateMetadata);
router.delete('/:id', deleteMetadata);

export default router;
