import mongoose from 'mongoose';

/**
 * API Key Model
 *
 * Stores hashed API keys for programmatic access.
 * The actual key is only shown once during creation.
 */
const apiKeySchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },
    // Store only the hash, never the plain key
    keyHash: {
        type: String,
        required: true,
        unique: true
    },
    // Store prefix for identification (e.g., "ak_abc12...")
    keyPrefix: {
        type: String,
        required: true,
        index: true
    },
    lastUsedAt: {
        type: Date,
        default: null
    },
    expiresAt: {
        type: Date,
        default: null // null = never expires
    },
    revokedAt: {
        type: Date,
        default: null // null = active
    }
}, {
    timestamps: true
});

// Compound index for fast lookup
apiKeySchema.index({ keyPrefix: 1, revokedAt: 1 });

// Virtual for checking if key is active
apiKeySchema.virtual('isActive').get(function() {
    if (this.revokedAt) return false;
    if (this.expiresAt && this.expiresAt < new Date()) return false;
    return true;
});

// Ensure virtuals are included in JSON
apiKeySchema.set('toJSON', { virtuals: true });
apiKeySchema.set('toObject', { virtuals: true });

export default mongoose.model('ApiKey', apiKeySchema);
