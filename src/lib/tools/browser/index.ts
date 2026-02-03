/**
 * Browser Tools - AI SDK v6 Client-Side Execution
 *
 * Tool definitions for browser automation and test execution.
 * All tools are executed client-side via onToolCall + addToolOutput pattern.
 *
 * Two categories:
 * 1. Browser tools - MCP-based (browser_navigate, browser_click, etc.)
 * 2. Runner tools - REST-based (run_playwright_tests)
 *
 * @example
 * ```ts
 * // Server: Use tools in streamText (no execute functions)
 * import { browserTools, runnerTools } from "@/lib/tools/browser";
 * streamText({ tools: { ...browserTools, ...runnerTools }, ... });
 *
 * // Client: Handle both tool types in onToolCall
 * import { useBrowserMcp, handleBrowserToolCall, handleTestRunnerToolCall } from "@/lib/tools/browser";
 *
 * const { callTool } = useBrowserMcp();
 * useChat({
 *   onToolCall: async ({ toolCall }) => {
 *     // Try runner tools first (REST), then browser tools (MCP)
 *     const handled = await handleTestRunnerToolCall(toolCall, addToolOutput, { project });
 *     if (!handled) await handleBrowserToolCall(toolCall, callTool, addToolOutput);
 *   },
 * });
 * ```
 *
 * @see https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage
 */

// Tool definitions (AI SDK v6 - no execute functions)
export {
  browserTools,
  BROWSER_TOOL_NAMES,
  type BrowserToolName,
} from "./browser.definitions";

// Runner tool definitions (AI SDK v6 - no execute, REST-based)
export {
  runnerTools,
  RUNNER_TOOL_NAMES,
  isRunnerTool,
  type RunnerToolName,
} from "./runner.definitions";

// Types (for reference)
export type {
  BrowserProvider,
  BrowserToolOptions,
  NavigateResult,
  SnapshotElement,
  SnapshotResult,
  ClickResult,
  TypeResult,
  ScrollResult,
  PressKeyResult,
  CloseResult,
  ToolResultOutput,
} from "./browser.types";

// Schemas (for validation if needed)
export { customSchemas, playwrightSchemas } from "./browser.schemas";

// Client-side MCP hook for tool execution
export { useBrowserMcp, type ToolResult } from "./use-browser-mcp";

// Tool call handler for useChat onToolCall (browser tools - MCP)
export {
  createBrowserToolHandler,
  handleBrowserToolCall,
  isBrowserTool,
  type BrowserToolHandlerContext,
} from "./browser.handler";

// Tool call handler for test runner tools (REST)
export {
  handleTestRunnerToolCall,
  type TestRunnerHandlerContext,
  type PlaywrightRunResult,
} from "./test-runner.handler";

// Result mapping (Playwright results → QA test cases)
export {
  mapPlaywrightResults,
  type MappedTestCaseResult,
  type MappedRunResult,
} from "./result-mapper";
