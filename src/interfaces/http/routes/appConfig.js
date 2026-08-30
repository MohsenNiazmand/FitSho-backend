import express from 'express';
import { getAppConfig } from '../controllers/appConfigController.js';

const router = express.Router();

router.get('/', getAppConfig);

export default router;
