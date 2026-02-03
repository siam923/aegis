import express from 'express';
import qaController from '../controllers/qaController.js';

const router = express.Router();

// GET /api/history/qa/project/:chatId - Get project files and steps
router.get('/project/:chatId', qaController.getProject);

// POST /api/history/qa/project/:chatId/export - Export project as zip
router.post('/project/:chatId/export', qaController.exportProject);

// PATCH /api/history/qa/step/:stepId/status - Update step status
router.patch('/step/:stepId/status', qaController.updateStepStatus);

export default router;
