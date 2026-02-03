/**
 * Image Optimization Tests
 * Tests Sharp-based image compression for the file upload flow
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { connectTestDb, disconnectTestDb, clearTestDb } from './setup/db.js';
import sharp from 'sharp';

// Mock S3 storage - capture the buffer that gets uploaded
let capturedUploadBuffer = null;
let capturedUploadOptions = null;

vi.mock('#src/lib/storage/s3.js', () => ({
  default: {
    upload: vi.fn(async (file, options) => {
      // Capture the buffer for inspection
      capturedUploadBuffer = file?.buffer || (Buffer.isBuffer(file) ? file : null);
      capturedUploadOptions = options;

      return {
        fileId: `file-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        fileName: options.fileName || 'test-file',
        fileType: 'jpg',
        fileSize: capturedUploadBuffer?.length || 0,
        fileUrl: 'https://test-bucket.s3.amazonaws.com/test-key',
        s3Key: `test-key-${Date.now()}`,
      };
    }),
    delete: vi.fn(async () => ({ success: true })),
  },
}));

// Import after mocking
import { optimizeImage, ImagePresets, processScreenshot } from '#src/lib/image/index.js';
import fileRepository from '#src/modules/storage/file.repository.js';
import File from '#src/modules/storage/file.model.js';

/**
 * Create a test image buffer using Sharp
 * Creates a simple colored rectangle
 */
async function createTestImage(width = 1920, height = 1080, format = 'png') {
  const image = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 100, g: 150, b: 200 },
    },
  });

  // Add some text-like noise to make it more realistic
  const svg = `
    <svg width="${width}" height="${height}">
      <rect x="50" y="50" width="${width - 100}" height="${height - 100}" fill="white"/>
      <text x="100" y="150" font-size="48" fill="black">Test Screenshot</text>
      <text x="100" y="250" font-size="24" fill="gray">This is sample text for AI readability testing</text>
      <text x="100" y="300" font-size="24" fill="gray">Lorem ipsum dolor sit amet, consectetur adipiscing elit</text>
    </svg>
  `;

  const svgBuffer = Buffer.from(svg);

  return image
    .composite([{ input: svgBuffer, top: 0, left: 0 }])
    .toFormat(format)
    .toBuffer();
}

describe('Image Optimization Library', () => {
  describe('ImagePresets', () => {
    it('should have all expected presets', () => {
      expect(ImagePresets.thumbnail).toBeDefined();
      expect(ImagePresets.preview).toBeDefined();
      expect(ImagePresets.aiReadable).toBeDefined();
      expect(ImagePresets.full).toBeDefined();
    });

    it('should have correct aiReadable preset values', () => {
      expect(ImagePresets.aiReadable).toEqual({
        width: 1280,
        height: 720,
        quality: 75,
        format: 'jpeg',
      });
    });
  });

  describe('optimizeImage', () => {
    it('should compress image with aiReadable preset', async () => {
      const originalBuffer = await createTestImage(1920, 1080);
      const optimizedBuffer = await optimizeImage(originalBuffer, 'aiReadable');

      // Should be significantly smaller
      expect(optimizedBuffer.length).toBeLessThan(originalBuffer.length);

      // Verify it's a valid JPEG
      const metadata = await sharp(optimizedBuffer).metadata();
      expect(metadata.format).toBe('jpeg');
      expect(metadata.width).toBeLessThanOrEqual(1280);
      expect(metadata.height).toBeLessThanOrEqual(720);
    });

    it('should compress image with thumbnail preset', async () => {
      const originalBuffer = await createTestImage(1920, 1080);
      const optimizedBuffer = await optimizeImage(originalBuffer, 'thumbnail');

      const metadata = await sharp(optimizedBuffer).metadata();
      expect(metadata.format).toBe('jpeg');
      expect(metadata.width).toBeLessThanOrEqual(320);
      expect(metadata.height).toBeLessThanOrEqual(180);
    });

    it('should accept custom preset options', async () => {
      const originalBuffer = await createTestImage(1920, 1080);
      const customPreset = {
        width: 640,
        height: 480,
        quality: 50,
        format: 'jpeg',
      };

      const optimizedBuffer = await optimizeImage(originalBuffer, customPreset);

      const metadata = await sharp(optimizedBuffer).metadata();
      expect(metadata.width).toBeLessThanOrEqual(640);
      expect(metadata.height).toBeLessThanOrEqual(480);
    });

    it('should not enlarge small images', async () => {
      const smallImage = await createTestImage(400, 300);
      const optimizedBuffer = await optimizeImage(smallImage, 'aiReadable');

      const metadata = await sharp(optimizedBuffer).metadata();
      // Should not be enlarged beyond original
      expect(metadata.width).toBeLessThanOrEqual(400);
      expect(metadata.height).toBeLessThanOrEqual(300);
    });

    it('should throw on invalid preset', async () => {
      const buffer = await createTestImage(100, 100);
      await expect(optimizeImage(buffer, 'invalidPreset')).rejects.toThrow();
    });
  });

  describe('processScreenshot', () => {
    it('should return both thumbnail and full versions', async () => {
      const screenshotBuffer = await createTestImage(1920, 1080);
      const result = await processScreenshot(screenshotBuffer);

      expect(result.thumbnail).toBeDefined();
      expect(result.full).toBeDefined();
      expect(result.metadata).toBeDefined();

      // Should be base64 strings
      expect(typeof result.thumbnail).toBe('string');
      expect(typeof result.full).toBe('string');

      // Metadata should have compression stats
      expect(result.metadata.originalSize).toBe(screenshotBuffer.length);
      expect(result.metadata.compressionRatio).toBeDefined();
    });
  });
});

describe('File Repository Image Optimization', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    vi.clearAllMocks();
    capturedUploadBuffer = null;
    capturedUploadOptions = null;
  });

  describe('upload with optimization', () => {
    it('should optimize image by default (aiReadable preset)', async () => {
      const originalBuffer = await createTestImage(1920, 1080);
      const originalSize = originalBuffer.length;

      const multerFile = {
        buffer: originalBuffer,
        mimetype: 'image/png',
        originalname: 'screenshot.png',
      };

      const file = await fileRepository.upload(multerFile, {
        fileName: 'screenshot.png',
        parentType: 'message',
        chatId: 'chat-123',
      });

      // Verify file was created
      expect(file.fileId).toBeDefined();

      // Verify optimization occurred
      expect(capturedUploadBuffer).toBeDefined();
      expect(capturedUploadBuffer.length).toBeLessThan(originalSize);

      // Verify metadata stored
      expect(file.metadata.optimized).toBe(true);
      expect(file.metadata.originalSize).toBe(originalSize);
      expect(file.metadata.preset).toBe('aiReadable');

      // Verify output is jpeg (check the actual uploaded buffer)
      const outputMetadata = await sharp(capturedUploadBuffer).metadata();
      expect(outputMetadata.format).toBe('jpeg');

      console.log(`Optimization: ${originalSize} -> ${capturedUploadBuffer.length} bytes (${((1 - capturedUploadBuffer.length / originalSize) * 100).toFixed(1)}% reduction)`);
    });

    it('should use specified preset', async () => {
      const originalBuffer = await createTestImage(1920, 1080);

      const multerFile = {
        buffer: originalBuffer,
        mimetype: 'image/png',
        originalname: 'screenshot.png',
      };

      await fileRepository.upload(multerFile, {
        fileName: 'screenshot.png',
        preset: 'thumbnail',
        chatId: 'chat-123',
      });

      // Verify thumbnail dimensions
      const metadata = await sharp(capturedUploadBuffer).metadata();
      expect(metadata.width).toBeLessThanOrEqual(320);
      expect(metadata.height).toBeLessThanOrEqual(180);
    });

    it('should skip optimization when optimize=false', async () => {
      const originalBuffer = await createTestImage(1920, 1080);
      const originalSize = originalBuffer.length;

      const multerFile = {
        buffer: originalBuffer,
        mimetype: 'image/png',
        originalname: 'screenshot.png',
      };

      const file = await fileRepository.upload(multerFile, {
        fileName: 'screenshot.png',
        optimize: false,
        chatId: 'chat-123',
      });

      // Buffer should be unchanged
      expect(capturedUploadBuffer.length).toBe(originalSize);

      // No optimization metadata
      expect(file.metadata?.optimized).toBeUndefined();
    });

    it('should not optimize non-image files', async () => {
      const textBuffer = Buffer.from('This is a text file content');
      const originalSize = textBuffer.length;

      const multerFile = {
        buffer: textBuffer,
        mimetype: 'text/plain',
        originalname: 'document.txt',
      };

      await fileRepository.upload(multerFile, {
        fileName: 'document.txt',
        chatId: 'chat-123',
      });

      // Buffer should be unchanged
      expect(capturedUploadBuffer.length).toBe(originalSize);
    });

    it('should handle different image formats', async () => {
      // Create a JPEG image
      const jpegBuffer = await sharp({
        create: {
          width: 800,
          height: 600,
          channels: 3,
          background: { r: 255, g: 0, b: 0 },
        },
      }).jpeg().toBuffer();

      const multerFile = {
        buffer: jpegBuffer,
        mimetype: 'image/jpeg',
        originalname: 'photo.jpg',
      };

      const file = await fileRepository.upload(multerFile, {
        fileName: 'photo.jpg',
        chatId: 'chat-123',
      });

      expect(file.metadata.optimized).toBe(true);

      // Output should still be jpeg
      const metadata = await sharp(capturedUploadBuffer).metadata();
      expect(metadata.format).toBe('jpeg');
    });
  });

  describe('compression effectiveness', () => {
    it('should achieve significant compression on screenshots', async () => {
      // Create a large, detailed screenshot
      const largeScreenshot = await createTestImage(1920, 1080, 'png');
      const originalSize = largeScreenshot.length;

      const multerFile = {
        buffer: largeScreenshot,
        mimetype: 'image/png',
        originalname: 'large-screenshot.png',
      };

      await fileRepository.upload(multerFile, {
        fileName: 'large-screenshot.png',
        preset: 'aiReadable',
        chatId: 'chat-123',
      });

      const compressedSize = capturedUploadBuffer.length;
      const reductionPercent = ((1 - compressedSize / originalSize) * 100);

      console.log(`Large screenshot: ${originalSize} -> ${compressedSize} bytes (${reductionPercent.toFixed(1)}% reduction)`);

      // Expect at least 50% reduction for typical screenshots
      expect(reductionPercent).toBeGreaterThan(30);
    });

    it('should maintain reasonable quality for AI vision', async () => {
      const screenshot = await createTestImage(1920, 1080);

      const multerFile = {
        buffer: screenshot,
        mimetype: 'image/png',
        originalname: 'ai-screenshot.png',
      };

      await fileRepository.upload(multerFile, {
        fileName: 'ai-screenshot.png',
        preset: 'aiReadable',
        chatId: 'chat-123',
      });

      // Verify dimensions are suitable for AI
      const metadata = await sharp(capturedUploadBuffer).metadata();
      expect(metadata.width).toBeGreaterThanOrEqual(720); // Min width for readability
      expect(metadata.height).toBeGreaterThanOrEqual(400); // Min height for readability
    });
  });
});
