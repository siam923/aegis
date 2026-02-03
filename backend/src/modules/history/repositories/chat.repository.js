import { Repository } from '@classytic/mongokit';
import Chat from '../models/Chat.js';
import messageRepository from './message.repository.js';
import documentRepository from './document.repository.js';
import fileRepository from '#src/modules/storage/file.repository.js';

/**
 * ChatRepository - Simple chat history management with cascading cleanup
 */
class ChatRepository extends Repository {
  constructor() {
    super(Chat, [], {
      defaultLimit: 20,
      maxLimit: 100,
    });
  }

  async getOrCreateChat({ chatId, userId, title }) {
    const existingChat = await this.Model.findOne({ id: chatId }).lean();
    if (existingChat) {
      return existingChat;
    }

    return await this.getOrCreate(
      { id: chatId },
      { id: chatId, userId, title: title || 'New Chat' }
    );
  }

  async getChatByChatId(chatId) {
    return await this.getByQuery({ id: chatId }, { lean: true, throwOnNotFound: false });
  }

  async getChatsByUserId(userId) {
    return await this.Model.find({ userId }).sort({ createdAt: -1 }).lean();
  }

  async deleteByChatId(chatId) {
    // Cleanup related data
    await Promise.all([
      messageRepository.deleteMessageByChatId(chatId),
      documentRepository.deleteDocumentsByChatId(chatId),
      fileRepository.deleteByChatId(chatId),
    ]);

    return await this.Model.deleteOne({ id: chatId });
  }

  async deleteAllUserChats(userId) {
    const chats = await this.Model.find({ userId }).select('id').lean();

    // Cleanup each chat's data
    await Promise.all(
      chats.map(chat => Promise.all([
        messageRepository.deleteMessageByChatId(chat.id),
        documentRepository.deleteDocumentsByChatId(chat.id),
        fileRepository.deleteByChatId(chat.id),
      ]))
    );

    return await this.Model.deleteMany({ userId });
  }

  async updateTitle(chatId, title) {
    return await this.Model.findOneAndUpdate(
      { id: chatId },
      { title },
      { new: true }
    );
  }

  async updateSummary(chatId, summaryData) {
    return await this.Model.findOneAndUpdate(
      { id: chatId },
      { summary: { ...summaryData, updatedAt: new Date() } },
      { new: true }
    );
  }
}

const chatRepository = new ChatRepository();
export default chatRepository;
