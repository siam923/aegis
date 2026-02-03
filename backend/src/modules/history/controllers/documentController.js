import { BaseController } from '#controllers/baseController.js';
import { catchAsync } from '#utils/catchAsync.js';
import createError from 'http-errors';
import Document from '../models/Document.js';
import documentRepository from '../repositories/document.repository.js';

class DocumentController extends BaseController {
  constructor() {
    super(Document, { maxLimit: 100 });
    this.deleteById = catchAsync(this.deleteById.bind(this));
    this.updateByDocumentId = catchAsync(this.updateByDocumentId.bind(this));
  }

  async deleteById(req, res) {
    const { id } = req.query;
    if (!id) {
      throw createError(400, 'ID is required');
    }
    const result = await documentRepository.deleteById(id);
    res.json({ success: true, data: result });
  }

  async updateByDocumentId(req, res) {
    const { documentId } = req.params;
    const data = req.body;
    const result = await documentRepository.updateByDocumentId(documentId, data);
    res.json({ success: true, data: result });
  }
}

export default new DocumentController();
