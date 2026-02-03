import crypto from 'crypto';
import config from '#src/config/index.js';

// Get encryption key from config
const ENCRYPTION_KEY = config.security.encryptionKey;
const ALGORITHM = 'aes-256-cbc';
const IV_LENGTH = 16; // For AES, this is always 16

/**
 * Encrypts text using AES-256-CBC
 * @param {string} text - The text to encrypt
 * @returns {string} - The encrypted text in format: iv:encryptedData
 */
export function encrypt(text) {
    if (!text) return null;
    
    try {
        // Ensure key is 32 bytes
        const key = Buffer.from(ENCRYPTION_KEY.padEnd(32, '0').substring(0, 32));
        
        // Generate random IV
        const iv = crypto.randomBytes(IV_LENGTH);
        
        // Create cipher with IV
        const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
        cipher.setAutoPadding(true);
        
        // Encrypt the text
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        
        // Return IV + encrypted data
        return iv.toString('hex') + ':' + encrypted;
    } catch (error) {
        console.error('Encryption error:', error);
        throw new Error('Failed to encrypt data');
    }
}

/**
 * Decrypts text using AES-256-CBC
 * @param {string} encryptedText - The encrypted text in format: iv:encryptedData
 * @returns {string} - The decrypted text
 */
export function decrypt(encryptedText) {
    if (!encryptedText) return null;
    
    try {
        // Ensure key is 32 bytes
        const key = Buffer.from(ENCRYPTION_KEY.padEnd(32, '0').substring(0, 32));
        
        // Split IV and encrypted data
        const parts = encryptedText.split(':');
        if (parts.length !== 2) {
            throw new Error('Invalid encrypted data format');
        }
        
        const iv = Buffer.from(parts[0], 'hex');
        const encryptedData = parts[1];
        
        // Create decipher with IV
        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
        decipher.setAutoPadding(true);
        
        // Decrypt the data
        let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        
        return decrypted;
    } catch (error) {
        console.error('Decryption error:', error);
        throw new Error('Failed to decrypt data');
    }
}

/**
 * Encrypts an object containing API keys
 * @param {Object} apiKeys - Object with API keys
 * @returns {Object} - Object with encrypted API keys
 */
export function encryptApiKeys(apiKeys) {
    const encrypted = {};
    
    for (const [key, value] of Object.entries(apiKeys)) {
        if (value && typeof value === 'string') {
            encrypted[key] = encrypt(value);
        } else {
            encrypted[key] = value;
        }
    }
    
    return encrypted;
}

/**
 * Decrypts an object containing encrypted API keys
 * @param {Object} encryptedApiKeys - Object with encrypted API keys
 * @returns {Object} - Object with decrypted API keys
 */
export function decryptApiKeys(encryptedApiKeys) {
    const decrypted = {};
    
    for (const [key, value] of Object.entries(encryptedApiKeys)) {
        if (value && typeof value === 'string') {
            try {
                decrypted[key] = decrypt(value);
            } catch (error) {
                console.error(`Failed to decrypt ${key}:`, error);
                decrypted[key] = null;
            }
        } else {
            decrypted[key] = value;
        }
    }
    
    return decrypted;
}

/**
 * Masks API key for logging (shows only first 4 and last 4 characters)
 * @param {string} apiKey - The API key to mask
 * @returns {string} - Masked API key
 */
export function maskApiKey(apiKey) {
    if (!apiKey || typeof apiKey !== 'string') return 'N/A';
    
    if (apiKey.length <= 8) {
        return '*'.repeat(apiKey.length);
    }
    
    return apiKey.substring(0, 4) + '*'.repeat(apiKey.length - 8) + apiKey.substring(apiKey.length - 4);
}

export default {
    encrypt,
    decrypt,
    encryptApiKeys,
    decryptApiKeys,
    maskApiKey
}; 