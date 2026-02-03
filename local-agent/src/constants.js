/**
 * Shared Constants
 *
 * Centralized configuration values used across the agent.
 */
import path from 'path';
import os from 'os';

/** Directory for persistent browser data (cookies, storage) */
export const USER_DATA_DIR = path.join(os.homedir(), '.classytic', 'browser-data');

/** Default viewport dimensions */
export const DEFAULT_VIEWPORT = { width: 1280, height: 720 };

/** Default MCP server port */
export const DEFAULT_MCP_PORT = 5001;

/** Default WebSocket server port */
export const DEFAULT_WS_PORT = 5002;

/** Agent version */
export const VERSION = '1.0.0';
