import mongoose, { Schema } from 'mongoose';

/**
 * Simple Chat Model for conversation history
 */
const ChatSchema = new Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'user',
      required: true,
      index: true,
    },
    // Optional summary for long conversations
    summary: {
      content: { type: String },
      lastMessageId: { type: String },
      tokenCount: { type: Number, default: 0 },
      updatedAt: { type: Date },
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
ChatSchema.index({ userId: 1, createdAt: -1 });
ChatSchema.index({ title: 'text' });

const Chat = mongoose.model('Chat', ChatSchema, 'HISTORY_CHATS');
export default Chat;
