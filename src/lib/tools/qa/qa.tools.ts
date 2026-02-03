/**
 * QA Tools with Server-Side Execute Functions
 *
 * These tools run on the server and interact with the backend API
 * to manage QA test projects, files, and steps.
 *
 * Pattern follows Vercel AI SDK v6 server-side tool execution:
 * - Tools are created via factory functions
 * - Execute functions call backend API
 */
import { tool } from "ai";
import { z } from "zod";
import type { Session } from "next-auth";
import { v4 as generateUUID } from "uuid";
import { handleApiRequest } from "@/api/api-handler";
import { getScaffoldFiles, generateSpecFile } from "./qa.templates";
import { generateStepCode, appendStepToSpec, appendTestCaseToSpec, inferFileType } from "./qa.codegen";
import type { QAStepAction, QAStepParams } from "./qa.types";

/** Props passed to QA tool factory functions */
type QAToolProps = {
  session: Session | null;
  chatId: string;
};

/** QA Project response type from backend API */
type QAProjectResponse = {
  projectId: string | null;
  files: Array<{
    id: string;
    path: string;
    content: string;
    fileType: string;
  }>;
  testCases: Array<{
    id: string;
    testCaseId: string;
    name: string;
    description?: string;
    specFile: string;
    order: number;
    steps: Array<{
      id: string;
      title: string;
      content: string;
      metadata: { qaStep: { order: number; testCaseId: string } };
    }>;
  }>;
};

/**
 * Helper to get QA project for a chat
 */
async function getQAProject(
  chatId: string,
  accessToken?: string
): Promise<QAProjectResponse | null> {
  try {
    return await handleApiRequest<QAProjectResponse>(
      "GET",
      `/api/history/qa/project/${chatId}`,
      { token: accessToken }
    );
  } catch (error) {
    // 404 means no project exists yet
    if (error instanceof Error && error.message.includes("Not Found")) {
      return null;
    }
    console.error("[QA Tools] Error fetching project:", error);
    return null;
  }
}

/**
 * Helper to create a document in the backend
 */
async function createDocument(
  data: {
    id: string;
    title: string;
    content: string;
    kind: string;
    chatId: string;
    metadata: Record<string, unknown>;
  },
  accessToken?: string
): Promise<{ success: boolean; id: string }> {
  await handleApiRequest(
    "POST",
    "/api/history/document",
    { token: accessToken, body: data }
  );
  return { success: true, id: data.id };
}

/**
 * Helper to update a document in the backend
 */
async function updateDocument(
  documentId: string,
  data: Partial<{ title: string; content: string; metadata: Record<string, unknown> }>,
  accessToken?: string
): Promise<{ success: boolean }> {
  await handleApiRequest(
    "PATCH",
    `/api/history/document/documentId/${documentId}`,
    { token: accessToken, body: data }
  );
  return { success: true };
}

/**
 * Helper to delete a document in the backend
 */
async function deleteDocument(
  documentId: string,
  accessToken?: string
): Promise<{ success: boolean }> {
  await handleApiRequest(
    "DELETE",
    `/api/history/document?id=${documentId}`,
    { token: accessToken }
  );
  return { success: true };
}

// ============================================================================
// QA TOOL DEFINITIONS WITH EXECUTE FUNCTIONS
// ============================================================================

/** Zod schemas for tool parameters */
const scaffoldProjectSchema = z.object({
  projectName: z
    .string()
    .describe("Name for the test project (e.g., 'Login Flow Test')"),
  baseUrl: z
    .string()
    .describe("Base URL for the application being tested (e.g., 'https://app.example.com')"),
  initialTestCase: z
    .object({
      name: z.string().describe("Name of the first test case (e.g., 'Login with valid credentials')"),
      description: z.string().optional().describe("Optional description of what the test case validates"),
    })
    .optional()
    .describe("Optional initial test case to create with the project"),
});

const createTestCaseSchema = z.object({
  name: z
    .string()
    .describe("Name for the test case (e.g., 'Login with valid credentials', 'Checkout flow')"),
  description: z
    .string()
    .optional()
    .describe("Optional description of what the test case validates"),
});

const recordStepSchema = z.object({
  testCaseId: z
    .string()
    .describe("ID of the test case to add this step to (from qa_create_test_case result)"),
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
});

const writeFileSchema = z.object({
  filePath: z
    .string()
    .describe("Relative path in project (e.g., 'pages/LoginPage.ts')"),
  content: z.string().describe("File content"),
  fileType: z
    .enum(["test", "page", "fixture", "util", "config"])
    .optional()
    .describe("Type of file (auto-detected if not provided)"),
});

const readFileSchema = z.object({
  filePath: z
    .string()
    .describe("Relative path to read (e.g., 'tests/login.spec.ts')"),
});

const deleteFileSchema = z.object({
  filePath: z
    .string()
    .describe("Relative path to delete (e.g., 'pages/OldPage.ts')"),
});

/**
 * qa_scaffold_project - Create a new Playwright test project
 *
 * Creates the project structure with config, package.json, and base files.
 * Call this ONCE at the start of a QA testing session.
 */
export const qaScaffoldProject = ({ session, chatId }: QAToolProps) =>
  tool({
    description:
      "Create a new Playwright test project. Call this ONCE at the start of a QA testing session. " +
      "This creates the project structure with config, package.json, and base files. " +
      "Optionally provide an initial test case to get started immediately.",
    inputSchema: scaffoldProjectSchema,
    execute: async ({ projectName, baseUrl, initialTestCase }) => {
      const accessToken = session?.accessToken;
      const projectId = generateUUID();

      console.log(`[qa_scaffold_project] Creating project: ${projectName}`);

      try {
        // Check if project already exists
        const existing = await getQAProject(chatId, accessToken);
        if (existing?.projectId) {
          return {
            success: false,
            error: "Project already exists. Use qa_write_file to add/update files.",
            existingProjectId: existing.projectId,
          };
        }

        // Generate scaffold files
        const scaffoldFiles = getScaffoldFiles(projectName, baseUrl);

        // Create spec file with optional initial test case
        const specFileName = `tests/${projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.spec.ts`;
        scaffoldFiles.push({
          path: specFileName,
          content: generateSpecFile(projectName, baseUrl, initialTestCase),
          fileType: "test",
        });

        // Create each file as a Document
        for (const file of scaffoldFiles) {
          const docId = generateUUID();

          await createDocument(
            {
              id: docId,
              title: file.path.split("/").pop() || file.path,
              content: file.content,
              kind: "code",
              chatId,
              metadata: {
                qaProject: {
                  projectId,
                  filePath: file.path,
                  fileType: file.fileType,
                },
              },
            },
            accessToken
          );

          console.log(`[qa_scaffold_project] Created file: ${file.path}`);
        }

        // If initial test case provided, create its document
        let testCaseResult = null;
        if (initialTestCase) {
          const testCaseId = generateUUID();
          await createDocument(
            {
              id: generateUUID(),
              title: initialTestCase.name,
              content: "", // Test case document doesn't have content, steps do
              kind: "code",
              chatId,
              metadata: {
                qaTestCase: {
                  projectId,
                  testCaseId,
                  name: initialTestCase.name,
                  description: initialTestCase.description,
                  specFile: specFileName,
                  order: 0,
                },
              },
            },
            accessToken
          );
          testCaseResult = { testCaseId, name: initialTestCase.name };
          console.log(`[qa_scaffold_project] Created initial test case: ${initialTestCase.name}`);
        }

        console.log(`[qa_scaffold_project] Project created with ${scaffoldFiles.length} files`);

        return {
          success: true,
          projectId,
          specFile: specFileName,
          message: `Created Playwright project "${projectName}" with ${scaffoldFiles.length} files`,
          files: scaffoldFiles.map((f) => f.path),
          testCase: testCaseResult,
        };
      } catch (error) {
        console.error("[qa_scaffold_project] Error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Failed to scaffold project",
        };
      }
    },
  });

/**
 * qa_create_test_case - Create a new test case within the project
 *
 * Creates a new test case that steps can be added to.
 * A project can have multiple test cases, each testing a different scenario.
 */
export const qaCreateTestCase = ({ session, chatId }: QAToolProps) =>
  tool({
    description:
      "Create a new test case within the project. Each test case represents a separate test scenario " +
      "(e.g., 'Login with valid credentials', 'Checkout with credit card'). " +
      "Call this before recording steps for a new test scenario. Returns a testCaseId to use with qa_record_step.",
    inputSchema: createTestCaseSchema,
    execute: async ({ name, description }) => {
      const accessToken = session?.accessToken;

      console.log(`[qa_create_test_case] Creating test case: ${name}`);

      try {
        // Get the existing project
        const project = await getQAProject(chatId, accessToken);
        if (!project?.projectId) {
          return {
            success: false,
            error: "No project found. Call qa_scaffold_project first.",
          };
        }

        // Find the spec file
        const specFile = project.files.find(
          (f) => f.path.endsWith(".spec.ts") || f.path.endsWith(".test.ts")
        );

        if (!specFile) {
          return {
            success: false,
            error: "No spec file found. Project may be corrupted.",
          };
        }

        // Calculate test case order
        const existingTestCases = project.testCases || [];
        const testCaseOrder = existingTestCases.length;

        // Append test case to spec file
        const updatedContent = appendTestCaseToSpec(specFile.content, name, description);
        await updateDocument(specFile.id, { content: updatedContent }, accessToken);

        // Create test case document
        const testCaseId = generateUUID();
        await createDocument(
          {
            id: generateUUID(),
            title: name,
            content: "", // Test case document stores metadata, steps have their own documents
            kind: "code",
            chatId,
            metadata: {
              qaTestCase: {
                projectId: project.projectId,
                testCaseId,
                name,
                description,
                specFile: specFile.path,
                order: testCaseOrder,
              },
            },
          },
          accessToken
        );

        console.log(`[qa_create_test_case] Test case created: ${name} (${testCaseId})`);

        return {
          success: true,
          testCaseId,
          name,
          order: testCaseOrder,
          message: `Created test case "${name}". Use this testCaseId when calling qa_record_step.`,
        };
      } catch (error) {
        console.error("[qa_create_test_case] Error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Failed to create test case",
        };
      }
    },
  });

/**
 * qa_record_step - Record a test step after a browser action
 *
 * Call this after each browser action to record it as a test step.
 * The step is added to the spec file and stored as a Document.
 */
export const qaRecordStep = ({ session, chatId }: QAToolProps) =>
  tool({
    description:
      "Record a test step after performing a browser action. " +
      "Call this after each browser_navigate, browser_click, browser_type, etc. " +
      "IMPORTANT: Provide the testCaseId from qa_create_test_case to associate this step with a test case. " +
      "Use meaningful titles like 'Enter email' not 'Type in @e3'.",
    inputSchema: recordStepSchema,
    execute: async ({ testCaseId, title, action, selector, value, assertion, frame }) => {
      const accessToken = session?.accessToken;

      console.log(`[qa_record_step] Recording step: ${title} for test case: ${testCaseId}`);

      try {
        // Get the existing project
        const project = await getQAProject(chatId, accessToken);
        if (!project?.projectId) {
          return {
            success: false,
            error: "No project found. Call qa_scaffold_project first.",
          };
        }

        // Find the test case
        const testCases = project.testCases || [];
        const testCase = testCases.find((tc) => tc.testCaseId === testCaseId);
        if (!testCase) {
          return {
            success: false,
            error: `Test case not found: ${testCaseId}. Call qa_create_test_case first.`,
          };
        }

        // Generate step code
        const params: QAStepParams = { selector, value, assertion, frame };
        const stepCode = generateStepCode(action as QAStepAction, params);

        // Find the spec file
        const specFile = project.files.find(
          (f) => f.path.endsWith(".spec.ts") || f.path.endsWith(".test.ts")
        );

        if (!specFile) {
          return {
            success: false,
            error: "No spec file found. Project may be corrupted.",
          };
        }

        // Append step to the specific test case in spec file
        const updatedContent = appendStepToSpec(specFile.content, stepCode, title, testCase.name);

        // Update the spec file
        await updateDocument(specFile.id, { content: updatedContent }, accessToken);

        // Get step order within this test case
        const stepsInTestCase = testCase.steps || [];
        const stepOrder = stepsInTestCase.length;

        // Create step document
        const stepId = generateUUID();
        await createDocument(
          {
            id: stepId,
            title,
            content: stepCode,
            kind: "code",
            chatId,
            metadata: {
              qaStep: {
                projectId: project.projectId,
                testCaseId,
                testCaseName: testCase.name,
                specFile: specFile.path,
                order: stepOrder,
                action,
                params: { selector, value, assertion },
                status: "pending",
              },
            },
          },
          accessToken
        );

        console.log(`[qa_record_step] Step ${stepOrder + 1} recorded for "${testCase.name}": ${title}`);

        return {
          success: true,
          stepId,
          testCaseId,
          testCaseName: testCase.name,
          stepNumber: stepOrder + 1,
          message: `Recorded step ${stepOrder + 1} for "${testCase.name}": ${title}`,
          code: stepCode,
        };
      } catch (error) {
        console.error("[qa_record_step] Error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Failed to record step",
        };
      }
    },
  });

/**
 * qa_write_file - Create or update a file in the project
 *
 * Use for Page Objects, custom fixtures, utility functions, or any project files.
 */
export const qaWriteFile = ({ session, chatId }: QAToolProps) =>
  tool({
    description:
      "Create or update a file in the test project. " +
      "Use for Page Objects, custom fixtures, utility functions, or any other project files.",
    inputSchema: writeFileSchema,
    execute: async ({ filePath, content, fileType }) => {
      const accessToken = session?.accessToken;

      console.log(`[qa_write_file] Writing file: ${filePath}`);

      try {
        // Get the existing project
        const project = await getQAProject(chatId, accessToken);
        if (!project?.projectId) {
          return {
            success: false,
            error: "No project found. Call qa_scaffold_project first.",
          };
        }

        // Check if file exists
        const existingFile = project.files.find((f) => f.path === filePath);
        const resolvedFileType = fileType || inferFileType(filePath);

        if (existingFile) {
          // Update existing file
          await updateDocument(existingFile.id, { content }, accessToken);

          console.log(`[qa_write_file] Updated file: ${filePath}`);

          return {
            success: true,
            action: "updated",
            filePath,
            message: `Updated file: ${filePath}`,
          };
        } else {
          // Create new file
          const docId = generateUUID();
          await createDocument(
            {
              id: docId,
              title: filePath.split("/").pop() || filePath,
              content,
              kind: "code",
              chatId,
              metadata: {
                qaProject: {
                  projectId: project.projectId,
                  filePath,
                  fileType: resolvedFileType,
                },
              },
            },
            accessToken
          );

          console.log(`[qa_write_file] Created file: ${filePath}`);

          return {
            success: true,
            action: "created",
            filePath,
            message: `Created file: ${filePath}`,
          };
        }
      } catch (error) {
        console.error("[qa_write_file] Error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Failed to write file",
        };
      }
    },
  });

/**
 * qa_read_file - Read the latest content of a project file
 *
 * Essential for the auto-heal loop: AI reads current file content,
 * analyzes test failure, and writes a fix via qa_write_file.
 */
export const qaReadFile = ({ session, chatId }: QAToolProps) =>
  tool({
    description:
      "Read the latest content of a file in the test project. " +
      "Use this to inspect current file content before making changes. " +
      "Essential for fixing test failures: read the file, analyze the error, then fix with qa_write_file.",
    inputSchema: readFileSchema,
    execute: async ({ filePath }) => {
      const accessToken = session?.accessToken;

      console.log(`[qa_read_file] Reading file: ${filePath}`);

      try {
        const project = await getQAProject(chatId, accessToken);
        if (!project?.projectId) {
          return {
            success: false,
            error: "No project found. Call qa_scaffold_project first.",
          };
        }

        const file = project.files.find((f) => f.path === filePath);
        if (!file) {
          // List available files to help the AI
          const availableFiles = project.files.map((f) => f.path);
          return {
            success: false,
            error: `File not found: ${filePath}`,
            availableFiles,
          };
        }

        return {
          success: true,
          filePath: file.path,
          content: file.content,
          fileType: file.fileType,
          lines: file.content.split("\n").length,
        };
      } catch (error) {
        console.error("[qa_read_file] Error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Failed to read file",
        };
      }
    },
  });

/**
 * qa_delete_file - Delete a file from the project
 */
export const qaDeleteFile = ({ session, chatId }: QAToolProps) =>
  tool({
    description: "Delete a file from the test project.",
    inputSchema: deleteFileSchema,
    execute: async ({ filePath }) => {
      const accessToken = session?.accessToken;

      console.log(`[qa_delete_file] Deleting file: ${filePath}`);

      try {
        // Get the existing project
        const project = await getQAProject(chatId, accessToken);
        if (!project?.projectId) {
          return {
            success: false,
            error: "No project found.",
          };
        }

        // Find the file
        const file = project.files.find((f) => f.path === filePath);
        if (!file) {
          return {
            success: false,
            error: `File not found: ${filePath}`,
          };
        }

        // Delete the file
        await deleteDocument(file.id, accessToken);

        console.log(`[qa_delete_file] Deleted file: ${filePath}`);

        return {
          success: true,
          message: `Deleted file: ${filePath}`,
        };
      } catch (error) {
        console.error("[qa_delete_file] Error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Failed to delete file",
        };
      }
    },
  });

// ============================================================================
// FACTORY FUNCTION TO CREATE ALL QA TOOLS
// ============================================================================

/**
 * Create all QA tools with the given context
 *
 * @example
 * ```ts
 * const qaTools = createQATools({ session, chatId });
 * // Use in streamText:
 * tools: { ...browserTools, ...qaTools }
 * ```
 */
export function createQATools(props: QAToolProps) {
  return {
    qa_scaffold_project: qaScaffoldProject(props),
    qa_create_test_case: qaCreateTestCase(props),
    qa_record_step: qaRecordStep(props),
    qa_read_file: qaReadFile(props),
    qa_write_file: qaWriteFile(props),
    qa_delete_file: qaDeleteFile(props),
  };
}

/** QA tool names for type checking */
export const QA_TOOL_NAMES = [
  "qa_scaffold_project",
  "qa_create_test_case",
  "qa_record_step",
  "qa_read_file",
  "qa_write_file",
  "qa_delete_file",
] as const;

export type QAToolName = (typeof QA_TOOL_NAMES)[number];

/** Check if a tool name is a QA tool */
export function isQATool(toolName: string): toolName is QAToolName {
  return QA_TOOL_NAMES.includes(toolName as QAToolName);
}
