/**
 * AI SDK Utilities
 *
 * Centralized exports for AI SDK helper functions and utilities.
 * Import from "@/lib/ai" for all AI-related utilities.
 *
 * @module lib/ai
 *
 * @example
 * ```ts
 * import {
 *   sanitizeMessages,
 *   wrapScreenshotTool,
 *   DEFAULT_CHAT_MODEL,
 * } from "@/lib/ai";
 * ```
 */

// Model constants
export {
  CLAUDE_MODELS,
  DEFAULT_CHAT_MODEL,
  DEFAULT_TITLE_MODEL,
  type ClaudeModelId,
} from "./models";

// Message utilities
// Note: buildMessageParts is deprecated - use createUIMessageStream's onFinish
// which provides properly formatted messages in SDK format
export {
  sanitizeMessages,
  truncateMessages,
  truncateToTokenLimit,
  estimateTokenCount,
  type SanitizedMessage,
} from "./message-utils";

// Screenshot upload utilities
export {
  uploadScreenshotToS3,
  wrapScreenshotTool,
  type ScreenshotUploadOptions,
} from "./screenshot-upload";
