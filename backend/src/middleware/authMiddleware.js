import jwt from 'jsonwebtoken';
import config from '#config';
import userRepo from '#repositories/UserRepository.js';
import { apiKeyService } from '#modules/api-key/index.js';

/**
 * JWT Bearer token authentication
 * Use: Authorization: Bearer <token>
 */
export const protect = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer')) {
        return res.status(401).json({ success: false, error: 'Not authorized, no token' });
    }

    try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, config.auth.jwtSecret);
        const user = await userRepo.getById(decoded.id);

        if (!user) {
            return res.status(401).json({ success: false, error: 'User not found' });
        }

        req.user = user;
        next();
    } catch (error) {
        console.error('[AuthMiddleware]', error.message);
        return res.status(401).json({ success: false, error: 'Not authorized, token failed' });
    }
};

/**
 * Combined auth: accepts either JWT Bearer token OR API key
 * Use: Authorization: Bearer <token> OR X-API-Key: ak_xxx
 *
 * Useful for endpoints that should work with both web UI (JWT) and API (key)
 */
export const eitherAuth = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    const apiKey = req.headers['x-api-key'];

    // Try API key first (faster check)
    if (apiKey) {
        try {
            const result = await apiKeyService.verifyApiKey(apiKey);
            if (result) {
                req.user = {
                    _id: result.userId,
                    isApiKey: true,
                    apiKeyId: result.keyId,
                    apiKeyName: result.keyName
                };
                return next();
            }
        } catch (error) {
            console.error('[EitherAuth] API key error:', error.message);
        }
    }

    // Try JWT Bearer token
    if (authHeader && authHeader.startsWith('Bearer')) {
        try {
            const token = authHeader.split(' ')[1];
            const decoded = jwt.verify(token, config.auth.jwtSecret);
            const user = await userRepo.getById(decoded.id);

            if (user) {
                req.user = user;
                return next();
            }
        } catch (error) {
            console.error('[EitherAuth] JWT error:', error.message);
        }
    }

    return res.status(401).json({
        success: false,
        error: 'Authentication required. Use Bearer token or X-API-Key header.'
    });
};

/**
 * Superadmin role check middleware
 * Must be used after protect or eitherAuth middleware
 */
export const requireSuperadmin = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const roles = req.user.roles || [];
    if (!roles.includes('superadmin')) {
        return res.status(403).json({ success: false, error: 'Superadmin access required' });
    }

    next();
};
