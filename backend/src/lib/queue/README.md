# Production-Ready Job Queue

Independent, framework-agnostic job queue with automatic Redis/Memory fallback.

## Features

- ✅ **Auto Fallback** - Tries Redis/BullMQ, falls back to memory if unavailable
- ✅ **Redis URL Support** - Use `REDIS_URL` env var (Railway, Heroku, etc.)
- ✅ **Job Retries** - Automatic retry with exponential backoff
- ✅ **Concurrency Control** - Configure parallel job processing
- ✅ **Progress Tracking** - Real-time job progress updates
- ✅ **Event Callbacks** - onComplete, onError, onProgress hooks
- ✅ **Production Ready** - Used by video-processor in production

---

## Installation

```bash
# Optional: For Redis/BullMQ support
npm install bullmq ioredis
```

If BullMQ is not installed, queue automatically uses in-memory fallback.

---

## Quick Start

### Basic Usage (Auto Fallback)

```javascript
import { createQueue } from './lib/queue/index.js';

const queue = await createQueue({
  name: 'my-jobs',
  redis: {
    url: process.env.REDIS_URL  // Optional: Redis URL
  },
  concurrency: 2,
  onJob: async (data, job) => {
    console.log('Processing:', data);
    // Do work...
    return { status: 'done' };
  },
  onComplete: async (job, result) => {
    console.log('Completed:', job.id, result);
  },
  onError: async (job, error) => {
    console.error('Failed:', job.id, error.message);
  },
});

// Add jobs
await queue.add({ task: 'encode-video', file: 'video.mp4' });
await queue.add({ task: 'send-email', to: 'user@example.com' });

// Graceful shutdown
await queue.close();
```

### With Redis Configuration

```javascript
// Option 1: Redis URL (recommended for cloud services)
const queue = await createQueue({
  name: 'my-jobs',
  redis: {
    url: 'redis://localhost:6379'
  },
  concurrency: 4,
  onJob: async (data) => { /* ... */ }
});

// Option 2: Host/Port (traditional)
const queue = await createQueue({
  name: 'my-jobs',
  redis: {
    host: 'localhost',
    port: 6379,
    password: 'secret'
  },
  concurrency: 4,
  onJob: async (data) => { /* ... */ }
});
```

### Memory-Only (Development)

```javascript
const queue = await createQueue({
  name: 'my-jobs',
  // No redis config = memory queue
  concurrency: 2,
  onJob: async (data) => { /* ... */ }
});
```

---

## API Reference

### createQueue(options)

Creates and starts a queue with automatic provider selection.

**Options:**
- `name` (string) - Queue name (default: 'default')
- `redis` (object|null) - Redis configuration (optional)
  - `url` (string) - Redis URL (redis://...)
  - `host` (string) - Redis host
  - `port` (number) - Redis port
  - `password` (string) - Redis password
- `concurrency` (number) - Number of concurrent jobs (default: 1)
- `onJob` (function) - Job processor: `async (data, jobContext) => result`
- `onComplete` (function) - Completion callback: `async (job, result) => {}`
- `onError` (function) - Error callback: `async (job, error) => {}`
- `onProgress` (function) - Progress callback: `(job, progress) => {}`

**Returns:** `Promise<Queue>`

---

### Queue Methods

#### queue.add(data, options)

Add a job to the queue.

```javascript
await queue.add(
  { task: 'encode', video: 'video.mp4' },
  {
    priority: 10,       // Higher = processed sooner
    delay: 5000,        // Delay 5 seconds
    maxAttempts: 5,     // Retry up to 5 times
    id: 'custom-id'     // Custom job ID (optional)
  }
);
```

#### queue.getJob(jobId)

Get job by ID.

```javascript
const job = await queue.getJob('job-123');
console.log(job.status, job.progress);
```

#### queue.size()

Get number of pending jobs.

```javascript
const pending = await queue.size();  // or queue.size() for memory queue
```

#### queue.getStats()

Get queue statistics.

```javascript
const stats = await queue.getStats();
// {
//   name: 'my-jobs',
//   pending: 5,
//   processing: 2,
//   completed: 100,
//   failed: 3
// }
```

#### queue.stop() / queue.close()

Stop the queue gracefully (waits for active jobs).

```javascript
await queue.stop();  // or queue.close()
```

---

## Environment Variables

Configure via environment variables:

```bash
# Redis URL (Railway, Heroku, Render, etc.)
REDIS_URL=redis://default:password@redis.railway.app:6379

# Or individual settings
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=secret

# Queue settings
VIDEO_QUEUE_TYPE=bull       # 'memory' | 'bull' | 'bullmq'
VIDEO_QUEUE_CONCURRENCY=4
```

---

## Job Context

The `onJob` function receives job context as the second parameter:

```javascript
onJob: async (data, context) => {
  console.log('Job ID:', context.id);
  console.log('Attempts:', context.attemptsMade);

  // Report progress (0-100)
  context.progress(50);

  // Do work...
  await processVideo(data.file);

  context.progress(100);

  return { success: true };
}
```

---

## Job Lifecycle

```
┌─────────────┐
│   PENDING   │  Job added to queue
└──────┬──────┘
       ↓
┌─────────────┐
│ PROCESSING  │  Worker picks up job
└──────┬──────┘
       ↓
  ┌────┴────┐
  ↓         ↓
┌──────┐  ┌──────┐
│ DONE │  │ FAIL │  Job completes or fails
└──────┘  └───┬──┘
              ↓
        ┌──────────┐
        │  RETRY?  │  Retry if attempts < maxAttempts
        └─────┬────┘
              ↓
        Back to PENDING
```

---

## Examples

### Example 1: Video Processing Queue

```javascript
const videoQueue = await createQueue({
  name: 'video-processing',
  redis: { url: process.env.REDIS_URL },
  concurrency: 2,

  onJob: async (data, context) => {
    const { videoKey, duration } = data;

    // Download video
    context.progress(25);
    const video = await downloadFromS3(videoKey);

    // Encode HLS
    context.progress(50);
    const hls = await encodeHLS(video);

    // Upload results
    context.progress(75);
    await uploadToS3(hls);

    context.progress(100);
    return { hlsUrl: hls.masterPlaylist };
  },

  onComplete: async (job, result) => {
    await updateDatabase(job.data.videoId, { hlsUrl: result.hlsUrl });
  },

  onError: async (job, error) => {
    await notifyAdmin(`Video processing failed: ${job.id}`, error);
  },
});

// Enqueue video processing
await videoQueue.add({
  videoId: 'interview-123',
  videoKey: 's3://bucket/video.webm',
  duration: 120000
});
```

### Example 2: Email Queue

```javascript
const emailQueue = await createQueue({
  name: 'email-sender',
  redis: { url: process.env.REDIS_URL },
  concurrency: 10,  // Send 10 emails concurrently

  onJob: async (data) => {
    const { to, subject, body } = data;
    await sendEmail({ to, subject, body });
    return { sent: true, timestamp: Date.now() };
  },
});

// Enqueue emails
await emailQueue.add({
  to: 'user@example.com',
  subject: 'Welcome!',
  body: 'Thanks for signing up'
});
```

### Example 3: Analysis Queue with Priority

```javascript
const analysisQueue = await createQueue({
  name: 'analysis',
  redis: { url: process.env.REDIS_URL },
  concurrency: 4,

  onJob: async (data) => {
    const { interviewId, transcript } = data;

    // Run AI analysis
    const analysis = await analyzeInterview(transcript);

    return analysis;
  },

  onComplete: async (job, result) => {
    await saveAnalysis(job.data.interviewId, result);
  },
});

// High priority job (processed first)
await analysisQueue.add(
  { interviewId: '123', transcript: '...' },
  { priority: 100 }
);

// Normal priority job
await analysisQueue.add(
  { interviewId: '456', transcript: '...' },
  { priority: 50 }
);
```

---

## Queue Providers

The library includes two queue providers:

### 1. MemoryQueue
- **Use for:** Development, testing, single-server deployments
- **Pros:** No dependencies, instant startup, simple
- **Cons:** Jobs lost on restart, no distributed workers

### 2. BullQueue (BullMQ + Redis)
- **Use for:** Production, distributed workers, job persistence
- **Pros:** Jobs survive restarts, distributed processing, dashboard support
- **Cons:** Requires Redis, additional complexity

The library automatically selects the appropriate provider based on:
1. If Redis config provided → Try BullQueue
2. If BullQueue unavailable → Fall back to MemoryQueue
3. If no Redis config → Use MemoryQueue

---

## Production Deployment

### Railway / Render / Heroku

```bash
# .env
REDIS_URL=redis://default:password@redis.railway.app:6379
VIDEO_QUEUE_TYPE=bull
VIDEO_QUEUE_CONCURRENCY=4
```

### AWS / GCP / Azure

```bash
# .env
REDIS_HOST=your-redis-instance.cache.amazonaws.com
REDIS_PORT=6379
VIDEO_QUEUE_TYPE=bull
VIDEO_QUEUE_CONCURRENCY=4
```

### Docker Compose

```yaml
services:
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  app:
    build: .
    environment:
      REDIS_URL: redis://redis:6379
      VIDEO_QUEUE_TYPE: bull
```

---

## Monitoring

### Get Queue Stats

```javascript
setInterval(async () => {
  const stats = await queue.getStats();
  console.log('Queue stats:', stats);
  // { pending: 5, processing: 2, completed: 100, failed: 3 }
}, 60000); // Every minute
```

### BullMQ Dashboard (Optional)

Install [bull-board](https://github.com/felixmosh/bull-board) for a web UI:

```bash
npm install @bull-board/express
```

```javascript
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';

const serverAdapter = new ExpressAdapter();
createBullBoard({
  queues: [new BullMQAdapter(queue.queue)],  // Access internal BullMQ queue
  serverAdapter,
});

app.use('/admin/queues', serverAdapter.getRouter());
// Visit: http://localhost:4000/admin/queues
```

---

## Best Practices

### 1. Job Idempotency
Make jobs idempotent (safe to retry):

```javascript
onJob: async (data) => {
  // Check if already processed
  const existing = await getProcessedResult(data.id);
  if (existing) return existing;

  // Process
  const result = await process(data);

  // Save result
  await saveResult(data.id, result);

  return result;
}
```

### 2. Error Handling
Always handle errors gracefully:

```javascript
onJob: async (data) => {
  try {
    return await riskyOperation(data);
  } catch (error) {
    // Log error for debugging
    console.error('Job failed:', error);

    // Throw to trigger retry
    throw error;
  }
}
```

### 3. Timeouts
Add timeouts for long-running jobs:

```javascript
onJob: async (data) => {
  const timeout = 5 * 60 * 1000; // 5 minutes

  return Promise.race([
    processVideo(data),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Timeout')), timeout)
    )
  ]);
}
```

### 4. Graceful Shutdown
Always close the queue on shutdown:

```javascript
process.on('SIGTERM', async () => {
  console.log('Shutting down...');
  await queue.stop();
  process.exit(0);
});
```

---

## Troubleshooting

### Jobs Not Processing
- Check concurrency > 0
- Verify `onJob` function is provided
- Check for errors in logs

### Redis Connection Failed
- Verify Redis URL/host is correct
- Check firewall/network access
- Ensure Redis is running

### Memory Queue Filling Up
- Memory queue has max size (default: 1000)
- Use BullMQ for production
- Increase processing speed or concurrency

---

## License

MIT - Part of AI Hire backend system
