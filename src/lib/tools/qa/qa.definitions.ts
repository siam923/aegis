/**
 * QA Tool Definitions (AI SDK v6)
 *
 * Server-side tools WITH execute functions.
 * These tools manage the QA test project (scaffold, record steps, manage files).
 */
import { z } from "zod";

/**
 * QA tools for AI SDK streamText
 *
 * These tools have execute functions and run server-side.
 * They manage the test project stored in the database.
 */
export const qaToolSchemas = {
  qa_scaffold_project: {
    description:
      "Create a new Playwright test project. Call this ONCE at the start of a QA testing session. " +
      "This creates the project structure with config, package.json, and base files.",
    inputSchema: z.object({
      projectName: z.string().describe("Name for the test project (e.g., 'Login Flow Test')"),
      baseUrl: z.string().describe("Base URL for the application being tested (e.g., 'https://app.example.com')"),
    }),
  },

  qa_create_test_case: {
    description:
      "Create a new test case within the project. Each test case represents a separate test scenario " +
      "(e.g., 'Login with valid credentials', 'Checkout with credit card'). " +
      "Call this before recording steps for a new test scenario. Returns a testCaseId to use with qa_record_step.",
    inputSchema: z.object({
      name: z.string().describe("Name for the test case (e.g., 'Login with valid credentials', 'Checkout flow')"),
      description: z.string().optional().describe("Optional description of what the test case validates"),
    }),
  },

  qa_record_step: {
    description:
      "Record a test step after performing a browser action. " +
      "Call this after each browser_navigate, browser_click, browser_type, etc. " +
      "IMPORTANT: Provide the testCaseId from qa_create_test_case to associate this step with a test case. " +
      "Use meaningful titles like 'Enter email' not 'Type in @e3'.",
    inputSchema: z.object({
      testCaseId: z.string().describe("ID of the test case to add this step to (from qa_create_test_case result)"),
      title: z.string().describe("Human-readable step title (e.g., 'Click Login Button')"),
      action: z
        .enum(["navigate", "click", "fill", "press", "expect", "scroll"])
        .describe("The type of action"),
      selector: z
        .string()
        .optional()
        .describe("CSS selector for the element (prefer data-testid, name, or role)"),
      value: z
        .string()
        .optional()
        .describe("Value for the action (URL for navigate, text for fill/type, key for press)"),
      assertion: z
        .string()
        .optional()
        .describe("Playwright assertion method for expect (e.g., 'toBeVisible()', 'toHaveText(\"Welcome\")')"),
      frame: z
        .string()
        .optional()
        .describe("CSS selector for the iframe if the element is inside one (from snapshot [iframe: ...] section)"),
    }),
  },

  qa_read_file: {
    description:
      "Read the latest content of a file in the test project. " +
      "Use this to inspect current file content before making changes.",
    inputSchema: z.object({
      filePath: z.string().describe("Relative path to read (e.g., 'tests/login.spec.ts')"),
    }),
  },

  qa_write_file: {
    description:
      "Create or update a file in the test project. " +
      "Use for Page Objects, custom fixtures, utility functions, or any other project files.",
    inputSchema: z.object({
      filePath: z.string().describe("Relative path in project (e.g., 'pages/LoginPage.ts')"),
      content: z.string().describe("File content"),
      fileType: z
        .enum(["test", "page", "fixture", "util", "config"])
        .optional()
        .describe("Type of file (auto-detected if not provided)"),
    }),
  },

  qa_delete_file: {
    description: "Delete a file from the test project.",
    inputSchema: z.object({
      filePath: z.string().describe("Relative path to delete (e.g., 'pages/OldPage.ts')"),
    }),
  },
};

/** Tool names for type safety */
export type QAToolName = keyof typeof qaToolSchemas;

/** All QA tool names */
export const QA_TOOL_NAMES = Object.keys(qaToolSchemas) as QAToolName[];

/**
 * Check if a tool name is a QA tool
 */
export function isQATool(toolName: string): toolName is QAToolName {
  return QA_TOOL_NAMES.includes(toolName as QAToolName);
}
