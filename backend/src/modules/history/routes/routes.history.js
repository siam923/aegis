import express from 'express';
import chatRoutes from './routes.chat.js';
import messageRoutes from './routes.message.js';
import documentRoutes from './routes.document.js';
import qaRoutes from './routes.qa.js';

const router = express.Router();

router.use('/chat', chatRoutes);
router.use('/message', messageRoutes);
router.use('/document', documentRoutes);
router.use('/qa', qaRoutes);

export default router;
