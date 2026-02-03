import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import apiKeyRepo from './apiKey.repository.js';

/**
 * API Key Service
 *
 * Handles key generation, hashing, and verification.
 * Designed to be stateless and fast.
 */

const KEY_PREFIX = 'ak_';  // API Key prefix for identification
const KEY_LENGTH = 32;     // 32 bytes = 256 bits of entropy
const BCRYPT_ROUNDS = 10;

/**
 * Generate a cryptographically secure API key
 * Format: ak_<random_hex_string>
 */
function generateKey() {
    const randomBytes = crypto.randomBytes(KEY_LENGTH);
    return KEY_PREFIX + randomBytes.toString('hex');
}

/**
 * Extract prefix from key for fast lookup
 * Returns first 12 characters (ak_ + first 9 chars of random part)
 */
function extractPrefix(key) {
    return key.substring(0, 12);
}

/**
 * Hash a key for secure storage
 */
async function hashKey(key) {
    return bcrypt.hash(key, BCRYPT_ROUNDS);
}

/**
 * Verify a key against a hash
 */
async function verifyKey(key, hash) {
    return bcrypt.compare(key, hash);
}

/**
 * Create a new API key for a user
 * Returns the plain key ONCE - it cannot be retrieved later
 */
async function createKey(userId, name, expiresAt = null) {
    const plainKey = generateKey();
    const keyHash = await hashKey(plainKey);
    const keyPrefix = extractPrefix(plainKey);

    const apiKey = await apiKeyRepo.create({
        userId,
        name,
        keyHash,
        keyPrefix,
        expiresAt
    });

    // Return plain key only during creation
    return {
        id: apiKey._id,
        name: apiKey.name,
        key: plainKey,  // Only time the plain key is exposed
        keyPrefix,
        expiresAt: apiKey.expiresAt,
        createdAt: apiKey.createdAt
    };
}

/**
 * Verify an API key and return the associated user ID
 * Returns null if invalid/revoked/expired
 */
async function verifyApiKey(key) {
    // Validate format
    if (!key || !key.startsWith(KEY_PREFIX)) {
        return null;
    }

    const prefix = extractPrefix(key);

    // Find by prefix (fast indexed lookup)
    const apiKey = await apiKeyRepo.findActiveByPrefix(prefix);
    if (!apiKey) {
        return null;
    }

    // Verify the full key against hash
    const isValid = await verifyKey(key, apiKey.keyHash);
    if (!isValid) {
        return null;
    }

    // Update last used (fire and forget - don't await)
    apiKeyRepo.updateLastUsed(apiKey._id).catch(() => {});

    return {
        userId: apiKey.userId,
        keyId: apiKey._id,
        keyName: apiKey.name
    };
}

/**
 * List all keys for a user
 */
async function listUserKeys(userId) {
    return apiKeyRepo.findByUserId(userId);
}

/**
 * Revoke a key
 */
async function revokeKey(keyId, userId) {
    // Verify ownership
    const isOwner = await apiKeyRepo.isOwnedBy(keyId, userId);
    if (!isOwner) {
        return { success: false, error: 'Key not found or not owned by user' };
    }

    const revoked = await apiKeyRepo.revoke(keyId);
    return { success: true, key: revoked };
}

export default {
    createKey,
    verifyApiKey,
    listUserKeys,
    revokeKey
};
