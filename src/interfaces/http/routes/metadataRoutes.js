import express from 'express';
import { getMetadataCatalog, getMetadataVersion } from '../controllers/metadataController.js';

const router = express.Router();

router.get('/', getMetadataCatalog);
router.get('/version', getMetadataVersion);

export default router;
