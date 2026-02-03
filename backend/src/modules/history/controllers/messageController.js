import { BaseController } from '#controllers/baseController.js';
import { catchAsync } from '#utils/catchAsync.js';
import Message from '../models/Message.js';
import messageRepository from '../repositories/message.repository.js';
import chatRepository from '../repositories/chat.repository.js';

class MessageController extends BaseController {
  constructor() {
    super(Message, { maxLimit: 200 });

    // Bind methods with catchAsync
    this.getMessagesByChatId = catchAsync(this.getMessagesByChatId.bind(this));
    this.getMessageById = catchAsync(this.getMessageById.bind(this));
    this.deleteMessagesByChatIdAfterTimestamp = catchAsync(this.deleteMessagesByChatIdAfterTimestamp.bind(this));
    this.updateMessageParts = catchAsync(this.updateMessageParts.bind(this));
  }

  async getMessagesByChatId(req, res) {
    const { chatId } = req.params;

    const chat = await chatRepository.getChatByChatId(chatId);
    const messages = await messageRepository.getMessagesByChatId(chatId);

    res.json({
      chat: chat || {},
      messages: messages || []
    });
  }

  async getMessageById(req, res) {
    const { messageId } = req.params;
    const message = await messageRepository.getMessageById(messageId);
    res.json(message);
  }

  async saveMessages(req, res) {
    const { messages, chatId, upsert } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ success: false, message: 'Messages array is required' });
    }

    // Ensure chatId is present in messages
    const messagesToSave = messages.map(msg => ({
      ...msg,
      chatId: msg.chatId || chatId
    }));

    if (messagesToSave.some(m => !m.chatId)) {
      return res.status(400).json({ success: false, message: 'Chat ID is required for messages' });
    }

    // Use upsert for AI SDK v6 onFinish (updates existing messages with tool outputs)
    const result = upsert
      ? await messageRepository.upsertMultipleMessages({ messages: messagesToSave })
      : await messageRepository.createMultipleMessages({ messages: messagesToSave });

    res.json({
      success: true,
      data: result
    });
  }

  async deleteMessagesByChatIdAfterTimestamp(req, res) {
    const { chatId, timestamp } = req.body;

    if (!chatId || !timestamp) {
      return res.status(400).json({
        error: 'Missing required parameters: chatId and timestamp'
      });
    }

    const result = await messageRepository.deleteMessagesByChatIdAfterTimestamp(chatId, timestamp);
    res.json({
      success: true,
      data: result,
      message: 'Messages deleted successfully'
    });
  }

  /**
   * Update message parts (for tool output updates)
   * PATCH /api/history/message/:messageId
   */
  async updateMessageParts(req, res) {
    const { messageId } = req.params;
    const { parts } = req.body;

    if (!messageId) {
      return res.status(400).json({ success: false, message: 'Message ID is required' });
    }

    if (!parts || !Array.isArray(parts)) {
      return res.status(400).json({ success: false, message: 'Parts array is required' });
    }

    const result = await messageRepository.updateMessageById(messageId, { parts });

    if (!result) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    res.json({
      success: true,
      data: result
    });
  }
}

export default new MessageController();
