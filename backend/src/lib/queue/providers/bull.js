/**
 * BullMQ Queue Provider
 * =====================
 * Production-grade queue backed by Redis using BullMQ.
 *
 * Features:
 * - Persistent jobs (survive restarts)
 * - Distributed processing across multiple workers
 * - Built-in retries with exponential backoff
 * - Job priority and scheduling
 * - Dashboard support (bull-board)
 *
 * Requirements:
 * - npm install bullmq ioredis
 * - Redis server running
 *
 * Usage:
 * ```javascript
 * const queue = new BullQueue({
 *   name: 'video-processing',
 *   redis: {
 *     url: 'redis://localhost:6379'  // or { host, port, password }
 *   },
 *   concurrency: 4,
 *   onJob: async (data, job) => { ... }
 * });
 *
 * await queue.start();
 * await queue.add({ video: 'video.mp4' });
 * ```
 */

import { Queue as BaseQueue, JobStatus } from '../types.js';

export class BullQueue extends BaseQueue {
  constructor(options = {}) {
    super();

    this.name = options.name || 'default';
    this.concurrency = options.concurrency || 1;

    // Redis connection (support both URL and object format)
    if (options.redis?.url) {
      this.redis = options.redis.url;
    } else {
      this.redis = {
        host: options.redis?.host || 'localhost',
        port: options.redis?.port || 6379,
        password: options.redis?.password,
      };
    }

    // Callbacks
    this.onJob = options.onJob;
    this.onComplete = options.onComplete || (() => {});
    this.onError = options.onError || ((job, err) => console.error('[Queue] Error:', err));
    this.onProgress = options.onProgress || (() => {});

    // BullMQ instances
    this.queue = null;
    this.worker = null;
    this.isRunning = false;
  }

  /**
   * Start the queue and begin processing jobs
   */
  async start() {
    if (this.isRunning) return;

    if (!this.onJob || typeof this.onJob !== 'function') {
      throw new Error('onJob function is required');
    }

    // Dynamically import BullMQ (allows graceful fallback if not installed)
    const { Queue, Worker } = await import('bullmq');

    // Create queue
    this.queue = new Queue(this.name, {
      connection: this.redis,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000, // Start with 2 seconds, doubles each retry
        },
        removeOnComplete: {
          age: 3600, // Keep completed jobs for 1 hour
          count: 1000,
        },
        removeOnFail: {
          age: 24 * 3600, // Keep failed jobs for 24 hours
        },
      },
    });

    // Create worker
    this.worker = new Worker(
      this.name,
      async (job) => {
        try {
          // Call the job processor with data and job context
          const result = await this.onJob(job.data, {
            id: job.id,
            attemptsMade: job.attemptsMade,
            progress: (progress) => job.updateProgress(progress),
          });

          // Call onComplete callback
          await this.onComplete({ id: job.id, data: job.data }, result);

          return result;
        } catch (error) {
          // Call onError callback
          await this.onError({ id: job.id, data: job.data, attemptsMade: job.attemptsMade }, error);
          throw error; // Re-throw for BullMQ retry logic
        }
      },
      {
        connection: this.redis,
        concurrency: this.concurrency,
      }
    );

    // Event handlers
    this.worker.on('completed', (job) => {
      console.log(`[BullQueue/${this.name}] ✓ Job completed: ${job.id}`);
    });

    this.worker.on('failed', (job, err) => {
      console.error(`[BullQueue/${this.name}] ✗ Job failed: ${job?.id}`, err.message);
    });

    this.worker.on('error', (err) => {
      console.error(`[BullQueue/${this.name}] Worker error:`, err.message);
    });

    this.worker.on('progress', (job, progress) => {
      this.onProgress({ id: job.id, data: job.data }, progress);
    });

    this.isRunning = true;

    const redisInfo = typeof this.redis === 'string'
      ? this.redis
      : `${this.redis.host}:${this.redis.port}`;

    console.log(`[BullQueue/${this.name}] Started`);
    console.log(`[BullQueue/${this.name}]   Redis: ${redisInfo}`);
    console.log(`[BullQueue/${this.name}]   Concurrency: ${this.concurrency}`);
  }

  /**
   * Stop the queue gracefully (wait for active jobs)
   */
  async stop() {
    if (!this.isRunning) return;

    console.log(`[BullQueue/${this.name}] Stopping...`);

    await this.worker?.close();
    await this.queue?.close();

    this.isRunning = false;
    console.log(`[BullQueue/${this.name}] Stopped`);
  }

  /**
   * Add a job to the queue
   *
   * @param {Object} data - Job data
   * @param {Object} options - Job options
   * @param {number} options.priority - Job priority (1-100, higher = sooner)
   * @param {number} options.delay - Delay in ms before processing
   * @param {number} options.maxAttempts - Max retry attempts
   * @returns {Promise<string>} Job ID
   */
  async add(data, options = {}) {
    if (!this.queue) {
      throw new Error('Queue not started. Call start() first.');
    }

    const jobOptions = {
      priority: options.priority,
      delay: options.delay,
    };

    if (options.maxAttempts) {
      jobOptions.attempts = options.maxAttempts;
    }

    const jobName = options.id || `${this.name}-job`;
    const result = await this.queue.add(jobName, data, jobOptions);

    console.log(`[BullQueue/${this.name}] Added job: ${result.id}`);
    return result.id;
  }

  /**
   * Get job by ID
   *
   * @param {string} jobId - Job ID
   * @returns {Promise<Object|null>} Job object or null
   */
  async getJob(jobId) {
    if (!this.queue) return null;
    return this.queue.getJob(jobId);
  }

  /**
   * Get queue size (number of pending jobs)
   *
   * @returns {Promise<number>} Queue size
   */
  async size() {
    if (!this.queue) return 0;
    return this.queue.getWaitingCount();
  }

  /**
   * Get queue statistics
   *
   * @returns {Promise<Object>} Queue stats
   */
  async getStats() {
    if (!this.queue) {
      return {
        name: this.name,
        pending: 0,
        processing: 0,
        completed: 0,
        failed: 0,
      };
    }

    const [waiting, active, completed, failed] = await Promise.all([
      this.queue.getWaitingCount(),
      this.queue.getActiveCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
    ]);

    return {
      name: this.name,
      pending: waiting,
      processing: active,
      completed,
      failed,
    };
  }

  /**
   * Pause the queue (stop processing new jobs)
   */
  async pause() {
    if (!this.worker) return;
    await this.worker.pause();
    console.log(`[BullQueue/${this.name}] Paused`);
  }

  /**
   * Resume the queue (start processing jobs again)
   */
  async resume() {
    if (!this.worker) return;
    await this.worker.resume();
    console.log(`[BullQueue/${this.name}] Resumed`);
  }

  /**
   * Clean old jobs from Redis
   *
   * @param {number} grace - Grace period in milliseconds
   * @param {number} limit - Max number of jobs to clean
   * @param {string} type - Job type ('completed', 'failed', 'active')
   */
  async clean(grace = 3600 * 1000, limit = 1000, type = 'completed') {
    if (!this.queue) return;
    const cleaned = await this.queue.clean(grace, limit, type);
    console.log(`[BullQueue/${this.name}] Cleaned ${cleaned.length} ${type} jobs`);
    return cleaned;
  }

  /**
   * Obliterate the queue (delete all jobs and queue data)
   * ⚠️ Dangerous: Only use in development or for complete reset
   */
  async obliterate() {
    if (!this.queue) return;
    await this.queue.obliterate({ force: true });
    console.log(`[BullQueue/${this.name}] ⚠️  Queue obliterated`);
  }
}

export default BullQueue;
