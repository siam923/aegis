/**
 * Anthropic Claude model constants
 * Using the latest Claude 4.5 family models
 */

// Claude 4.5 Models (Latest family)
export const CLAUDE_MODELS = {
  // Haiku - Fast and cost-effective
  HAIKU: "claude-haiku-4-5",
  // Sonnet - Balanced performance
  SONNET: "claude-sonnet-4-5",
  // Opus - Most capable
  OPUS: "claude-opus-4-5",
} as const;

// Default models for different use cases
export const DEFAULT_CHAT_MODEL = CLAUDE_MODELS.SONNET;
export const DEFAULT_TITLE_MODEL = CLAUDE_MODELS.HAIKU;

export type ClaudeModelId = (typeof CLAUDE_MODELS)[keyof typeof CLAUDE_MODELS];
