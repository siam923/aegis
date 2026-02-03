import { Repository } from '@classytic/mongokit';
import Document from '../models/Document.js';
import createError from 'http-errors';
import fileRepository from '#src/modules/storage/file.repository.js';

/**
 * DocumentRepository - Simple document/artifact management with file cleanup
 */
class DocumentRepository extends Repository {
  constructor() {
    super(Document, [], {
      defaultLimit: 20,
      maxLimit: 100,
    });
  }

  async getDocumentsById(id) {
    return await this.Model.find({ id }).sort({ createdAt: 1 }).lean();
  }

  async getDocumentById(id) {
    return await this.Model.findOne({ id }).sort({ createdAt: -1 }).lean();
  }

  async getDocumentsByChatId(chatId) {
    return await this.Model.find({ chatId }).sort({ createdAt: -1 }).lean();
  }

  /**
   * Delete document and its file
   */
  async delete(id, options = {}) {
    const doc = await this.Model.findById(id).lean();
    if (!doc) {
      throw createError(404, 'Document not found');
    }

    await fileRepository.deleteByParent('document', doc.id);
    return await super.delete(id, options);
  }

  async deleteById(id) {
    await fileRepository.deleteByParent('document', id);
    return await this.Model.deleteOne({ id });
  }

  async deleteDocumentsByChatId(chatId) {
    const docs = await this.Model.find({ chatId }).select('id').lean();
    const docIds = docs.map(d => d.id);

    if (docIds.length > 0) {
      await fileRepository.deleteByParentIds('document', docIds);
    }

    return await this.Model.deleteMany({ chatId });
  }

  async deleteDocumentsByChatIdAfterTimestamp(chatId, timestamp) {
    const docs = await this.Model.find({
      chatId,
      createdAt: { $gt: timestamp }
    }).select('id').lean();

    const docIds = docs.map(d => d.id);

    if (docIds.length > 0) {
      await fileRepository.deleteByParentIds('document', docIds);
    }

    return await this.Model.deleteMany({ chatId, createdAt: { $gt: timestamp } });
  }

  async updateByDocumentId(documentId, data) {
    return await this.Model.updateOne({ id: documentId }, { $set: data });
  }
}

const documentRepository = new DocumentRepository();
export default documentRepository;
