/**
 * Test Runner Tool Handler
 *
 * Handles the run_playwright_tests tool call from the AI.
 * Instead of calling MCP (like browser tools), this calls
 * the local agent's /run-tests REST endpoint.
 *
 * Pattern: Same client-side execution as browser tools
 * but different transport (REST vs MCP JSON-RPC).
 *
 * @module lib/tools/browser/test-runner.handler
 */
import { isRunnerTool } from "./runner.definitions";
import type { QAProject } from "@/lib/tools/qa";

/** Local agent URL */
const LOCAL_AGENT_URL =
  process.env.NEXT_PUBLIC_LOCAL_AGENT_URL || "http://localhost:5001";

/**
 * Tool call structure from AI SDK onToolCall callback
 */
interface ToolCallParam {
  toolName: string;
  toolCallId: string;
  input?: unknown;
  dynamic?: boolean;
}

/**
 * addToolOutput function signature (matches AI SDK AbstractChat.addToolOutput)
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

/**
 * Context needed for test runner execution
 */
export interface TestRunnerHandlerContext {
  /** QA project data (contains files to send to runner) */
  project: QAProject | null;
  /** Callback when test run starts */
  onRunStart?: () => void;
  /** Callback when test run completes with results */
  onRunComplete?: (results: PlaywrightRunResult) => void;
}

/**
 * Playwright test run result
 */
export interface PlaywrightRunResult {
  success: boolean;
  phase: "install" | "test" | "setup" | "server";
  exitCode: number;
  stdout?: string;
  stderr?: string;
  summary?: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    duration: number;
  };
  testResults?: Array<{
    title: string;
    status: string;
    duration: number;
    error?: string;
  }>;
  duration?: number;
  timedOut?: boolean;
  error?: string;
}

/**
 * Handle test runner tool execution
 *
 * @param toolCall - Tool call from AI SDK onToolCall
 * @param addToolOutput - AI SDK addToolOutput function
 * @param context - Context with project data
 * @returns true if tool was handled, false if not a runner tool
 */
export async function handleTestRunnerToolCall(
  toolCall: ToolCallParam,
  addToolOutput: AddToolOutputFn,
  context: TestRunnerHandlerContext
): Promise<boolean> {
  const { toolName, toolCallId, input } = toolCall;

  if (!isRunnerTool(toolName)) {
    return false;
  }

  console.log(`[TestRunner] Executing: ${toolName}`, input);

  const { project, onRunStart, onRunComplete } = context;

  // Validate project exists with files
  if (!project || !project.files || project.files.length === 0) {
    addToolOutput({
      tool: toolName,
      toolCallId,
      state: "output-error",
      errorText:
        "No QA project found. Create a project with qa_scaffold_project first.",
    });
    return true;
  }

  onRunStart?.();

  try {
    const typedInput = (input as { testFilter?: string }) || {};

    // Call local agent REST endpoint
    const response = await fetch(`${LOCAL_AGENT_URL}/run-tests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        files: project.files.map((f) => ({
          path: f.path,
          content: f.content,
        })),
        testFilter: typedInput.testFilter,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const result: PlaywrightRunResult = await response.json();

    onRunComplete?.(result);

    // Build a summary for the AI
    const output = buildAISummary(result);

    console.log(
      `[TestRunner] Done: ${result.success ? "PASSED" : "FAILED"}`,
      result.summary
    );

    addToolOutput({
      tool: toolName,
      toolCallId,
      output,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Test execution failed";

    console.error(`[TestRunner] Error:`, message);

    // Check for connection errors
    const isConnectionError =
      message.includes("fetch") ||
      message.includes("ECONNREFUSED") ||
      message.includes("network");

    addToolOutput({
      tool: toolName,
      toolCallId,
      state: "output-error",
      errorText: isConnectionError
        ? `Browser MCP not running. Start it with: npx @classytic/browser-mcp`
        : message,
    });
  }

  return true;
}

/**
 * Build a structured summary for the AI to interpret
 */
function buildAISummary(result: PlaywrightRunResult): Record<string, unknown> {
  if (result.phase === "install") {
    return {
      status: "install_failed",
      message: "Failed to install dependencies",
      error: result.error || result.stderr,
    };
  }

  if (!result.summary) {
    return {
      status: result.success ? "passed" : "failed",
      message: result.success
        ? "All tests passed"
        : "Tests failed (could not parse results)",
      stdout: result.stdout?.slice(0, 1000),
      stderr: result.stderr?.slice(0, 1000),
    };
  }

  const { summary, testResults } = result;

  // Include failure details so AI can suggest fixes
  const failures = (testResults || [])
    .filter((t) => t.status === "failed" || t.status === "timedOut")
    .map((t) => ({
      test: t.title,
      status: t.status,
      error: t.error,
      duration: t.duration,
    }));

  return {
    status: result.success ? "passed" : "failed",
    summary: {
      total: summary.total,
      passed: summary.passed,
      failed: summary.failed,
      skipped: summary.skipped,
      duration: summary.duration,
    },
    failures: failures.length > 0 ? failures : undefined,
    message: result.success
      ? `All ${summary.total} tests passed (${summary.duration}ms)`
      : `${summary.failed} of ${summary.total} tests failed`,
  };
}
