import { Router } from 'express';
import auth from '#controllers/authController.js';
import { protect } from '#middleware/authMiddleware.js';
import { createApiKeyRoutes } from '#modules/api-key/index.js';

const router = Router();

router.post('/register', auth.register.bind(auth));
router.post('/login', auth.login.bind(auth));
router.get('/me', protect, auth.getProfile.bind(auth));

// API Key management (requires JWT auth)
router.use('/api-keys', protect, createApiKeyRoutes());

export default router;
