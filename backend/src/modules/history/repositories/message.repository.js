import { Repository } from '@classytic/mongokit';
import Message from '../models/Message.js';
import { generateUUID } from '#src/utils/utils.js';
import createError from 'http-errors';
import fileRepository from '#src/modules/storage/file.repository.js';
import documentRepository from './document.repository.js';

/**
 * MessageRepository - Simple message management with file cleanup via fileRepository
 */
class MessageRepository extends Repository {
  constructor() {
    super(Message, [], {
      defaultLimit: 50,
      maxLimit: 200,
    });
  }

  async create(data, options = {}) {
    if (!data.id || data.id.trim() === '') {
      data.id = generateUUID();
    }
    return await super.create(data, options);
  }

  async upsert(data) {
    if (!data.id || data.id.trim() === '') {
      data.id = generateUUID();
    }
    return await this.Model.findOneAndUpdate(
      { id: data.id },
      data,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  async createMultipleMessages({ messages }) {
    const messagesWithIds = messages.map(msg => ({
      ...msg,
      id: msg.id?.trim() ? msg.id : generateUUID()
    }));
    return await this.Model.insertMany(messagesWithIds, { ordered: true });
  }

  /**
   * Upsert multiple messages - insert new or update existing (by id)
   * Used for AI SDK v6 onFinish: saves complete messages with tool outputs
   */
  async upsertMultipleMessages({ messages }) {
    const operations = messages.map(msg => {
      const id = msg.id?.trim() ? msg.id : generateUUID();
      return {
        updateOne: {
          filter: { id },
          update: { $set: { ...msg, id } },
          upsert: true
        }
      };
    });
    return await this.Model.bulkWrite(operations, { ordered: true });
  }

  async getMessageById(id) {
    return await this.getByQuery({ id }, { lean: true, throwOnNotFound: false });
  }

  async getMessagesByChatId(chatId, limit = null) {
    let query = this.Model.find({ chatId }).sort({ createdAt: 1 });

    if (limit && limit > 0) {
      const total = await this.Model.countDocuments({ chatId });
      if (total > limit) {
        query = query.skip(total - limit);
      }
    }

    return await query.lean().exec();
  }

  async getMessagesByChatIdLean(chatId, limit = null) {
    if (limit && limit > 0) {
      const messages = await this.Model.find({ chatId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
      return messages.reverse();
    }
    return await this.Model.find({ chatId }).sort({ createdAt: 1 }).lean();
  }

  async updateMessageById(id, updateData) {
    return await this.Model.findOneAndUpdate({ id }, updateData, { new: true });
  }

  /**
   * Delete message and its files (via fileRepository parent tracking)
   */
  async delete(id, options = {}) {
    const message = await this.Model.findById(id).lean();
    if (!message) {
      throw createError(404, 'Message not found');
    }

    // Cleanup files
    await fileRepository.deleteByParent('message', message.id);

    return await super.delete(id, options);
  }

  async deleteMessageById(id) {
    const message = await this.Model.findOne({ id }).lean();
    if (!message) {
      throw createError(404, 'Message not found');
    }

    await fileRepository.deleteByParent('message', id);
    return await this.Model.deleteOne({ id });
  }

  async deleteMessageByChatId(chatId) {
    // Get message IDs for file cleanup
    const messages = await this.Model.find({ chatId }).select('id').lean();
    const messageIds = messages.map(m => m.id);

    // Cleanup files
    if (messageIds.length > 0) {
      await fileRepository.deleteByParentIds('message', messageIds);
    }

    return await this.Model.deleteMany({ chatId });
  }

  async deleteMessagesByChatIdAfterTimestamp(chatId, timestamp) {
    const messages = await this.Model.find({
      chatId,
      createdAt: { $gte: timestamp }
    }).select('id').lean();

    const messageIds = messages.map(m => m.id);

    if (messageIds.length > 0) {
      await fileRepository.deleteByParentIds('message', messageIds);
    }

    const result = await this.Model.deleteMany({ chatId, createdAt: { $gte: timestamp } });

    // Also cleanup documents
    await documentRepository.deleteDocumentsByChatIdAfterTimestamp(chatId, timestamp);

    return result;
  }

  async processAndSaveUserMessage(userMessage, chatId) {
    const id = userMessage.id?.trim() ? userMessage.id : generateUUID();
    await this.create({ ...userMessage, id, chatId });
  }
}

const messageRepository = new MessageRepository();
export default messageRepository;
