/**
 * Playwright Result Mapper
 *
 * Maps Playwright JSON reporter results back to QA test cases.
 * Uses the same sanitization logic as qa.codegen.ts and qa.templates.ts
 * to match Playwright test titles to QA test case names.
 *
 * @module lib/tools/browser/result-mapper
 */
import type { QATestCase, QAStepStatus, QATestCaseStatus } from "@/lib/tools/qa";
import type { PlaywrightRunResult } from "./test-runner.handler";

/**
 * Mapped result for a single test case
 */
export interface MappedTestCaseResult {
  testCaseId: string;
  testCaseName: string;
  status: QATestCaseStatus;
  /** Error message from Playwright if test failed */
  error?: string;
  /** Duration in ms from Playwright */
  duration?: number;
  /** Status to apply to all steps in this test case */
  stepStatus: QAStepStatus;
}

/**
 * Full mapping result
 */
export interface MappedRunResult {
  /** Mapped test cases with their results */
  mappedTestCases: MappedTestCaseResult[];
  /** Test results that couldn't be matched to a QA test case */
  unmappedResults: Array<{ title: string; status: string; error?: string }>;
  /** Overall success */
  success: boolean;
}

/**
 * Sanitize a name the same way as qa.codegen.ts and qa.templates.ts
 *
 * This must match the regex used in:
 * - qa.codegen.ts: `name.replace(/[^a-zA-Z0-9 ]/g, '')`
 * - qa.templates.ts: `name.replace(/[^a-zA-Z0-9 ]/g, '')`
 */
function sanitizeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9 ]/g, "");
}

/**
 * Map Playwright run results to QA test cases
 *
 * Playwright test titles match the sanitized QA test case names
 * because qa.templates.ts generates: `test('${sanitizedName}', ...)`
 *
 * @param results - Raw Playwright run result
 * @param testCases - QA test cases from the project
 * @returns Mapped results with test case associations
 */
export function mapPlaywrightResults(
  results: PlaywrightRunResult,
  testCases: QATestCase[]
): MappedRunResult {
  // No test results to map (install failure, parse error, etc.)
  if (!results.testResults || results.testResults.length === 0) {
    return {
      mappedTestCases: [],
      unmappedResults: [],
      success: results.success,
    };
  }

  // Build a lookup: sanitized name → test case
  const testCaseLookup = new Map<string, QATestCase>();
  for (const tc of testCases) {
    const sanitized = sanitizeName(tc.name).toLowerCase();
    testCaseLookup.set(sanitized, tc);
  }

  const mappedTestCases: MappedTestCaseResult[] = [];
  const unmappedResults: Array<{ title: string; status: string; error?: string }> = [];
  const matchedIds = new Set<string>();

  for (const testResult of results.testResults) {
    // Playwright title includes describe block prefix from test-runner.js
    // Format: "Describe Block > Test Name" (regular > from test-runner.js line 111)
    const titleParts = testResult.title.split(/ [>›] /);
    const testTitle = titleParts[titleParts.length - 1].trim();
    const normalizedTitle = testTitle.toLowerCase();

    // Try to find a matching test case
    const matchedTC = testCaseLookup.get(normalizedTitle);

    if (matchedTC && !matchedIds.has(matchedTC.testCaseId)) {
      matchedIds.add(matchedTC.testCaseId);

      const isPassed = testResult.status === "passed";
      const isFailed = testResult.status === "failed" || testResult.status === "timedOut";

      mappedTestCases.push({
        testCaseId: matchedTC.testCaseId,
        testCaseName: matchedTC.name,
        status: isPassed ? "passed" : isFailed ? "failed" : "pending",
        error: testResult.error,
        duration: testResult.duration,
        stepStatus: isPassed ? "passed" : isFailed ? "failed" : "pending",
      });
    } else {
      unmappedResults.push({
        title: testResult.title,
        status: testResult.status,
        error: testResult.error,
      });
    }
  }

  // Mark test cases that had no corresponding Playwright result as pending
  for (const tc of testCases) {
    if (!matchedIds.has(tc.testCaseId)) {
      mappedTestCases.push({
        testCaseId: tc.testCaseId,
        testCaseName: tc.name,
        status: "pending",
        stepStatus: "pending",
      });
    }
  }

  return {
    mappedTestCases,
    unmappedResults,
    success: results.success,
  };
}
