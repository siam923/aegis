import mongoose, { Schema } from 'mongoose';

/**
 * Document/Artifact model for chat-generated content
 */
const DocumentSchema = new Schema(
  {
    id: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      default: '',
    },
    kind: {
      type: String,
      enum: ['text', 'code', 'image'],
      default: 'text',
    },
    chatId: {
      type: String,
      ref: 'Chat',
      required: true,
      index: true,
    },
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Files',
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

DocumentSchema.index({ chatId: 1, createdAt: -1 });

const Document = mongoose.model('Document', DocumentSchema, 'HISTORY_DOCUMENTS');
export default Document;
