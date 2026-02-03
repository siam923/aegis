/**
 * S3 Storage - Unified S3 operations
 *
 * Simple API:
 *   - upload(file, options) - Upload file
 *   - delete(s3Key) - Delete file
 *   - getContent(s3Key) - Get file content
 *   - getSignedUrl(s3Key) - Get temporary signed URL
 *
 * Advanced API (for video/streaming):
 *   - initUploadStream(key) - Start multipart streaming upload
 *   - getFileStream(key, range) - Stream with HTTP Range support
 *   - uploadDirectory(dir, prefix) - Batch upload (HLS)
 */

import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { PassThrough } from 'stream';
import { createWriteStream, createReadStream } from 'fs';
import { stat, readdir } from 'fs/promises';
import { pipeline } from 'stream/promises';
import { v4 as uuidv4 } from 'uuid';
import mime from 'mime-types';
import path from 'path';
import config from '#src/config.js';

class S3Storage {
  constructor() {
    this.client = new S3Client({
      region: config.aws.region,
      credentials: {
        accessKeyId: config.aws.accessKeyId,
        secretAccessKey: config.aws.secretAccessKey,
      },
      maxAttempts: 5,
      retryMode: 'adaptive',
    });
    this.bucket = config.aws.s3.bucket;
    this.basePath = config.aws.s3.path || '';
    this.activeUploads = new Map();
  }

  // ===========================================================================
  // Simple File API
  // ===========================================================================

  /**
   * Upload file to S3
   * @param {Buffer|Object|string} file - Buffer, multer file, or URL
   * @param {Object} options - { fileName, metadata }
   */
  async upload(file, options = {}) {
    let buffer, fileName, contentType;

    if (Buffer.isBuffer(file)) {
      buffer = file;
      fileName = options.fileName || `file_${uuidv4()}`;
      contentType = this._getContentType(fileName);
    } else if (file?.buffer) {
      buffer = file.buffer;
      fileName = options.fileName || file.originalname;
      contentType = file.mimetype || this._getContentType(fileName);
    } else if (typeof file === 'string' && file.startsWith('http')) {
      const response = await fetch(file);
      if (!response.ok) throw new Error(`Failed to fetch: ${response.statusText}`);
      buffer = Buffer.from(await response.arrayBuffer());
      fileName = options.fileName || file.split('/').pop() || `file_${uuidv4()}`;
      contentType = response.headers.get('content-type') || this._getContentType(fileName);
    } else {
      throw new Error('Invalid file input');
    }

    const fileId = uuidv4();
    const ext = fileName.includes('.') ? '.' + fileName.split('.').pop() : '';
    const s3Key = `${this.basePath}${fileId}${ext}`;

    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: s3Key,
      Body: buffer,
      ContentType: contentType,
      Metadata: options.metadata || {},
    }));

    return {
      fileId,
      fileName,
      fileType: ext.replace('.', ''),
      fileSize: buffer.length,
      fileUrl: `https://${this.bucket}.s3.${config.aws.region}.amazonaws.com/${s3Key}`,
      s3Key,
    };
  }

  /**
   * Delete file from S3
   */
  async delete(s3Key) {
    await this.client.send(new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: s3Key,
    }));
    return { success: true };
  }

  /**
   * Delete multiple files by prefix (e.g., all files in a folder)
   */
  async deleteByPrefix(prefix) {
    let deleted = 0;
    let continuationToken;

    do {
      const listResponse = await this.client.send(new ListObjectsV2Command({
        Bucket: this.bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }));

      const objects = listResponse.Contents || [];
      if (objects.length > 0) {
        await this.client.send(new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: objects.map(obj => ({ Key: obj.Key })), Quiet: true },
        }));
        deleted += objects.length;
      }

      continuationToken = listResponse.NextContinuationToken;
    } while (continuationToken);

    return { deleted };
  }

  /**
   * Check if file exists
   */
  async exists(s3Key) {
    try {
      await this.client.send(new HeadObjectCommand({
        Bucket: this.bucket,
        Key: s3Key,
      }));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get file metadata
   */
  async getMetadata(s3Key) {
    const response = await this.client.send(new HeadObjectCommand({
      Bucket: this.bucket,
      Key: s3Key,
    }));
    return {
      size: response.ContentLength,
      contentType: response.ContentType,
      lastModified: response.LastModified,
    };
  }

  /**
   * Get file content
   */
  async getContent(s3Key) {
    const response = await this.client.send(new GetObjectCommand({
      Bucket: this.bucket,
      Key: s3Key,
    }));
    return {
      body: response.Body,
      contentType: response.ContentType,
      size: response.ContentLength,
    };
  }

  /**
   * Get signed URL for temporary access
   */
  async getSignedUrl(s3Key, expiresIn = 3600) {
    return await getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: s3Key }),
      { expiresIn }
    );
  }

  // ===========================================================================
  // Streaming API (for video/real-time recording)
  // ===========================================================================

  /**
   * Initialize multipart upload stream
   */
  initUploadStream(key, options = {}) {
    const passThrough = new PassThrough();
    const { contentType = 'application/octet-stream', metadata = {} } = options;

    const upload = new Upload({
      client: this.client,
      params: {
        Bucket: this.bucket,
        Key: key,
        Body: passThrough,
        ContentType: contentType,
        Metadata: metadata,
      },
      queueSize: 4,
      partSize: 5 * 1024 * 1024,
      leavePartsOnError: false,
    });

    this.activeUploads.set(key, {
      stream: passThrough,
      promise: upload.done(),
      bytesWritten: 0,
      startTime: Date.now(),
    });

    upload.on('httpUploadProgress', (p) => {
      const active = this.activeUploads.get(key);
      if (active) active.bytesWritten = p.loaded || 0;
    });

    return passThrough;
  }

  writeToStream(key, chunk) {
    const upload = this.activeUploads.get(key);
    return upload?.stream ? upload.stream.write(chunk) : false;
  }

  async completeUpload(key) {
    const upload = this.activeUploads.get(key);
    if (!upload) throw new Error(`No active upload for ${key}`);

    try {
      upload.stream.end();
      await upload.promise;
      return {
        key,
        location: `https://${this.bucket}.s3.${config.aws.region}.amazonaws.com/${key}`,
        size: upload.bytesWritten,
        success: true,
      };
    } finally {
      this.activeUploads.delete(key);
    }
  }

  abortUpload(key) {
    const upload = this.activeUploads.get(key);
    if (upload) {
      upload.stream.destroy(new Error('Upload aborted'));
      this.activeUploads.delete(key);
      return true;
    }
    return false;
  }

  /**
   * Get file stream with HTTP Range support (video seeking)
   */
  async getFileStream(s3Key, range = null) {
    const metadata = await this.getMetadata(s3Key);
    const fileSize = metadata.size;
    let start = 0, end = fileSize - 1;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      start = parseInt(parts[0], 10);
      end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    }

    const { Body, ContentType } = await this.client.send(new GetObjectCommand({
      Bucket: this.bucket,
      Key: s3Key,
      Range: `bytes=${start}-${end}`,
    }));

    return {
      stream: Body,
      headers: {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': ContentType || 'application/octet-stream',
      },
      statusCode: range ? 206 : 200,
    };
  }

  // ===========================================================================
  // Batch Operations (HLS/directory uploads)
  // ===========================================================================

  async downloadToFile(s3Key, localPath) {
    const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: s3Key }));
    await pipeline(response.Body, createWriteStream(localPath));
  }

  async uploadFile(localPath, s3Key) {
    const stats = await stat(localPath);
    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: s3Key,
      Body: createReadStream(localPath),
      ContentLength: stats.size,
      ContentType: this._getContentType(s3Key),
    }));
    return { key: s3Key, size: stats.size };
  }

  async uploadDirectory(localDir, s3Prefix, concurrency = 10) {
    const files = await this._collectFiles(localDir, s3Prefix);
    if (files.length === 0) return { files: 0, totalSize: 0 };

    let totalSize = 0;
    for (let i = 0; i < files.length; i += concurrency) {
      const batch = files.slice(i, i + concurrency);
      const results = await Promise.all(
        batch.map(({ localPath, s3Key }) => this.uploadFile(localPath, s3Key))
      );
      totalSize += results.reduce((sum, r) => sum + r.size, 0);
    }

    return { files: files.length, totalSize };
  }

  // ===========================================================================
  // Private Helpers
  // ===========================================================================

  _getContentType(fileName) {
    return mime.lookup(fileName) || 'application/octet-stream';
  }

  async _collectFiles(dir, prefix) {
    const files = [];
    const entries = await readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
      const localPath = path.join(dir, entry.name);
      const s3Key = `${prefix}/${entry.name}`;

      if (entry.isDirectory()) {
        files.push(...await this._collectFiles(localPath, s3Key));
      } else {
        files.push({ localPath, s3Key });
      }
    }

    return files;
  }
}

// Export singleton
const s3Storage = new S3Storage();
export default s3Storage;
export { S3Storage };
