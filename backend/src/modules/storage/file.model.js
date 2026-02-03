import mongoose, { Schema } from 'mongoose';

/**
 * File model with parent tracking for cleanup
 *
 * Parent types:
 * - 'message' - File attached to a chat message
 * - 'document' - File attached to a document/artifact
 * - 'chat' - File associated with a chat (bulk cleanup)
 * - 'qa_step' - Screenshot for a QA step
 */
const FileSchema = new Schema(
  {
    fileId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    fileName: {
      type: String,
      trim: true,
    },
    fileType: {
      type: String,
      trim: true,
    },
    fileSize: {
      type: Number,
    },
    fileUrl: {
      type: String,
      trim: true,
    },
    s3Key: {
      type: String,
      trim: true,
    },
    // Parent reference for cleanup
    parentType: {
      type: String,
      enum: ['message', 'document', 'chat', 'qa_step'],
      index: true,
    },
    parentId: {
      type: String,
      index: true,
    },
    // Optional: track chat for bulk cleanup
    chatId: {
      type: String,
      index: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for efficient parent lookups
FileSchema.index({ parentType: 1, parentId: 1 });

const File = mongoose.model('File', FileSchema, 'STORAGE_FILES');
export default File;
