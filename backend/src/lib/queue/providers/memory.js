/**
 * In-Memory Queue Provider
 * =========================
 * Simple in-memory queue for environments without Redis.
 * Handles concurrency, retries, and job tracking.
 *
 * Limitations:
 * - Jobs are lost on server restart
 * - No distributed processing (single process only)
 * - Memory-bound (don't queue thousands of jobs)
 *
 * For production with multiple workers, use BullMQ.
 */

import { Queue, JobStatus } from '../types.js';

export class MemoryQueue extends Queue {
  constructor(options = {}) {
    super();

    this.name = options.name || 'default';
    this.concurrency = options.concurrency || 1;
    this.maxSize = options.maxSize || 1000; // Prevent memory issues
    this.jobTimeout = options.jobTimeout || 10 * 60 * 1000; // Default 10 minutes

    // Callbacks
    this.onJob = options.onJob;
    this.onComplete = options.onComplete || (() => {});
    this.onError = options.onError || ((job, err) => console.error('[Queue] Error:', err));
    this.onProgress = options.onProgress || (() => {});

    // Job storage
    this.queue = []; // Pending jobs
    this.processing = new Map(); // Currently processing
    this.completed = new Map(); // Completed jobs (limited retention)
    this.failed = new Map(); // Failed jobs

    // State
    this.isRunning = false;
    this.activeWorkers = 0;

    // Cleanup old completed jobs periodically
    this.cleanupInterval = null;
  }

  /**
   * Start the queue and begin processing jobs
   */
  async start() {
    if (this.isRunning) return;

    if (!this.onJob || typeof this.onJob !== 'function') {
      throw new Error('onJob function is required');
    }

    this.isRunning = true;

    // Start cleanup interval (every 5 minutes)
    this.cleanupInterval = setInterval(() => this._cleanup(), 5 * 60 * 1000);

    console.log(`[MemoryQueue/${this.name}] Started with concurrency: ${this.concurrency}`);

    // Start initial workers
    this._startWorkers();
  }

  /**
   * Stop the queue gracefully (wait for active jobs)
   */
  async stop() {
    this.isRunning = false;

    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }

    // Wait for active jobs to complete (with timeout)
    const timeout = 30000; // 30 seconds
    const startTime = Date.now();

    while (this.activeWorkers > 0 && Date.now() - startTime < timeout) {
      await new Promise(r => setTimeout(r, 100));
    }

    console.log(`[MemoryQueue/${this.name}] Stopped. Active: ${this.activeWorkers}, Pending: ${this.queue.length}`);
  }

  /**
   * Add a job to the queue
   *
   * @param {Object} data - Job data
   * @param {Object} options - Job options
   * @param {number} options.priority - Job priority (higher = sooner)
   * @param {number} options.delay - Delay in ms before processing
   * @param {number} options.maxAttempts - Max retry attempts
   * @returns {Promise<string>} Job ID
   */
  async add(data, options = {}) {
    if (this.queue.length >= this.maxSize) {
      throw new Error(`Queue full (max ${this.maxSize} jobs)`);
    }

    const job = {
      id: options.id || `${this.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      data,
      status: JobStatus.PENDING,
      priority: options.priority || 0,
      delay: options.delay || 0,
      maxAttempts: options.maxAttempts || 3,
      attempts: 0,
      progress: 0,
      createdAt: Date.now(),
      startedAt: null,
      completedAt: null,
      error: null,
      result: null,
    };

    // Handle delayed jobs
    if (job.delay > 0) {
      setTimeout(() => {
        this.queue.push(job);
        this._startWorkers();
      }, job.delay);
    } else {
      this.queue.push(job);
      this._startWorkers();
    }

    console.log(`[MemoryQueue/${this.name}] Added job: ${job.id} (queue size: ${this.queue.length})`);

    return job.id;
  }

  /**
   * Get job by ID
   *
   * @param {string} jobId - Job ID
   * @returns {Promise<Object|null>} Job object or null
   */
  async getJob(jobId) {
    // Check all states
    const job = this.queue.find(j => j.id === jobId)
      || this.processing.get(jobId)
      || this.completed.get(jobId)
      || this.failed.get(jobId);

    return job || null;
  }

  /**
   * Get queue size (number of pending jobs)
   *
   * @returns {number} Queue size
   */
  size() {
    return this.queue.length;
  }

  /**
   * Get queue statistics
   *
   * @returns {Object} Queue stats
   */
  getStats() {
    return {
      name: this.name,
      pending: this.queue.length,
      processing: this.processing.size,
      completed: this.completed.size,
      failed: this.failed.size,
      activeWorkers: this.activeWorkers,
      maxWorkers: this.concurrency,
    };
  }

  // ===========================================================================
  // Private Methods
  // ===========================================================================

  _startWorkers() {
    if (!this.isRunning || !this.onJob) return;

    // Start workers up to concurrency limit
    while (this.activeWorkers < this.concurrency && this.queue.length > 0) {
      this._runWorker();
    }
  }

  async _runWorker() {
    this.activeWorkers++;

    while (this.isRunning && this.queue.length > 0) {
      // Get highest priority job
      const job = this._getNextJob();
      if (!job) break;

      this.processing.set(job.id, job);
      job.status = JobStatus.PROCESSING;
      job.startedAt = Date.now();
      job.attempts++;

      try {
        // Process the job with timeout
        const result = await this._runWithTimeout(
          () => this.onJob(job.data, job),
          this.jobTimeout,
          `Job ${job.id} timed out after ${this.jobTimeout / 1000}s`
        );

        // Job completed successfully
        job.status = JobStatus.COMPLETED;
        job.completedAt = Date.now();
        job.result = result;

        this.processing.delete(job.id);
        this.completed.set(job.id, job);

        await this.onComplete(job, result);

        console.log(`[MemoryQueue/${this.name}] ✓ Job completed: ${job.id}`);
      } catch (error) {
        console.error(`[MemoryQueue/${this.name}] ✗ Job failed: ${job.id}`, error.message);

        job.error = error.message;
        this.processing.delete(job.id);

        // Retry logic
        if (job.attempts < job.maxAttempts) {
          console.log(`[MemoryQueue/${this.name}] Retrying job ${job.id} (attempt ${job.attempts + 1}/${job.maxAttempts})`);
          job.status = JobStatus.PENDING;
          job.startedAt = null;
          this.queue.push(job); // Re-queue for retry
        } else {
          // Max attempts reached, mark as failed
          job.status = JobStatus.FAILED;
          job.completedAt = Date.now();
          this.failed.set(job.id, job);

          await this.onError(job, error);
        }
      }
    }

    this.activeWorkers--;
  }

  _getNextJob() {
    if (this.queue.length === 0) return null;

    // Sort by priority (higher first), then FIFO
    this.queue.sort((a, b) => {
      if (a.priority !== b.priority) return b.priority - a.priority;
      return a.createdAt - b.createdAt;
    });

    return this.queue.shift();
  }

  /**
   * Run a function with a timeout
   * @private
   */
  async _runWithTimeout(fn, timeout, timeoutMessage) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(timeoutMessage));
      }, timeout);

      Promise.resolve(fn())
        .then((result) => {
          clearTimeout(timer);
          resolve(result);
        })
        .catch((error) => {
          clearTimeout(timer);
          reject(error);
        });
    });
  }

  _cleanup() {
    const maxAge = 60 * 60 * 1000; // 1 hour
    const now = Date.now();

    let cleanedCount = 0;

    // Cleanup completed jobs older than maxAge
    for (const [id, job] of this.completed) {
      if (job.completedAt && now - job.completedAt > maxAge) {
        this.completed.delete(id);
        cleanedCount++;
      }
    }

    // Cleanup failed jobs older than maxAge
    for (const [id, job] of this.failed) {
      if (job.completedAt && now - job.completedAt > maxAge) {
        this.failed.delete(id);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.log(`[MemoryQueue/${this.name}] Cleaned up ${cleanedCount} old jobs`);
    }
  }
}

export default MemoryQueue;
