/**
 * API Key Module
 *
 * Self-contained module for API key authentication.
 * Can be copied to other projects with minimal configuration.
 *
 * Dependencies:
 *   - mongoose (for MongoDB)
 *   - bcryptjs (for hashing)
 *   - @classytic/mongokit (optional, for repository pattern)
 *
 * Usage:
 *
 *   // In your app.js or routes setup:
 *   import { createApiKeyRoutes, apiKeyAuth } from './modules/api-key';
 *   import { protect } from './middleware/authMiddleware.js';
 *
 *   // Key management (requires JWT auth)
 *   app.use('/api/auth/api-keys', protect, createApiKeyRoutes());
 *
 *   // Protect routes with API key
 *   app.use('/api/jobs', apiKeyAuth, jobRoutes);
 *
 *   // Or use alongside JWT (either works)
 *   app.use('/api/jobs', eitherAuth, jobRoutes);
 */

export { default as apiKeyAuth } from './apiKey.middleware.js';
export { default as createApiKeyRoutes } from './apiKey.routes.js';
export { default as apiKeyService } from './apiKey.service.js';
export { default as apiKeyRepository } from './apiKey.repository.js';
export { default as ApiKeyModel } from './ApiKey.model.js';
