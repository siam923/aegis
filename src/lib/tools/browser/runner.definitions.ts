/**
 * Test Runner Tool Definitions (AI SDK v6)
 *
 * Client-side tool definitions WITHOUT execute functions.
 * These tools run on the local agent via REST (not MCP).
 * The client receives tool calls via onToolCall and provides results
 * via addToolOutput — same pattern as browser tools.
 *
 * Separated from browser tools because they use a different
 * transport (REST POST to /run-tests vs MCP JSON-RPC).
 */
import { z } from "zod";

/**
 * Runner tools for AI SDK streamText
 *
 * These tools have NO execute function - they're executed client-side
 * by calling the local agent's /run-tests REST endpoint.
 */
export const runnerTools = {
  run_playwright_tests: {
    description:
      "Run the recorded Playwright test suite using the real Playwright test runner (npx playwright test). " +
      "This materializes all project files, installs dependencies, and executes tests with the CLI. " +
      "Returns structured results with pass/fail status per test. " +
      "Use this when the user asks to run, execute, or verify their tests.",
    inputSchema: z.object({
      testFilter: z
        .string()
        .optional()
        .describe(
          "Optional grep filter to run specific tests by name (e.g., 'login' to match test titles containing 'login')"
        ),
    }),
  },
};

/** Tool names for type safety */
export type RunnerToolName = keyof typeof runnerTools;

/** All runner tool names */
export const RUNNER_TOOL_NAMES = Object.keys(runnerTools) as RunnerToolName[];

/**
 * Check if a tool is a runner tool
 */
export function isRunnerTool(toolName: string): toolName is RunnerToolName {
  return RUNNER_TOOL_NAMES.includes(toolName as RunnerToolName);
}
