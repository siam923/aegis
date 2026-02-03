import { Repository } from '@classytic/mongokit';
import File from './file.model.js';
import s3Storage from '#src/lib/storage/s3.js';
import { optimizeImage, ImagePresets } from '#src/lib/image/index.js';
import createError from 'http-errors';

/**
 * FileRepository - Handles file storage with S3 integration and parent tracking
 */
class FileRepository extends Repository {
  constructor() {
    super(File, [], {
      defaultLimit: 20,
      maxLimit: 100,
    });
  }

  /**
   * Upload and create file record with parent tracking
   * @param {Buffer|Object} file - File to upload
   * @param {Object} options - Options including:
   *   - parentType, parentId, chatId - tracking
   *   - optimize: boolean - enable/disable image optimization (default: true for images)
   *   - preset: 'thumbnail' | 'preview' | 'aiReadable' | 'full' | custom object
   *   - metadata - custom metadata
   */
  async upload(file, options = {}) {
    let fileToUpload = file;
    let originalSize = null;

    // Check if file is an image and should be optimized
    const isImage = this._isImage(file);
    const shouldOptimize = isImage && options.optimize !== false;

    if (shouldOptimize) {
      const buffer = file?.buffer || (Buffer.isBuffer(file) ? file : null);
      if (buffer) {
        originalSize = buffer.length;
        const preset = options.preset || 'aiReadable';
        const optimizedBuffer = await optimizeImage(buffer, preset);

        // Create new file object with optimized buffer
        if (file?.buffer) {
          fileToUpload = {
            ...file,
            buffer: optimizedBuffer,
            // Update mimetype to jpeg since we convert to jpeg
            mimetype: 'image/jpeg',
          };
          // Update filename extension if needed
          if (options.fileName) {
            options.fileName = options.fileName.replace(/\.[^.]+$/, '.jpg');
          } else if (file.originalname) {
            fileToUpload.originalname = file.originalname.replace(/\.[^.]+$/, '.jpg');
          }
        } else {
          fileToUpload = optimizedBuffer;
          if (options.fileName) {
            options.fileName = options.fileName.replace(/\.[^.]+$/, '.jpg');
          }
        }

        console.log(`[FileRepo] Image optimized: ${originalSize} -> ${optimizedBuffer.length} bytes (${((1 - optimizedBuffer.length / originalSize) * 100).toFixed(1)}% reduction)`);
      }
    }

    const uploadResult = await s3Storage.upload(fileToUpload, options);

    const doc = await this.create({
      ...uploadResult,
      parentType: options.parentType,
      parentId: options.parentId,
      chatId: options.chatId,
      metadata: {
        ...options.metadata,
        ...(originalSize && {
          originalSize,
          optimized: true,
          preset: options.preset || 'aiReadable',
        }),
      },
    });

    return doc;
  }

  /**
   * Check if file is an image based on mimetype
   */
  _isImage(file) {
    const mimetype = file?.mimetype || '';
    return mimetype.startsWith('image/');
  }

  /**
   * Get file by fileId
   */
  async getByFileId(fileId) {
    return await this.getByQuery({ fileId }, { lean: true, throwOnNotFound: false });
  }

  /**
   * Delete file (from S3 and DB)
   */
  async delete(id, options = {}) {
    const file = await this.Model.findById(id).lean();
    if (!file) {
      throw createError(404, 'File not found');
    }

    await this._deleteFromS3(file.s3Key);
    return await super.delete(id, options);
  }

  /**
   * Delete by fileId
   */
  async deleteByFileId(fileId) {
    const file = await this.getByFileId(fileId);
    if (!file) {
      throw createError(404, 'File not found');
    }

    await this._deleteFromS3(file.s3Key);
    return await this.Model.deleteOne({ fileId });
  }

  /**
   * Delete all files for a parent (message, document, qa_step, etc.)
   */
  async deleteByParent(parentType, parentId) {
    const files = await this.Model.find({ parentType, parentId }).lean();

    // Delete from S3 in parallel
    await Promise.all(files.map(f => this._deleteFromS3(f.s3Key)));

    // Delete from DB
    const result = await this.Model.deleteMany({ parentType, parentId });
    return { deleted: result.deletedCount, files: files.length };
  }

  /**
   * Delete all files for a chat (bulk cleanup)
   */
  async deleteByChatId(chatId) {
    const files = await this.Model.find({ chatId }).lean();

    // Delete from S3 in parallel
    await Promise.all(files.map(f => this._deleteFromS3(f.s3Key)));

    // Delete from DB
    const result = await this.Model.deleteMany({ chatId });
    return { deleted: result.deletedCount, files: files.length };
  }

  /**
   * Delete files by multiple parent IDs (for batch deletion)
   */
  async deleteByParentIds(parentType, parentIds) {
    if (!parentIds || parentIds.length === 0) return { deleted: 0 };

    const files = await this.Model.find({
      parentType,
      parentId: { $in: parentIds }
    }).lean();

    // Delete from S3 in parallel
    await Promise.all(files.map(f => this._deleteFromS3(f.s3Key)));

    // Delete from DB
    const result = await this.Model.deleteMany({
      parentType,
      parentId: { $in: parentIds }
    });

    return { deleted: result.deletedCount, files: files.length };
  }

  /**
   * Get files by parent
   */
  async getByParent(parentType, parentId) {
    return await this.Model.find({ parentType, parentId }).lean();
  }

  /**
   * Get files by chat
   */
  async getByChatId(chatId) {
    return await this.Model.find({ chatId }).lean();
  }

  /**
   * Get file content from S3
   */
  async getContent(fileId) {
    const file = await this.getByFileId(fileId);
    if (!file || !file.s3Key) {
      throw createError(404, 'File not found');
    }
    return await s3Storage.getContent(file.s3Key);
  }

  /**
   * Get signed URL for file
   */
  async getSignedUrl(fileId, expiresIn = 3600) {
    const file = await this.getByFileId(fileId);
    if (!file || !file.s3Key) {
      throw createError(404, 'File not found');
    }
    return await s3Storage.getSignedUrl(file.s3Key, expiresIn);
  }

  /**
   * Helper to delete from S3 with error handling
   */
  async _deleteFromS3(s3Key) {
    if (!s3Key) return;
    try {
      await s3Storage.delete(s3Key);
    } catch (error) {
      console.warn(`Failed to delete from S3 (${s3Key}): ${error.message}`);
    }
  }
}

const fileRepository = new FileRepository();
export default fileRepository;
