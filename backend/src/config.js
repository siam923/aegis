import 'dotenv/config';

const env = process.env.NODE_ENV || 'development';
const isDev = env === 'development' || env === 'dev';

/**
 * Centralized configuration for all backend services
 * Add new sections as you add workers/pipelines
 */
const config = {
    env,
    isDev,
    isProd: env === 'production',

    // ===========================================
    // Server
    // ===========================================
    server: {
        port: parseInt(process.env.PORT || '4000', 10),
        corsOrigin: process.env.CORS_ORIGIN || '*',
        baseUrl: process.env.APP_BASE_URL || 'http://localhost:3000',
    },

    // ===========================================
    // Database
    // ===========================================
    db: {
        uri: process.env.MONGO_URI || 'mongodb://localhost:27017/ai_hire',
        options: {
            maxPoolSize: isDev ? 10 : 50,
            serverSelectionTimeoutMS: 10000,
        },
    },

    // ===========================================
    // Authentication
    // ===========================================
    auth: {
        jwtSecret: process.env.JWT_SECRET || (isDev ? 'dev-secret' : undefined),
        jwtExpiry: process.env.JWT_EXPIRY || '7d',
    },

    // ===========================================
    // AWS / S3
    // ===========================================
    aws: {
        accessKeyId: process.env.AWS_SECRET_KEY_ID || process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_KEY_VAL || process.env.AWS_SECRET_ACCESS_KEY,
        region: process.env.REGION || process.env.AWS_REGION || 'us-east-1',
        s3: {
            bucket: process.env.S3_BUCKET_NAME,
            path: process.env.S3_BUCKET_PATH || 'qa/',
        },
    },

    // ===========================================
    // OpenAI (for realtime sessions)
    // ===========================================
    openai: {
        apiKey: process.env.OPENAI_API_KEY,
    },

    // ===========================================
    // Video Processing Pipeline
    // ===========================================
    videoProcessor: {
        // Validation mode: 'skip' | 'warn' | 'strict'
        // - skip: Don't check dependencies
        // - warn: Log warnings but continue (default)
        // - strict: Fail startup if FFmpeg missing
        validation: process.env.VIDEO_PROCESSOR_VALIDATION || 'warn',

        // Queue settings
        queue: {
            // Queue type: 'memory' | 'bull' | 'bullmq'
            type: process.env.VIDEO_QUEUE_TYPE || 'memory',
            concurrency: parseInt(process.env.VIDEO_QUEUE_CONCURRENCY || '2', 10),
        },

        // Redis (only used if queue.type is 'bull' or 'bullmq')
        // Supports both REDIS_URL or individual host/port/password
        redis: process.env.REDIS_URL
            ? { url: process.env.REDIS_URL }
            : {
                host: process.env.REDIS_HOST || 'localhost',
                port: parseInt(process.env.REDIS_PORT || '6379', 10),
                password: process.env.REDIS_PASSWORD,
            },

        // FFmpeg settings
        ffmpeg: {
            path: process.env.FFMPEG_PATH || 'ffmpeg',
        },

        // Temp directory for processing
        tempDir: process.env.VIDEO_TEMP_DIR || '/tmp/video-processor',
    },

    // ===========================================
    // Future: Data Pipeline
    // ===========================================
    // pipeline: {
    //     batchSize: parseInt(process.env.PIPELINE_BATCH_SIZE || '100', 10),
    // },

    // ===========================================
    // QA Agent (Vercel's agent-browser CLI)
    // Uses accessibility tree snapshots (93% less context)
    // @see https://github.com/vercel-labs/agent-browser
    // ===========================================
    qa: {
        anthropic: {
            apiKey: process.env.ANTHROPIC_API_KEY,
        },
        queue: {
            concurrency: parseInt(process.env.QA_QUEUE_CONCURRENCY || '2', 10),
        },
        browser: {
            // CDP connection to Browserless container
            wsEndpoint: process.env.BROWSER_WS_ENDPOINT || 'ws://localhost:3001?token=qa_dev_token',
        },
    },
};

// Validate critical config in production
if (config.isProd) {
    const required = [
        ['db.uri', config.db.uri],
        ['auth.jwtSecret', config.auth.jwtSecret],
        ['aws.accessKeyId', config.aws.accessKeyId],
        ['aws.secretAccessKey', config.aws.secretAccessKey],
        ['aws.s3.bucket', config.aws.s3.bucket],
    ];

    const missing = required.filter(([, val]) => !val).map(([key]) => key);
    if (missing.length > 0) {
        console.error(`Missing required config: ${missing.join(', ')}`);
        process.exit(1);
    }
}

export default config;
