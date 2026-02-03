/**
 * Queue Types and Interfaces
 * ===========================
 * Common interface that all queue providers must implement
 */

/**
 * Base Queue interface
 * All queue providers (Memory, Bull, etc.) must implement these methods
 */
export class Queue {
  /**
   * Start the queue and begin processing jobs
   * @returns {Promise<void>}
   */
  async start() {
    throw new Error('start() must be implemented by queue provider');
  }

  /**
   * Stop the queue gracefully (wait for active jobs)
   * @returns {Promise<void>}
   */
  async stop() {
    throw new Error('stop() must be implemented by queue provider');
  }

  /**
   * Add a job to the queue
   * @param {Object} data - Job data
   * @param {Object} options - Job options (priority, delay, etc.)
   * @returns {Promise<string>} Job ID
   */
  async add(data, options = {}) {
    throw new Error('add() must be implemented by queue provider');
  }

  /**
   * Get job by ID
   * @param {string} jobId - Job ID
   * @returns {Promise<Object|null>} Job object or null
   */
  async getJob(jobId) {
    throw new Error('getJob() must be implemented by queue provider');
  }

  /**
   * Get queue size (number of pending jobs)
   * @returns {number} Queue size
   */
  size() {
    throw new Error('size() must be implemented by queue provider');
  }

  /**
   * Get queue statistics
   * @returns {Object} Queue stats
   */
  getStats() {
    throw new Error('getStats() must be implemented by queue provider');
  }

  /**
   * Close the queue (alias for stop)
   * @returns {Promise<void>}
   */
  async close() {
    return this.stop();
  }
}

/**
 * Job status enum
 */
export const JobStatus = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  RETRYING: 'retrying',
};

/**
 * Job object structure
 */
export class Job {
  constructor(data) {
    this.id = data.id;
    this.data = data.data || data;
    this.status = data.status || JobStatus.PENDING;
    this.progress = data.progress || 0;
    this.attempts = data.attempts || 0;
    this.maxAttempts = data.maxAttempts || 3;
    this.createdAt = data.createdAt || Date.now();
    this.startedAt = data.startedAt || null;
    this.completedAt = data.completedAt || null;
    this.error = data.error || null;
    this.result = data.result || null;
  }

  /**
   * Check if job can be retried
   * @returns {boolean}
   */
  canRetry() {
    return this.attempts < this.maxAttempts;
  }

  /**
   * Get job duration in milliseconds
   * @returns {number|null}
   */
  getDuration() {
    if (!this.startedAt) return null;
    const end = this.completedAt || Date.now();
    return end - this.startedAt;
  }
}
