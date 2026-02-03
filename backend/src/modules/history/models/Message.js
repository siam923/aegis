import mongoose, { Schema } from 'mongoose';
import { generateUUID } from '#src/utils/utils.js';

const AttachmentSchema = new Schema({
  file: { type: String, ref: 'Files', required: true },
  creator: { type: String, enum: ['user', 'ai'], required: true }
}, { _id: false });

const MessageSchema = new Schema(
  {
    id: {
      type: String,
      default: generateUUID,
      unique: true,
      required: true,
    },
    chatId: {
      type: String,
      ref: 'Chat',
      required: true,
      index: true,
    },
    role: {
      type: String,
      required: true,
      enum: ['system', 'user', 'assistant'],
    },
    // Text content for AI SDK UIMessage compatibility
    content: {
      type: String,
      default: '',
    },
    // AI SDK UIMessage parts array (text, image, tool-invocation, tool-result, etc.)
    parts: {
      type: Schema.Types.Mixed,
      required: true,
    },
    attachments: [AttachmentSchema],
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

MessageSchema.index({ chatId: 1, createdAt: 1 });

const Message = mongoose.model('Message', MessageSchema, 'HISTORY_MESSAGES');
export default Message;
