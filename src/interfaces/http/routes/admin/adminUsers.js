import express from 'express';
import { getUserById, listUsers, resetUserQuotas } from '../../controllers/admin/adminUserController.js';
import { adminAuthMiddleware } from '../../middlewares/requireAdmin.js';

const router = express.Router();

router.use(adminAuthMiddleware);

router.get('/', listUsers);
router.get('/:id', getUserById);
router.post('/:id/reset-quotas', resetUserQuotas);

export default router;

