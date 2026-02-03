import { BaseController } from '#controllers/baseController.js';
import { catchAsync } from '#utils/catchAsync.js';
import Chat from '../models/Chat.js';
import chatRepository from '../repositories/chat.repository.js';

class ChatController extends BaseController {
  constructor() {
    super(Chat, { maxLimit: 100 });

    this.getUserChats = catchAsync(this.getUserChats.bind(this));
    this.getChatByChatId = catchAsync(this.getChatByChatId.bind(this));
    this.deleteByChatId = catchAsync(this.deleteByChatId.bind(this));
    this.deleteAllUserChats = catchAsync(this.deleteAllUserChats.bind(this));
    this.renameChat = catchAsync(this.renameChat.bind(this));
  }

  /** GET /chats - Get all chats for current user */
  async getUserChats(req, res) {
    const { _id: userId } = req.user;

    const parsed = this.queryParser.parse(req.query);
    const result = await this.repository.getAll({
      ...parsed,
      filters: { ...parsed.filters, userId },
      sort: parsed.sort || { createdAt: -1 },
    }, {
      lean: true,
    });

    res.json({ success: true, ...result });
  }

  /** GET /chats/:chatId - Get specific chat */
  async getChatByChatId(req, res) {
    const { chatId } = req.params;

    const chat = await chatRepository.getChatByChatId(chatId);
    if (!chat) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    res.json({ success: true, data: chat });
  }

  /** PATCH /chats/:chatId/rename - Rename chat */
  async renameChat(req, res) {
    const { chatId } = req.params;
    const { title } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, message: 'Title is required' });
    }

    const chat = await chatRepository.updateTitle(chatId, title);
    if (!chat) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    res.json({ success: true, data: chat });
  }

  /** POST /chats - Create or Update Chat */
  async saveChat(req, res) {
    const { id, title, visibility } = req.body;
    const { _id: userId } = req.user; // or req.user

    if (!id) {
      return res.status(400).json({ success: false, message: 'Chat ID is required' });
    }

    const chat = await chatRepository.getOrCreateChat({
      chatId: id,
      userId,
      title: title || 'New Chat'
    });

    // If visibility is provided and different, update it (if schema supports it, for now title is main)
    if (title && chat.title !== title) {
      await chatRepository.updateTitle(id, title);
    }

    res.json({ success: true, data: chat });
  }

  /** DELETE /chats/:chatId - Delete specific chat */
  async deleteByChatId(req, res) {
    const { chatId } = req.params;

    const chat = await chatRepository.getChatByChatId(chatId);
    if (!chat) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    const result = await chatRepository.deleteByChatId(chatId);
    res.json({ success: true, data: result });
  }

  /** DELETE /chats - Delete all chats for current user */
  async deleteAllUserChats(req, res) {
    const { _id: userId } = req.user;

    const result = await chatRepository.deleteAllUserChats(userId);
    res.json({ success: true, data: result });
  }
}

export default new ChatController();
