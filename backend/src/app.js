import express from 'express';
import cors from 'cors';
import config from './config.js';
import { createRoutes } from './routes/index.js';
import { protect } from './middleware/authMiddleware.js';

/**
 * Creates and configures the Express application.
 * Separated from server lifecycle for proper --watch support.
 */
function createApp() {
  const app = express();

  // Trust proxy for correct client IP behind reverse proxy (Nginx, Cloudflare, etc.)
  app.set('trust proxy', true);

  app.use(cors({ origin: config.server.corsOrigin }));
  app.use(express.json());

  // --- API Routes ---
  app.use('/api', createRoutes({ protect }));

  // --- Health Check ---
  app.get('/api/health', (_req, res) =>
    res.status(200).json({ status: 'healthy', timestamp: new Date().toISOString() })
  );

  app.get('/', (_req, res) => res.send('QA Engine Backend Running'));

  return app;
}

/**
 * Initialize background services (workers)
 * Call this after server starts
 */
export async function initBackgroundServices() {
  const validationMode = process.env.VIDEO_PROCESSOR_VALIDATION || 'warn';

  try {
    console.log('[App] Background services initialized');
  } catch (error) {
    if (validationMode === 'strict') {
      console.error('[App] Workers init failed (STRICT mode):', error.message);
      throw error;
    }

    console.warn('[App] Workers init failed (non-fatal):', error.message);
  }
}

export default createApp;
