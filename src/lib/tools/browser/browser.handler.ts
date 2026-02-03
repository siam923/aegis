/**
 * Browser Tool Handler
 *
 * Handles browser tool execution in onToolCall callback.
 * Separates tool execution logic from UI component.
 *
 * Features:
 * - Screenshot processing: uploads base64 to S3, returns URL
 * - Proper AI SDK format for multi-modal tool results
 *
 * @module lib/tools/browser/browser.handler
 * @see https://ai-sdk.dev/docs/ai-sdk-core/tools#multi-modal-tool-results
 */
import type { BrowserToolName } from "./browser.definitions";
import { BROWSER_TOOL_NAMES } from "./browser.definitions";
import type { ToolResult } from "./use-browser-mcp";

/**
 * Tool call structure from AI SDK onToolCall callback
 * @see AI SDK TypedToolCall / InferUIMessageToolCall
 */
interface ToolCallParam {
  toolName: string;
  toolCallId: string;
  input?: unknown;
  dynamic?: boolean;
}

/**
 * addToolOutput function signature
 * Uses discriminated union to match AbstractChat.addToolOutput from AI SDK
 * @see ai/dist/index.d.ts AbstractChat.addToolOutput
 */
type AddToolOutputFn = (
  params:
    | {
        state?: "output-available";
        tool: string;
        toolCallId: string;
        output: unknown;
        errorText?: never;
      }
    | {
        state: "output-error";
        tool: string;
        toolCallId: string;
        output?: never;
        errorText: string;
      }
) => void | Promise<void>;

/** MCP callTool function signature */
type CallToolFn = (
  toolName: BrowserToolName,
  input: Record<string, unknown>
) => Promise<ToolResult>;

/**
 * Screenshot upload function signature
 * Used to upload base64 screenshots to S3 storage
 */
type UploadScreenshotFn = (base64Data: string) => Promise<string | null>;

/**
 * Handler context for additional processing
 * Provides upload capability for screenshots
 */
export interface BrowserToolHandlerContext {
  /** Upload screenshot to S3, returns URL or null on failure */
  uploadScreenshot?: UploadScreenshotFn;
}

/**
 * Check if a tool is a browser tool
 */
export function isBrowserTool(toolName: string): toolName is BrowserToolName {
  return BROWSER_TOOL_NAMES.includes(toolName as BrowserToolName);
}

/**
 * Process screenshot output: upload to S3 and return URL format
 *
 * Converts base64 image data to S3 URL for proper storage.
 * Returns AI SDK compatible format for multi-modal tool results.
 *
 * @see https://ai-sdk.dev/docs/ai-sdk-core/tools#multi-modal-tool-results
 */
async function processScreenshotOutput(
  output: unknown,
  uploadScreenshot?: UploadScreenshotFn
): Promise<unknown> {
  // Check if output is image data that needs processing
  if (typeof output !== "object" || output === null) {
    return output;
  }

  const result = output as Record<string, unknown>;

  // Already a URL format - no processing needed
  if (result.type === "image-url" && result.url) {
    return output;
  }

  // Base64 image data - upload to S3 if upload function provided
  if (result.type === "image" && result.data && typeof result.data === "string") {
    if (!uploadScreenshot) {
      console.warn("[Browser] No upload function provided, returning base64 data");
      return output;
    }

    console.log("[Browser] Uploading screenshot to S3...");
    const url = await uploadScreenshot(result.data);

    if (url) {
      console.log("[Browser] Screenshot uploaded:", url);
      // Return URL format for AI SDK
      return { type: "image-url", url };
    }

    console.warn("[Browser] Upload failed, returning base64 data");
    return output;
  }

  return output;
}

/**
 * Handle browser tool execution
 *
 * @param toolCall - Tool call from AI SDK onToolCall
 * @param callTool - MCP callTool function
 * @param addToolOutput - AI SDK addToolOutput function
 * @param context - Optional context with upload capability
 * @returns true if tool was handled, false if not a browser tool
 */
export async function handleBrowserToolCall(
  toolCall: ToolCallParam,
  callTool: CallToolFn,
  addToolOutput: AddToolOutputFn,
  context?: BrowserToolHandlerContext
): Promise<boolean> {
  const { toolName, toolCallId, input } = toolCall;

  // Skip non-browser tools (let other handlers deal with them)
  if (!isBrowserTool(toolName)) {
    return false;
  }

  console.log(`[Browser] Executing: ${toolName}`, input);

  const result = await callTool(
    toolName,
    (input as Record<string, unknown>) || {}
  );

  if (result.success) {
    let output = result.output;

    // Process screenshot output: upload to S3 and convert to URL format
    if (toolName === "browser_screenshot") {
      output = await processScreenshotOutput(output, context?.uploadScreenshot);
    }

    console.log(`[Browser] Success: ${toolName}`, output);
    addToolOutput({
      tool: toolName,
      toolCallId,
      output,
    });
  } else {
    console.error(`[Browser] Error: ${toolName}`, result.error);
    addToolOutput({
      tool: toolName,
      toolCallId,
      state: "output-error",
      errorText: result.error || "Tool execution failed",
    });
  }

  return true;
}

/**
 * Create onToolCall handler for useChat
 *
 * @example
 * ```ts
 * const { callTool } = useBrowserMcp();
 *
 * useChat({
 *   onToolCall: createBrowserToolHandler(callTool, addToolOutput, {
 *     uploadScreenshot: async (base64) => {
 *       const url = await FilesApi.uploadBase64Image({ base64Data: base64, chatId, token });
 *       return url;
 *     },
 *   }),
 * });
 * ```
 */
export function createBrowserToolHandler(
  callTool: CallToolFn,
  addToolOutput: AddToolOutputFn,
  context?: BrowserToolHandlerContext
) {
  return async ({ toolCall }: { toolCall: ToolCallParam }) => {
    // Skip dynamic tools
    if (toolCall.dynamic) {
      return;
    }

    const handled = await handleBrowserToolCall(toolCall, callTool, addToolOutput, context);

    // If not handled and not a known tool, log warning
    // Don't error - could be a server tool or future client tool
    if (!handled) {
      console.warn(`[ToolCall] Unhandled client tool: ${toolCall.toolName}`);
    }
  };
}
