"use client";

import { useState, useCallback } from "react";
import type { QAProject } from "@/lib/tools/qa";
import type { PlaywrightRunResult } from "@/lib/tools/browser/test-runner.handler";

/** Local agent URL */
const LOCAL_AGENT_URL =
  process.env.NEXT_PUBLIC_LOCAL_AGENT_URL || "http://localhost:5001";

interface UsePlaywrightRunnerOptions {
  /** Called when test run completes successfully (before state update) */
  onRunComplete?: (results: PlaywrightRunResult) => void;
}

/**
 * Hook for running Playwright tests via the local agent's /run-tests endpoint.
 *
 * This is for UI-initiated runs (the "Run with Playwright" button).
 * For AI-initiated runs, see test-runner.handler.ts which handles the
 * run_playwright_tests tool call.
 */
export function usePlaywrightRunner(
  project: QAProject | null,
  options?: UsePlaywrightRunnerOptions
) {
  const [isRunning, setIsRunning] = useState(false);
  const [results, setResults] = useState<PlaywrightRunResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  /**
   * Run all tests (or filtered by grep pattern)
   */
  const runTests = useCallback(
    async (testFilter?: string) => {
      if (isRunning) return;
      if (!project || !project.files || project.files.length === 0) {
        setError("No project files to run");
        return;
      }

      setIsRunning(true);
      setResults(null);
      setError(null);

      try {
        const response = await fetch(`${LOCAL_AGENT_URL}/run-tests`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            files: project.files.map((f) => ({
              path: f.path,
              content: f.content,
            })),
            testFilter,
            headed: true, // UI-initiated runs always show the browser
          }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        const result: PlaywrightRunResult = await response.json();
        setResults(result);
        options?.onRunComplete?.(result);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Test execution failed";

        if (
          message.includes("fetch") ||
          message.includes("ECONNREFUSED") ||
          message.includes("network")
        ) {
          setError(
            "Browser MCP not running. Start it with: npx @classytic/browser-mcp"
          );
        } else {
          setError(message);
        }
      } finally {
        setIsRunning(false);
      }
    },
    [project, isRunning, options]
  );

  /**
   * Clear results
   */
  const clearResults = useCallback(() => {
    setResults(null);
    setError(null);
  }, []);

  return {
    runTests,
    clearResults,
    isRunning,
    results,
    error,
  };
}
