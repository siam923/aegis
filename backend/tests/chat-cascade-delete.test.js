/**
 * Chat Cascade Delete Tests
 * Tests that deleting a chat properly cleans up messages, documents, and files (S3 + DB)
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
import Chat from '#src/modules/history/models/Chat.js';
import Message from '#src/modules/history/models/Message.js';
import Document from '#src/modules/history/models/Document.js';
import File from '#src/modules/storage/file.model.js';
import chatRepository from '#src/modules/history/repositories/chat.repository.js';
import messageRepository from '#src/modules/history/repositories/message.repository.js';
import documentRepository from '#src/modules/history/repositories/document.repository.js';
import fileRepository from '#src/modules/storage/file.repository.js';
import mongoose from 'mongoose';

describe('Chat Cascade Delete', () => {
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

  describe('File Repository', () => {
    it('should upload file with parent tracking', async () => {
      const buffer = Buffer.from('test image data');
      const file = await fileRepository.upload(buffer, {
        fileName: 'test.jpg',
        parentType: 'message',
        parentId: 'msg-123',
        chatId: 'chat-123',
      });

      expect(file.fileId).toBeDefined();
      expect(file.parentType).toBe('message');
      expect(file.parentId).toBe('msg-123');
      expect(file.chatId).toBe('chat-123');
      expect(s3Storage.upload).toHaveBeenCalledOnce();
    });

    it('should delete files by parent', async () => {
      // Upload 2 files for same parent
      const buffer = Buffer.from('test');
      await fileRepository.upload(buffer, {
        fileName: 'file1.jpg',
        parentType: 'message',
        parentId: 'msg-123',
      });
      await fileRepository.upload(buffer, {
        fileName: 'file2.jpg',
        parentType: 'message',
        parentId: 'msg-123',
      });

      // Verify files exist
      const filesBefore = await File.find({ parentId: 'msg-123' });
      expect(filesBefore).toHaveLength(2);

      // Delete by parent
      const result = await fileRepository.deleteByParent('message', 'msg-123');

      expect(result.deleted).toBe(2);
      expect(s3Storage.delete).toHaveBeenCalledTimes(2);

      // Verify files deleted from DB
      const filesAfter = await File.find({ parentId: 'msg-123' });
      expect(filesAfter).toHaveLength(0);
    });

    it('should delete files by chatId', async () => {
      const buffer = Buffer.from('test');
      await fileRepository.upload(buffer, {
        fileName: 'file1.jpg',
        parentType: 'message',
        parentId: 'msg-1',
        chatId: 'chat-abc',
      });
      await fileRepository.upload(buffer, {
        fileName: 'file2.jpg',
        parentType: 'document',
        parentId: 'doc-1',
        chatId: 'chat-abc',
      });

      const result = await fileRepository.deleteByChatId('chat-abc');

      expect(result.deleted).toBe(2);
      expect(s3Storage.delete).toHaveBeenCalledTimes(2);
    });
  });

  describe('Message Repository with File Cleanup', () => {
    it('should delete message and its files', async () => {
      // Create message
      const message = await messageRepository.create({
        chatId: 'chat-123',
        role: 'user',
        parts: [{ type: 'text', text: 'Hello' }],
      });

      // Upload file for message
      const buffer = Buffer.from('attachment');
      await fileRepository.upload(buffer, {
        fileName: 'attachment.jpg',
        parentType: 'message',
        parentId: message.id,
      });

      // Verify file exists
      const filesBefore = await File.find({ parentId: message.id });
      expect(filesBefore).toHaveLength(1);

      // Delete message
      await messageRepository.deleteMessageById(message.id);

      // Verify message deleted
      const deletedMessage = await Message.findOne({ id: message.id });
      expect(deletedMessage).toBeNull();

      // Verify files cleaned up
      const filesAfter = await File.find({ parentId: message.id });
      expect(filesAfter).toHaveLength(0);
      expect(s3Storage.delete).toHaveBeenCalled();
    });

    it('should delete all messages for a chat with file cleanup', async () => {
      const chatId = 'chat-bulk-test';

      // Create multiple messages with files
      for (let i = 0; i < 3; i++) {
        const message = await messageRepository.create({
          chatId,
          role: i % 2 === 0 ? 'user' : 'assistant',
          parts: [{ type: 'text', text: `Message ${i}` }],
        });

        await fileRepository.upload(Buffer.from(`file-${i}`), {
          fileName: `file-${i}.jpg`,
          parentType: 'message',
          parentId: message.id,
        });
      }

      // Verify setup
      const messagesBefore = await Message.find({ chatId });
      const filesBefore = await File.find({ parentType: 'message' });
      expect(messagesBefore).toHaveLength(3);
      expect(filesBefore).toHaveLength(3);

      // Delete all messages for chat
      await messageRepository.deleteMessageByChatId(chatId);

      // Verify cleanup
      const messagesAfter = await Message.find({ chatId });
      const filesAfter = await File.find({ parentType: 'message' });
      expect(messagesAfter).toHaveLength(0);
      expect(filesAfter).toHaveLength(0);
      expect(s3Storage.delete).toHaveBeenCalledTimes(3);
    });
  });

  describe('Document Repository with File Cleanup', () => {
    it('should delete document and its files', async () => {
      // Create document
      const doc = await Document.create({
        id: 'doc-123',
        title: 'Test Document',
        content: 'Test content',
        kind: 'text',
        chatId: 'chat-123',
      });

      // Upload file for document
      await fileRepository.upload(Buffer.from('doc-file'), {
        fileName: 'doc-image.jpg',
        parentType: 'document',
        parentId: doc.id,
      });

      // Verify file exists
      const filesBefore = await File.find({ parentId: doc.id });
      expect(filesBefore).toHaveLength(1);

      // Delete document
      await documentRepository.deleteById(doc.id);

      // Verify cleanup
      const deletedDoc = await Document.findOne({ id: doc.id });
      const filesAfter = await File.find({ parentId: doc.id });
      expect(deletedDoc).toBeNull();
      expect(filesAfter).toHaveLength(0);
    });
  });

  describe('Chat Repository - Full Cascade Delete', () => {
    it('should delete chat with all messages, documents, and files', async () => {
      const userId = new mongoose.Types.ObjectId();
      const chatId = 'chat-cascade-test';

      // Create chat
      await chatRepository.getOrCreateChat({
        chatId,
        userId,
        title: 'Test Chat',
      });

      // Create messages with files
      const message1 = await messageRepository.create({
        chatId,
        role: 'user',
        parts: [{ type: 'text', text: 'Hello' }],
      });
      const message2 = await messageRepository.create({
        chatId,
        role: 'assistant',
        parts: [{ type: 'text', text: 'Hi there!' }],
      });

      await fileRepository.upload(Buffer.from('msg1-file'), {
        fileName: 'msg1.jpg',
        parentType: 'message',
        parentId: message1.id,
        chatId,
      });
      await fileRepository.upload(Buffer.from('msg2-file'), {
        fileName: 'msg2.jpg',
        parentType: 'message',
        parentId: message2.id,
        chatId,
      });

      // Create documents with files
      const doc = await Document.create({
        id: 'doc-cascade-test',
        title: 'Test Doc',
        content: 'Content',
        kind: 'text',
        chatId,
      });

      await fileRepository.upload(Buffer.from('doc-file'), {
        fileName: 'doc.jpg',
        parentType: 'document',
        parentId: doc.id,
        chatId,
      });

      // Verify setup
      expect(await Chat.findOne({ id: chatId })).not.toBeNull();
      expect(await Message.countDocuments({ chatId })).toBe(2);
      expect(await Document.countDocuments({ chatId })).toBe(1);
      expect(await File.countDocuments({ chatId })).toBe(3);

      // Delete chat with cascade
      await chatRepository.deleteByChatId(chatId);

      // Verify complete cleanup
      expect(await Chat.findOne({ id: chatId })).toBeNull();
      expect(await Message.countDocuments({ chatId })).toBe(0);
      expect(await Document.countDocuments({ chatId })).toBe(0);
      expect(await File.countDocuments({ chatId })).toBe(0);

      // S3 delete called for all files (3 by parent + potentially by chatId)
      expect(s3Storage.delete).toHaveBeenCalled();
    });

    it('should delete all user chats with cascade cleanup', async () => {
      const userId = new mongoose.Types.ObjectId();

      // Create multiple chats for user
      for (let i = 0; i < 2; i++) {
        const chatId = `user-chat-${i}`;
        await chatRepository.getOrCreateChat({ chatId, userId, title: `Chat ${i}` });

        const message = await messageRepository.create({
          chatId,
          role: 'user',
          parts: [{ type: 'text', text: `Message in chat ${i}` }],
        });

        await fileRepository.upload(Buffer.from(`file-${i}`), {
          fileName: `file-${i}.jpg`,
          parentType: 'message',
          parentId: message.id,
          chatId,
        });
      }

      // Verify setup
      expect(await Chat.countDocuments({ userId })).toBe(2);
      expect(await Message.countDocuments()).toBe(2);
      expect(await File.countDocuments()).toBe(2);

      // Delete all user chats
      await chatRepository.deleteAllUserChats(userId);

      // Verify cleanup
      expect(await Chat.countDocuments({ userId })).toBe(0);
      expect(await Message.countDocuments()).toBe(0);
      expect(await File.countDocuments()).toBe(0);
    });
  });
});
