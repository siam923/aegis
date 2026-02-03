import { BaseController } from '#controllers/baseController.js';
import { catchAsync } from '#utils/catchAsync.js';
import createError from 'http-errors';
import File from './file.model.js';
import fileRepository from './file.repository.js';

class FileController extends BaseController {
  constructor() {
    super(File, { maxLimit: 100 });

    this.upload = catchAsync(this.upload.bind(this));
    this.getByFileId = catchAsync(this.getByFileId.bind(this));
    this.deleteByFileId = catchAsync(this.deleteByFileId.bind(this));
    this.getContent = catchAsync(this.getContent.bind(this));
    this.getSignedUrl = catchAsync(this.getSignedUrl.bind(this));
  }

  /**
   * POST /files/upload - Upload file with optional parent tracking
   * Body params:
   *   - fileName: string - custom filename
   *   - parentType: 'message' | 'document' | 'chat' - parent entity type
   *   - parentId: string - parent entity ID
   *   - chatId: string - associated chat ID
   *   - metadata: JSON string - custom metadata
   *   - optimize: 'true' | 'false' - enable/disable image optimization (default: true)
   *   - preset: 'thumbnail' | 'preview' | 'aiReadable' | 'full' - compression preset
   */
  async upload(req, res) {
    if (!req.file) {
      throw createError(400, 'No file uploaded');
    }

    const options = {
      fileName: req.body.fileName || req.file.originalname,
      parentType: req.body.parentType, // 'message' | 'document' | 'chat'
      parentId: req.body.parentId,
      chatId: req.body.chatId,
      metadata: req.body.metadata ? JSON.parse(req.body.metadata) : undefined,
      // Image optimization params
      optimize: req.body.optimize !== 'false', // default true
      preset: req.body.preset || 'aiReadable', // default aiReadable for AI vision
    };

    const file = await fileRepository.upload(req.file, options);
    res.status(201).json({ success: true, data: file });
  }

  /** GET /files/:fileId - Get file by fileId */
  async getByFileId(req, res) {
    const { fileId } = req.params;
    const file = await fileRepository.getByFileId(fileId);

    if (!file) {
      throw createError(404, 'File not found');
    }

    res.json({ success: true, data: file });
  }

  /** DELETE /files/:fileId - Delete file */
  async deleteByFileId(req, res) {
    const { fileId } = req.params;
    const result = await fileRepository.deleteByFileId(fileId);
    res.json({ success: true, data: result });
  }

  /** GET /files/:fileId/content - Get file content */
  async getContent(req, res) {
    const { fileId } = req.params;
    const content = await fileRepository.getContent(fileId);

    res.set('Content-Type', content.contentType);
    res.set('Content-Length', content.size);
    content.body.pipe(res);
  }

  /** GET /files/:fileId/signed-url - Get signed URL */
  async getSignedUrl(req, res) {
    const { fileId } = req.params;
    const expiresIn = parseInt(req.query.expiresIn) || 3600;

    const url = await fileRepository.getSignedUrl(fileId, expiresIn);
    res.json({ success: true, data: { url, expiresIn } });
  }
}

export default new FileController();
