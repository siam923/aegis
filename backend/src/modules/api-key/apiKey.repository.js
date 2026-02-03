import { Repository } from '@classytic/mongokit';
import ApiKey from './ApiKey.model.js';

/**
 * API Key Repository
 *
 * Extends mongokit Repository for standard CRUD operations.
 * Adds custom methods for API key-specific queries.
 */
class ApiKeyRepository extends Repository {
    constructor() {
        super(ApiKey);
    }

    /**
     * Find active key by prefix (for verification)
     */
    async findActiveByPrefix(prefix) {
        return this.Model.findOne({
            keyPrefix: prefix,
            revokedAt: null,
            $or: [
                { expiresAt: null },
                { expiresAt: { $gt: new Date() } }
            ]
        });
    }

    /**
     * Get all keys for a user (excluding hash)
     */
    async findByUserId(userId) {
        return this.Model.find({ userId })
            .select('-keyHash')
            .sort({ createdAt: -1 });
    }

    /**
     * Revoke a key
     */
    async revoke(id) {
        return this.Model.findByIdAndUpdate(
            id,
            { revokedAt: new Date() },
            { new: true }
        ).select('-keyHash');
    }

    /**
     * Update last used timestamp
     */
    async updateLastUsed(id) {
        return this.Model.findByIdAndUpdate(id, { lastUsedAt: new Date() });
    }

    /**
     * Check if user owns the key
     */
    async isOwnedBy(keyId, userId) {
        const key = await this.Model.findOne({ _id: keyId, userId });
        return !!key;
    }
}

export default new ApiKeyRepository();
