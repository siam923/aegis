import apiKeyService from './apiKey.service.js';

/**
 * API Key Authentication Middleware
 *
 * Verifies API key from X-API-Key header.
 * Sets req.user with { _id, isApiKey: true }
 *
 * Usage:
 *   router.post('/jobs', apiKeyAuth, createJob);
 *   router.post('/jobs', apiKeyAuth.optional, createJob); // Key optional
 */

const HEADER_NAME = 'x-api-key';

/**
 * Required API key authentication
 * Returns 401 if key is missing or invalid
 */
async function apiKeyAuth(req, res, next) {
    const apiKey = req.headers[HEADER_NAME];

    if (!apiKey) {
        return res.status(401).json({
            success: false,
            error: 'API key required. Use X-API-Key header.'
        });
    }

    try {
        const result = await apiKeyService.verifyApiKey(apiKey);

        if (!result) {
            return res.status(401).json({
                success: false,
                error: 'Invalid or revoked API key'
            });
        }

        // Set user context (compatible with JWT protect middleware)
        req.user = {
            _id: result.userId,
            isApiKey: true,
            apiKeyId: result.keyId,
            apiKeyName: result.keyName
        };

        next();
    } catch (error) {
        console.error('[ApiKeyAuth] Error:', error.message);
        return res.status(500).json({
            success: false,
            error: 'Authentication error'
        });
    }
}

/**
 * Optional API key authentication
 * Continues even if key is missing, but validates if present
 */
async function optionalApiKeyAuth(req, res, next) {
    const apiKey = req.headers[HEADER_NAME];

    if (!apiKey) {
        return next();
    }

    try {
        const result = await apiKeyService.verifyApiKey(apiKey);

        if (result) {
            req.user = {
                _id: result.userId,
                isApiKey: true,
                apiKeyId: result.keyId,
                apiKeyName: result.keyName
            };
        }

        next();
    } catch (error) {
        console.error('[ApiKeyAuth] Error:', error.message);
        next();
    }
}

// Attach optional as property for clean API
apiKeyAuth.optional = optionalApiKeyAuth;

export default apiKeyAuth;
