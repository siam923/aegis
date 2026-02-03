import express from 'express';
import chatController from '../controllers/chatController.js';

const router = express.Router();

// POST /chats - Create or Update chat
router.post('/', chatController.saveChat);

// GET /chats - Get all chats for current user
router.get('/', chatController.getUserChats);

// GET /chats/:chatId - Get specific chat
router.get('/:chatId', chatController.getChatByChatId);

// PATCH /chats/:chatId/rename - Rename chat
router.patch('/:chatId/rename', chatController.renameChat);

// DELETE /chats/:chatId - Delete specific chat
router.delete('/:chatId', chatController.deleteByChatId);

// DELETE /chats - Delete all chats for current user
router.delete('/', chatController.deleteAllUserChats);

export default router;
