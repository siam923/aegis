"use client";

import { useState, useCallback } from "react";
import type { ToolResult, BrowserToolName } from "@/lib/tools/browser";
import type { QATestCase, QAStep } from "@/lib/tools/qa";

/** Browser tool call function type */
type CallToolFn = (
  toolName: BrowserToolName,
  input: Record<string, unknown>
) => Promise<ToolResult>;

interface UseTestRunnerOptions {
  /** Browser MCP callTool function - pass from useBrowserMcp() */
  callTool: CallToolFn;
  /** MCP connection error from useBrowserMcp() */
  mcpError?: string | null;
  onStepStart?: (stepId: string) => void;
  onStepComplete?: (stepId: string, status: "passed" | "failed", error?: string) => void;
  onTestCaseStart?: (testCaseId: string) => void;
  onTestCaseComplete?: (testCaseId: string, status: "passed" | "failed") => void;
  onRunComplete?: () => void;
}

/**
 * Hook for executing QA test cases via the local browser agent
 *
 * IMPORTANT: Pass callTool from useBrowserMcp() to share the MCP session
 * with AI tool calls. Creating a separate session causes "No valid session ID" errors.
 *
 * Supports running all test cases or a specific test case.
 * Steps within each test case are executed sequentially.
 */
export function useTestRunner(
  testCases: QATestCase[],
  options: UseTestRunnerOptions
) {
  const [currentStepId, setCurrentStepId] = useState<string | null>(null);
  const [runningTestCaseId, setRunningTestCaseId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const { callTool, mcpError } = options;

  const { onStepStart, onStepComplete, onTestCaseStart, onTestCaseComplete, onRunComplete } = options;

  /**
   * Execute a single step via the browser MCP
   */
  const executeStep = useCallback(
    async (step: QAStep): Promise<{ success: boolean; error?: string }> => {
      const { action, params } = step.metadata.qaStep;

      switch (action) {
        case "navigate":
          return callTool("browser_navigate", { url: params.value });

        case "click":
          return callTool("browser_click", { ref: params.selector });

        case "fill":
          return callTool("browser_type", { ref: params.selector, text: params.value || "" });

        case "press":
          return callTool("browser_press_key", { key: params.value || "Enter" });

        case "scroll":
          return callTool("browser_scroll", {
            direction: params.direction || "down",
            pixels: params.pixels || 300,
          });

        case "expect":
          return callTool("browser_snapshot", {});

        default:
          return { success: false, error: `Unknown action: ${action}` };
      }
    },
    [callTool]
  );

  /**
   * Run steps for a single test case
   * @returns true if all steps passed
   */
  const runTestCaseSteps = useCallback(
    async (testCase: QATestCase): Promise<boolean> => {
      setRunningTestCaseId(testCase.testCaseId);
      onTestCaseStart?.(testCase.testCaseId);

      let allPassed = true;

      for (const step of testCase.steps) {
        setCurrentStepId(step.id);
        onStepStart?.(step.id);

        try {
          const result = await executeStep(step);

          if (!result.success) {
            if (result.error?.includes("Not connected") || result.error?.includes("ECONNREFUSED")) {
              setConnectionError("Browser MCP not running. Start it with: npx @classytic/browser-mcp");
              onStepComplete?.(step.id, "failed", "Browser MCP server not connected");
              allPassed = false;
              break;
            }
            onStepComplete?.(step.id, "failed", result.error);
            allPassed = false;
            break;
          }

          onStepComplete?.(step.id, "passed");
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Unknown error";
          onStepComplete?.(step.id, "failed", errorMessage);
          allPassed = false;
          break;
        }
      }

      onTestCaseComplete?.(testCase.testCaseId, allPassed ? "passed" : "failed");
      return allPassed;
    },
    [executeStep, onStepStart, onStepComplete, onTestCaseStart, onTestCaseComplete]
  );

  /**
   * Run a specific test case by ID
   */
  const runTestCase = useCallback(
    async (testCaseId: string) => {
      if (isRunning) return;

      const testCase = testCases.find((tc) => tc.testCaseId === testCaseId);
      if (!testCase || testCase.steps.length === 0) return;

      setIsRunning(true);
      setConnectionError(null);

      await runTestCaseSteps(testCase);

      setCurrentStepId(null);
      setRunningTestCaseId(null);
      setIsRunning(false);
      onRunComplete?.();
    },
    [testCases, isRunning, runTestCaseSteps, onRunComplete]
  );

  /**
   * Run all test cases sequentially
   */
  const runAll = useCallback(async () => {
    if (isRunning || testCases.length === 0) return;

    setIsRunning(true);
    setConnectionError(null);

    for (const testCase of testCases) {
      if (testCase.steps.length === 0) continue;

      const passed = await runTestCaseSteps(testCase);

      // Stop on first failure (optional: could continue to next test case)
      if (!passed) break;
    }

    setCurrentStepId(null);
    setRunningTestCaseId(null);
    setIsRunning(false);
    onRunComplete?.();
  }, [testCases, isRunning, runTestCaseSteps, onRunComplete]);

  /**
   * Stop the current run
   */
  const stop = useCallback(() => {
    setIsRunning(false);
    setCurrentStepId(null);
    setRunningTestCaseId(null);
  }, []);

  return {
    runAll,
    runTestCase,
    stop,
    currentStepId,
    runningTestCaseId,
    isRunning,
    connectionError: connectionError || mcpError,
  };
}
