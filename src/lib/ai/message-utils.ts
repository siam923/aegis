/**
 * AI SDK Message Utilities
 *
 * Helpers for processing and transforming messages for AI SDK v6.
 * Handles edge cases discovered through troubleshooting:
 * - providerExecuted: null causing conversion errors
 * - Missing input field (required by Anthropic API)
 * - Object reference issues requiring deep clone
 *
 * AI SDK v6 format for tool parts:
 * - type: "tool-{toolName}" (e.g., "tool-browser_snapshot")
 * - state: "output-available" | "output-error" | etc.
 * - input: tool parameters (required, can be empty object)
 * - output: the result data
 *
 * @module lib/ai/message-utils
 * @see https://ai-sdk.dev/docs/troubleshooting/tool-invocation-missing-result
 * @see https://github.com/vercel/ai/issues/8061 (providerExecuted issue)
 */

/** Generic message part */
interface MessagePart {
  type: string;
  toolCallId?: string;
  input?: unknown;
  rawInput?: unknown;
  providerExecuted?: unknown;
  [key: string]: unknown;
}

/** Generic message with parts array (input - parts can be optional) */
interface MessageWithParts {
  role: string;
  parts?: MessagePart[];
  [key: string]: unknown;
}

/** Sanitized message with guaranteed parts array (output - parts always defined) */
export interface SanitizedMessage {
  role: string;
  parts: MessagePart[];
  [key: string]: unknown;
}

/**
 * Deep clone messages to avoid object reference issues
 *
 * AI SDK can have issues with object references when messages are reused.
 * JSON clone ensures clean objects for convertToModelMessages.
 *
 * @see https://github.com/vercel/ai/issues/8431
 */
function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Clean a single message part to fix known AI SDK issues
 *
 * Fixes:
 * - Remove providerExecuted: null (causes conversion errors)
 * - Ensure tool parts have input field (required by Anthropic API)
 * - Ensure toolCallId exists
 * - Handle null/undefined parts gracefully
 */
function cleanMessagePart(part: MessagePart): MessagePart {
  // Handle null/undefined parts
  if (!part || typeof part !== "object") {
    return { type: "text", text: "" };
  }

  const cleaned = { ...part };

  // Remove providerExecuted if null (causes errors in convertToModelMessages)
  // @see https://github.com/vercel/ai/issues/8061
  if ("providerExecuted" in cleaned && cleaned.providerExecuted === null) {
    delete cleaned.providerExecuted;
  }

  // For SDK format tool parts (type: "tool-{toolName}"), ensure input is set
  // Anthropic API requires input field for tool_use blocks, even if empty
  if (cleaned.type.startsWith("tool-")) {
    if (!("input" in cleaned) || cleaned.input === undefined || cleaned.input === null) {
      cleaned.input = ("rawInput" in cleaned) && cleaned.rawInput !== undefined && cleaned.rawInput !== null
        ? cleaned.rawInput
        : {};
    }
    // Ensure toolCallId exists
    if (!("toolCallId" in cleaned) || !cleaned.toolCallId) {
      cleaned.toolCallId = `generated-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
  }

  return cleaned;
}

/**
 * Check if a tool part has a complete result
 *
 * Tool parts with state "output-available" or "output-error" are complete.
 * All other states (input-streaming, input-available, approval-*) are incomplete.
 */
function isToolPartComplete(part: MessagePart): boolean {
  if (!part.type.startsWith("tool-")) {
    return true; // Not a tool part
  }
  const state = part.state as string | undefined;
  return state === "output-available" || state === "output-error";
}

/**
 * Check if a message has incomplete tool calls
 *
 * Returns true if the message has any tool parts without results.
 * These cause Anthropic API errors: "tool_use ids found without tool_result blocks"
 */
function hasIncompleteToolCalls(msg: MessageWithParts): boolean {
  if (!msg.parts || !Array.isArray(msg.parts)) {
    return false;
  }
  return msg.parts.some(
    (p) => p.type.startsWith("tool-") && !isToolPartComplete(p)
  );
}

/**
 * Sanitize messages for AI SDK v6 compatibility
 *
 * Handles edge cases:
 * 1. **providerExecuted: null** - Removes this field which causes conversion errors
 * 2. **Missing input** - Ensures all tool parts have input field (required by Anthropic)
 * 3. **Object references** - Deep clones to avoid reference issues
 * 4. **Incomplete tool calls** - Removes messages with tool calls that have no results
 *
 * @param messages - Array of UI messages to sanitize
 * @returns Sanitized messages safe for convertToModelMessages
 *
 * @example
 * ```ts
 * const rawMessages = [...previousMessages, currentMessage];
 * const sanitized = sanitizeMessages(rawMessages);
 * const modelMessages = await convertToModelMessages(sanitized);
 * ```
 */
export function sanitizeMessages<T extends MessageWithParts>(
  messages: T[],
): (T & SanitizedMessage)[] {
  // Handle empty or invalid input
  if (!messages || !Array.isArray(messages)) {
    return [];
  }

  // Deep clone to avoid object reference issues
  const cloned = deepClone(messages);

  // Process each message
  const processedMessages = cloned
    // Filter out messages with incomplete tool calls (causes Anthropic API errors)
    .filter((msg) => !hasIncompleteToolCalls(msg))
    .map((msg) => {
      if (!msg.parts || !Array.isArray(msg.parts)) {
        msg.parts = [];
        return msg;
      }

      // Filter out null/undefined parts and clean each part
      msg.parts = msg.parts
        .filter((p): p is MessagePart => p != null && typeof p === "object")
        .map(cleanMessagePart);

      return msg;
    }) as (T & SanitizedMessage)[];

  return processedMessages;
}

// ============================================================================
// Context Window Management
// ============================================================================

/** Default maximum messages to keep in context */
const DEFAULT_MAX_MESSAGES = 50;

/**
 * Truncate messages for context window management
 *
 * Keeps the first message (usually contains important context/system info)
 * and the most recent messages up to the limit.
 *
 * @param messages - Array of messages to truncate
 * @param maxMessages - Maximum number of messages to keep (default: 50)
 * @returns Truncated messages array
 *
 * @see https://ai-sdk.dev/docs/reference/ai-sdk-ui/prune-messages
 */
export function truncateMessages<T extends MessageWithParts>(
  messages: T[],
  maxMessages: number = DEFAULT_MAX_MESSAGES,
): T[] {
  if (messages.length <= maxMessages) {
    return messages;
  }

  // Keep first message (often contains context) + most recent messages
  const first = messages[0];
  const recent = messages.slice(-(maxMessages - 1));

  return [first, ...recent];
}

/**
 * Estimate token count for messages (rough approximation)
 *
 * Uses ~4 characters per token as a rough estimate.
 * For accurate counts, use a tokenizer like tiktoken.
 *
 * @param messages - Messages to estimate tokens for
 * @returns Estimated token count
 */
export function estimateTokenCount(messages: MessageWithParts[]): number {
  let charCount = 0;

  for (const msg of messages) {
    if (!msg.parts) continue;

    for (const part of msg.parts) {
      if (part.type === "text" && typeof part.text === "string") {
        charCount += part.text.length;
      } else if (part.type.startsWith("tool-")) {
        // Estimate tool content as JSON
        charCount += JSON.stringify(part).length;
      }
    }
  }

  // Rough estimate: ~4 characters per token
  return Math.ceil(charCount / 4);
}

/**
 * Truncate messages to fit within a token budget
 *
 * Removes oldest messages (except first) until under the token limit.
 *
 * @param messages - Messages to truncate
 * @param maxTokens - Maximum token budget (default: 100000 for Claude)
 * @returns Truncated messages within token budget
 */
export function truncateToTokenLimit<T extends MessageWithParts>(
  messages: T[],
  maxTokens: number = 100000,
): T[] {
  if (messages.length <= 2) {
    return messages;
  }

  let currentTokens = estimateTokenCount(messages);

  if (currentTokens <= maxTokens) {
    return messages;
  }

  // Keep first and last, remove from middle until under limit
  const result = [...messages];

  while (result.length > 2 && currentTokens > maxTokens) {
    // Remove second message (keep first for context)
    result.splice(1, 1);
    currentTokens = estimateTokenCount(result);
  }

  return result as T[];
}
