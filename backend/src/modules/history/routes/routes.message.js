// src/modules/history/routes/routes.message.js
import express from 'express';
import messageController from '../controllers/messageController.js';

const router = express.Router();

// POST /api/history/message - Save messages
router.post('/', messageController.saveMessages);

// GET /api/history
router.get('/chat/:chatId', messageController.getMessagesByChatId);

router.get('/messageId/:messageId', messageController.getMessageById);

// PATCH /api/history/message/:messageId - Update message parts (for tool output updates)
router.patch('/:messageId', messageController.updateMessageParts);

router.delete('/delete/after', messageController.deleteMessagesByChatIdAfterTimestamp);

export default router;