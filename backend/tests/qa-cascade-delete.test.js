/**
 * QA Session Cascade Delete Tests
 * Tests that deleting a QA session properly cleans up steps, tests, and screenshot files (S3 + DB)
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { connectTestDb, disconnectTestDb, clearTestDb } from './setup/db.js';

// Mock S3 storage before imports
vi.mock('#src/lib/storage/s3.js', () => ({
  default: {
    upload: vi.fn(async (buffer, options) => ({
      fileId: `file-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      fileName: options.fileName || 'test-file',
      fileType: 'jpg',
      fileSize: buffer.length,
      fileUrl: 'https://test-bucket.s3.amazonaws.com/test-key',
      s3Key: `test-key-${Date.now()}`,
    })),
    delete: vi.fn(async () => ({ success: true })),
    deleteByPrefix: vi.fn(async () => ({ deleted: 1 })),
    getSignedUrl: vi.fn(async () => 'https://signed-url.example.com'),
    getContent: vi.fn(async () => ({ body: Buffer.from('test'), contentType: 'image/jpeg' })),
  },
}));

// Import after mocking
import s3Storage from '#src/lib/storage/s3.js';
import QaSession from '#src/modules/qa/models/QaSession.model.js';
import QaStep from '#src/modules/qa/models/QaStep.model.js';
import QaTest from '#src/modules/qa/models/QaTest.model.js';
import File from '#src/modules/storage/file.model.js';
import qaSessionRepository from '#src/modules/qa/repositories/qa-session.repository.js';
import qaStepRepository from '#src/modules/qa/repositories/qa-step.repository.js';
import qaTestRepository from '#src/modules/qa/repositories/qa-test.repository.js';
import fileRepository from '#src/modules/storage/file.repository.js';
import mongoose from 'mongoose';

describe('QA Session Cascade Delete', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    vi.clearAllMocks();
  });

  /**
   * Helper to create a QA session with steps and screenshot files
   */
  async function createSessionWithSteps(userId, stepCount = 3) {
    // Create session
    const session = await QaSession.create({
      userId,
      url: 'https://example.com',
      status: 'complete',
    });

    const steps = [];
    for (let i = 0; i < stepCount; i++) {
      // Create step
      const step = await QaStep.create({
        sessionId: session._id,
        stepNumber: i + 1,
        type: i === 0 ? 'navigate' : 'click',
        url: 'https://example.com',
        status: 'passed',
      });

      // Upload screenshot files (thumbnail + full)
      const thumbnailFile = await fileRepository.upload(
        Buffer.from(`thumbnail-${i}`),
        {
          fileName: `step-${i + 1}-thumb.jpg`,
          parentType: 'qa_step',
          parentId: step._id.toString(),
          metadata: { type: 'thumbnail', stepNumber: i + 1 },
        }
      );

      const fullFile = await fileRepository.upload(
        Buffer.from(`full-screenshot-${i}`),
        {
          fileName: `step-${i + 1}-full.jpg`,
          parentType: 'qa_step',
          parentId: step._id.toString(),
          metadata: { type: 'full', stepNumber: i + 1 },
        }
      );

      // Update step with file references
      await QaStep.findByIdAndUpdate(step._id, {
        screenshot: thumbnailFile.fileId,
        screenshotFull: fullFile.fileId,
      });

      steps.push(step);
    }

    return { session, steps };
  }

  describe('QaStep Repository with File Cleanup', () => {
    it('should delete step and its screenshot files', async () => {
      const userId = new mongoose.Types.ObjectId();
      const { session, steps } = await createSessionWithSteps(userId, 1);
      const step = steps[0];

      // Verify files exist
      const filesBefore = await File.find({ parentId: step._id.toString() });
      expect(filesBefore).toHaveLength(2); // thumbnail + full

      // Delete step
      await qaStepRepository.delete(step._id);

      // Verify step deleted
      const deletedStep = await QaStep.findById(step._id);
      expect(deletedStep).toBeNull();

      // Verify files cleaned up
      const filesAfter = await File.find({ parentId: step._id.toString() });
      expect(filesAfter).toHaveLength(0);
      expect(s3Storage.delete).toHaveBeenCalledTimes(2);
    });

    it('should delete all steps for session with file cleanup', async () => {
      const userId = new mongoose.Types.ObjectId();
      const { session, steps } = await createSessionWithSteps(userId, 3);

      // Verify setup: 3 steps, 6 files (2 per step)
      expect(await QaStep.countDocuments({ sessionId: session._id })).toBe(3);
      expect(await File.countDocuments({ parentType: 'qa_step' })).toBe(6);

      // Delete all steps for session
      await qaStepRepository.deleteBySessionId(session._id);

      // Verify cleanup
      expect(await QaStep.countDocuments({ sessionId: session._id })).toBe(0);
      expect(await File.countDocuments({ parentType: 'qa_step' })).toBe(0);
      expect(s3Storage.delete).toHaveBeenCalledTimes(6);
    });
  });

  describe('QaTest Repository', () => {
    it('should delete all tests for session', async () => {
      const userId = new mongoose.Types.ObjectId();
      const session = await QaSession.create({
        userId,
        url: 'https://example.com',
        status: 'complete',
      });

      // Create tests
      for (let i = 0; i < 3; i++) {
        await QaTest.create({
          sessionId: session._id,
          name: `Test ${i + 1}`,
          description: `Test description ${i + 1}`,
          code: `test('test ${i + 1}', () => {});`,
          status: 'generated',
        });
      }

      // Verify setup
      expect(await QaTest.countDocuments({ sessionId: session._id })).toBe(3);

      // Delete all tests
      await qaTestRepository.deleteBySessionId(session._id);

      // Verify cleanup
      expect(await QaTest.countDocuments({ sessionId: session._id })).toBe(0);
    });
  });

  describe('QaSession Repository - Full Cascade Delete', () => {
    it('should delete session with all steps, tests, and files', async () => {
      const userId = new mongoose.Types.ObjectId();

      // Create session with steps and files
      const { session } = await createSessionWithSteps(userId, 3);

      // Add tests
      for (let i = 0; i < 2; i++) {
        await QaTest.create({
          sessionId: session._id,
          name: `Test ${i + 1}`,
          code: `test('test', () => {});`,
          status: 'generated',
        });
      }

      // Verify setup
      expect(await QaSession.findById(session._id)).not.toBeNull();
      expect(await QaStep.countDocuments({ sessionId: session._id })).toBe(3);
      expect(await QaTest.countDocuments({ sessionId: session._id })).toBe(2);
      expect(await File.countDocuments({ parentType: 'qa_step' })).toBe(6);

      // Delete session with cascade
      await qaSessionRepository.deleteWithCascade(session._id);

      // Verify complete cleanup
      expect(await QaSession.findById(session._id)).toBeNull();
      expect(await QaStep.countDocuments({ sessionId: session._id })).toBe(0);
      expect(await QaTest.countDocuments({ sessionId: session._id })).toBe(0);
      expect(await File.countDocuments({ parentType: 'qa_step' })).toBe(0);
      expect(s3Storage.delete).toHaveBeenCalledTimes(6);
    });

    it('should clear session for retry (delete steps/tests/files, reset status)', async () => {
      const userId = new mongoose.Types.ObjectId();
      const { session } = await createSessionWithSteps(userId, 2);

      // Add test
      await QaTest.create({
        sessionId: session._id,
        name: 'Generated Test',
        code: 'test("test", () => {});',
        status: 'generated',
      });

      // Update session to complete
      await QaSession.findByIdAndUpdate(session._id, {
        status: 'complete',
        siteMap: { pages: ['/', '/about'] },
        completedAt: new Date(),
      });

      // Verify setup
      expect(await QaStep.countDocuments({ sessionId: session._id })).toBe(2);
      expect(await QaTest.countDocuments({ sessionId: session._id })).toBe(1);
      expect(await File.countDocuments({ parentType: 'qa_step' })).toBe(4);

      // Clear for retry
      const clearedSession = await qaSessionRepository.clearForRetry(session._id);

      // Verify session reset
      expect(clearedSession.status).toBe('created');
      expect(clearedSession.siteMap).toBeNull();
      expect(clearedSession.completedAt).toBeNull();

      // Verify steps, tests, files cleared
      expect(await QaStep.countDocuments({ sessionId: session._id })).toBe(0);
      expect(await QaTest.countDocuments({ sessionId: session._id })).toBe(0);
      expect(await File.countDocuments({ parentType: 'qa_step' })).toBe(0);
    });

    it('should delete all sessions for user with cascade cleanup', async () => {
      const userId = new mongoose.Types.ObjectId();

      // Create multiple sessions for user
      await createSessionWithSteps(userId, 2); // session 1: 2 steps, 4 files
      await createSessionWithSteps(userId, 3); // session 2: 3 steps, 6 files

      // Verify setup
      expect(await QaSession.countDocuments({ userId })).toBe(2);
      expect(await QaStep.countDocuments()).toBe(5);
      expect(await File.countDocuments({ parentType: 'qa_step' })).toBe(10);

      // Delete all user sessions
      await qaSessionRepository.deleteAllUserSessions(userId);

      // Verify complete cleanup
      expect(await QaSession.countDocuments({ userId })).toBe(0);
      expect(await QaStep.countDocuments()).toBe(0);
      expect(await File.countDocuments({ parentType: 'qa_step' })).toBe(0);
      expect(s3Storage.delete).toHaveBeenCalledTimes(10);
    });

    it('should not affect other users sessions', async () => {
      const user1 = new mongoose.Types.ObjectId();
      const user2 = new mongoose.Types.ObjectId();

      // Create sessions for both users
      await createSessionWithSteps(user1, 2);
      await createSessionWithSteps(user2, 2);

      // Verify setup
      expect(await QaSession.countDocuments({ userId: user1 })).toBe(1);
      expect(await QaSession.countDocuments({ userId: user2 })).toBe(1);
      expect(await File.countDocuments({ parentType: 'qa_step' })).toBe(8);

      // Delete only user1's sessions
      await qaSessionRepository.deleteAllUserSessions(user1);

      // Verify user1 cleaned up, user2 intact
      expect(await QaSession.countDocuments({ userId: user1 })).toBe(0);
      expect(await QaSession.countDocuments({ userId: user2 })).toBe(1);

      // user2 still has 4 files
      const remainingFiles = await File.countDocuments({ parentType: 'qa_step' });
      expect(remainingFiles).toBe(4);
    });
  });

  describe('File Query by Parent', () => {
    it('should find files by parentType and parentId', async () => {
      const userId = new mongoose.Types.ObjectId();
      const { steps } = await createSessionWithSteps(userId, 2);

      // Get files for first step
      const step1Files = await fileRepository.getByParent('qa_step', steps[0]._id.toString());
      expect(step1Files).toHaveLength(2);
      expect(step1Files[0].parentType).toBe('qa_step');

      // Get files for second step
      const step2Files = await fileRepository.getByParent('qa_step', steps[1]._id.toString());
      expect(step2Files).toHaveLength(2);
    });

    it('should delete files by multiple parentIds', async () => {
      const userId = new mongoose.Types.ObjectId();
      const { steps } = await createSessionWithSteps(userId, 3);

      const stepIds = steps.map(s => s._id.toString());

      // Delete files for all steps at once
      const result = await fileRepository.deleteByParentIds('qa_step', stepIds);

      expect(result.deleted).toBe(6);
      expect(s3Storage.delete).toHaveBeenCalledTimes(6);

      // Verify all files deleted
      const remainingFiles = await File.countDocuments({ parentType: 'qa_step' });
      expect(remainingFiles).toBe(0);
    });
  });
});
