/**
 * Application Entry Point
 *
 * Bootstrap pattern for proper node --watch support:
 * 1. Connect to database
 * 2. Create app
 * 3. Start server with Socket.io
 * 4. Initialize QA services
 * 5. Register graceful shutdown (handles SIGTERM from --watch)
 */

import { createServer } from 'http';
import mongoose from 'mongoose';
import config from './config.js';
import createApp, { initBackgroundServices } from './app.js';

let server = null;

async function bootstrap() {
    // 1. Connect to database
    await mongoose.connect(config.db.uri, config.db.options);
    console.log('MongoDB Connected');

    // 2. Create Express app
    const app = createApp();

    // 3. Create HTTP server
    server = createServer(app);

    // 4. Start server
    server.listen(config.server.port, () => {
        console.log(`Backend running on http://localhost:${config.server.port}`);
    });

    // 5. Initialize background services
    await initBackgroundServices();

    return server;
}

// Graceful shutdown - critical for node --watch
async function shutdown(signal) {
    console.log(`\n${signal} received, shutting down...`);

    if (server) {
        server.close();
    }

    await mongoose.connection.close();
    console.log('Shutdown complete');
    process.exit(0);
}

// Handle termination signals (--watch sends SIGTERM)
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Global error handlers
process.on('unhandledRejection', (reason) => console.error('Unhandled Rejection:', reason));
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    if (config.isProd) process.exit(1);
});

// Start
bootstrap().catch((error) => {
    console.error('Failed to start:', error);
    process.exit(1);
});
