import express from 'express';
import documentController from '../controllers/documentController.js';

const router = express.Router();

// GET /api/documents
router.get('/', documentController.list);

// GET /api/documents/:id
router.get('/:id', documentController.get);

// POST /api/documents
router.post('/', documentController.create);

// PATCH update by documentId
router.patch('/documentId/:documentId', documentController.updateByDocumentId);

// PATCH /api/documents/:id
router.patch('/:id', documentController.update);

// DELETE by main id (query param)
router.delete('/', documentController.deleteById);

// DELETE /api/documents/:id (using _id)
router.delete('/:id', documentController.delete);

export default router;
