/**
 * Production-Ready Job Queue
 * ===========================
 * Independent queue library with automatic fallback:
 * - Production: BullMQ with Redis
 * - Development: In-memory queue
 * - Auto-fallback: If Redis unavailable, use memory
 *
 * Features:
 * - Configurable concurrency
 * - Job retry logic
 * - Progress tracking
 * - Graceful degradation
 *
 * Usage:
 * ```javascript
 * import { createQueue } from './lib/queue/index.js';
 *
 * const queue = await createQueue({
 *   name: 'video-processing',
 *   redis: {
 *     url: process.env.REDIS_URL,  // or { host, port, password }
 *   },
 *   concurrency: 2,
 *   onJob: async (job) => {
 *     // Process job
 *     return result;
 *   }
 * });
 *
 * await queue.add({ task: 'encode', video: 'video.mp4' });
 * await queue.close();
 * ```
 */

import { MemoryQueue } from './providers/memory.js';

/**
 * Create a queue with automatic provider selection
 *
 * @param {Object} options - Queue configuration
 * @param {string} options.name - Queue name
 * @param {Object} options.redis - Redis configuration (optional)
 * @param {string} options.redis.url - Redis URL (redis://...)
 * @param {string} options.redis.host - Redis host (alternative to URL)
 * @param {number} options.redis.port - Redis port
 * @param {string} options.redis.password - Redis password
 * @param {number} options.concurrency - Number of concurrent jobs (default: 1)
 * @param {Function} options.onJob - Job processor function
 * @param {Function} options.onComplete - Job completion callback (optional)
 * @param {Function} options.onError - Job error callback (optional)
 * @param {Function} options.onProgress - Job progress callback (optional)
 * @returns {Promise<Queue>} Queue instance
 */
export async function createQueue(options = {}) {
  const {
    name = 'default',
    redis = null,
    concurrency = 1,
    onJob,
    onComplete,
    onError,
    onProgress,
  } = options;

  if (!onJob || typeof onJob !== 'function') {
    throw new Error('onJob function is required');
  }

  // Try BullMQ if Redis config provided
  if (redis && (redis.url || redis.host)) {
    try {
      const { BullQueue } = await import('./providers/bull.js');

      console.log(`[Queue] Attempting BullMQ connection (${name})...`);
      const queue = new BullQueue({
        name,
        redis,
        concurrency,
        onJob,
        onComplete,
        onError,
        onProgress,
      });

      await queue.start();
      console.log(`[Queue] ✓ Using BullMQ (Redis)`);
      return queue;
    } catch (error) {
      console.warn(`[Queue] BullMQ unavailable: ${error.message}`);
      console.warn(`[Queue] Falling back to in-memory queue...`);
    }
  }

  // Fallback to in-memory queue
  console.log(`[Queue] Using in-memory queue (${name})`);
  const queue = new MemoryQueue({
    name,
    concurrency,
    onJob,
    onComplete,
    onError,
    onProgress,
  });

  await queue.start();
  console.log(`[Queue] ✓ In-memory queue ready`);
  return queue;
}

// Re-export providers for direct use
export { MemoryQueue } from './providers/memory.js';
export { BullQueue } from './providers/bull.js';

// Re-export types
export { Queue } from './types.js';
