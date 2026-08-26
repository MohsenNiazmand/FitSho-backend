import express from 'express';
import { registerFcmToken, unregisterFcmToken } from '../controllers/notificationController.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.post('/tokens', authMiddleware, registerFcmToken);
router.delete('/tokens/:token', authMiddleware, unregisterFcmToken);

export default router;
