/**
 * Central Routes Registry
 *
 * All API routes are registered here and exported for use in app.js
 */
import { Router } from 'express';

// Auth routes (public)
import authRoutes from './authRoutes.js';

// Module routes
import historyRoutes from '../modules/history/routes/routes.history.js';
import fileRoutes from '../modules/storage/file.routes.js';

/**
 * Create and configure all API routes
 * @param {Object} options - Route options
 * @param {Function} options.protect - Auth middleware for protected routes
 */
export function createRoutes({ protect }) {
  const router = Router();

  // --- Public Routes ---
  router.use('/auth', authRoutes);

  // --- Protected Routes (require authentication) ---
  router.use('/history', protect, historyRoutes);
  router.use('/files', protect, fileRoutes);

  return router;
}

// Export individual route creators for flexibility
export {
  authRoutes,
  historyRoutes,
  fileRoutes
};
