import { Router } from 'express';
import fileController from './file.controller.js';
import upload from './upload.middleware.js';

const router = Router();

// Upload file
router.post('/upload', upload.single('file'), fileController.upload);

// List files
router.get('/', fileController.list);

// Get file by fileId
router.get('/:fileId', fileController.getByFileId);

// Get file content
router.get('/:fileId/content', fileController.getContent);

// Get signed URL
router.get('/:fileId/signed-url', fileController.getSignedUrl);

// Delete file
router.delete('/:fileId', fileController.deleteByFileId);

export default router;
