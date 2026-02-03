import { Router } from 'express';
import apiKeyService from './apiKey.service.js';

/**
 * API Key Routes
 *
 * All routes require JWT authentication (protect middleware).
 * Users manage their own API keys through these endpoints.
 *
 * Usage:
 *   import { createApiKeyRoutes } from './modules/api-key';
 *   app.use('/api/auth/api-keys', protect, createApiKeyRoutes());
 */

function createApiKeyRoutes() {
    const router = Router();

    /**
     * POST /api/auth/api-keys
     * Create a new API key
     * Body: { name: string, expiresInDays?: number }
     */
    router.post('/', async (req, res) => {
        try {
            const { name, expiresInDays } = req.body;

            if (!name || name.trim().length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'Key name is required'
                });
            }

            // Calculate expiration if provided
            let expiresAt = null;
            if (expiresInDays && expiresInDays > 0) {
                expiresAt = new Date();
                expiresAt.setDate(expiresAt.getDate() + expiresInDays);
            }

            const result = await apiKeyService.createKey(
                req.user._id,
                name.trim(),
                expiresAt
            );

            res.status(201).json({
                success: true,
                message: 'API key created. Save this key - it will not be shown again.',
                apiKey: result
            });
        } catch (error) {
            console.error('[ApiKey] Create error:', error.message);
            res.status(500).json({ success: false, error: error.message });
        }
    });

    /**
     * GET /api/auth/api-keys
     * List all API keys for the authenticated user
     */
    router.get('/', async (req, res) => {
        try {
            const keys = await apiKeyService.listUserKeys(req.user._id);

            res.json({
                success: true,
                apiKeys: keys
            });
        } catch (error) {
            console.error('[ApiKey] List error:', error.message);
            res.status(500).json({ success: false, error: error.message });
        }
    });

    /**
     * DELETE /api/auth/api-keys/:id
     * Revoke an API key
     */
    router.delete('/:id', async (req, res) => {
        try {
            const result = await apiKeyService.revokeKey(req.params.id, req.user._id);

            if (!result.success) {
                return res.status(404).json(result);
            }

            res.json({
                success: true,
                message: 'API key revoked',
                apiKey: result.key
            });
        } catch (error) {
            console.error('[ApiKey] Revoke error:', error.message);
            res.status(500).json({ success: false, error: error.message });
        }
    });

    return router;
}

export default createApiKeyRoutes;
