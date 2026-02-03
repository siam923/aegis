/**
 * Chat API Route - QA Agent Endpoint
 *
 * Handles chat requests for the AEGIS QA testing agent.
 * Uses AI SDK v6 hybrid tool execution pattern:
 * - Browser tools: NO execute functions (client-side via MCP)
 * - QA tools: WITH execute functions (server-side via backend API)
 *
 * Flow:
 * 1. Authenticate user and prepare conversation context
 * 2. Stream AI response with tool calls
 * 3. Browser tools: Client executes via onToolCall + addToolOutput
 * 4. QA tools: Server executes, results included in stream
 * 5. Save conversation to database
 */
// import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { auth } from "@/app/(auth)/auth";
import {
  streamText,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  stepCountIs,
} from "ai";
import {
  prepareConversation,
  saveUserMessage,
  saveAssistantResponse,
  generateTitleFromMessage,
  updateChatTitle,
} from "@/lib/conversation";
import { sanitizeMessages, truncateMessages } from "@/lib/ai";
import { generateUUID } from "@/lib/utils";
import { browserTools } from "@/lib/tools/browser/browser.definitions";
import { runnerTools } from "@/lib/tools/browser/runner.definitions";
import { createQATools, qaToolSchemas } from "@/lib/tools/qa";

/**
 * Combined tool schemas for message conversion
 * Browser tools (client-side) + Runner tools (client-side) + QA tool schemas (for type inference)
 */
const allToolSchemas = {
  ...browserTools,
  ...runnerTools,
  ...qaToolSchemas,
};

/** Maximum tool execution steps before stopping */
const MAX_TOOL_STEPS = 25;

/** Default chat model */
// const CHAT_MODEL = "claude-sonnet-4-5";
const CHAT_MODEL = "gemini-3-pro-preview";

/** System prompt for the QA agent */
const SYSTEM_PROMPT = `You are AEGIS, an autonomous QA engineer.

## TWO MODES: GENERAL BROWSER vs QA TESTING

### Mode 1: General Browser Automation (Default)
For normal browser tasks like "go to google", "fill out this form", "click the button":
- Use browser tools directly (browser_navigate, browser_click, browser_type, etc.)
- Do NOT call any qa_* tools
- No project scaffolding, no step recording
- Just perform the browser actions and report results

### Mode 2: QA Testing (Explicit Request)
ONLY activate when user explicitly asks to:
- "test the login flow"
- "create a test for..."
- "record a test"
- "write automated tests"
- "build a test suite"

**Trigger keywords for QA mode:** test, testing, QA, record, create test, automate, automation, Playwright, test suite, regression, e2e test

## BROWSER TOOLS (Always Available)
- browser_navigate: Go to a URL
- browser_snapshot: Get interactive elements with @refs (e.g., @e0, @e1)
- browser_click: Click an element by @ref
- browser_type: Type text into an element by @ref
- browser_scroll: Scroll the page up/down
- browser_screenshot: Take a screenshot to SEE the page visually
- browser_press_key: Press keyboard keys (Enter, Tab, etc.)
- browser_check_selector: Test a selector against the live DOM (returns match count). Use BEFORE recording a step to verify uniqueness.
- browser_close: Close the browser

## QA TOOLS (Only Use in QA Testing Mode)
- qa_scaffold_project: Create Playwright project structure (call ONCE at start). Can include an initial test case.
- qa_create_test_case: Create a new test case within the project. Returns a testCaseId needed for qa_record_step.
- qa_record_step: Record a test step after each browser action. Requires testCaseId from qa_create_test_case. If the element is inside an iframe (shown in snapshot under [iframe: ...]), pass the frame selector in the "frame" parameter.
- qa_read_file: Read a project file's content (essential for fixing tests)
- qa_write_file: Create/update project files (Page Objects, fixtures, etc.)
- qa_delete_file: Remove a file from the project

## TEST EXECUTION TOOL
- run_playwright_tests: Run the recorded tests using the real Playwright CLI (npx playwright test).
  This materializes all project files, installs dependencies, and executes tests.
  Returns structured pass/fail results per test.
  Use when user asks to "run tests", "execute tests", "verify tests", or "check if tests pass".

## AUTO-HEAL WORKFLOW
When tests fail (either from run_playwright_tests or when user asks you to fix):
1. **Read** the failing spec file with qa_read_file to understand current code
2. **Analyze** the error message — identify selector issues, timing problems, or logic errors
3. **Fix** the file with qa_write_file — write the complete corrected file content
4. **Re-run** with run_playwright_tests to verify the fix works
5. **Repeat** if tests still fail (up to 3 attempts)

Common fixes:
- Selector changed → update to new selector (prefer data-testid, role, or text selectors)
- Timeout → add waitForSelector or increase timeout
- Element not visible → add scroll or wait for animation
- Wrong assertion → update expected value

## QA TESTING WORKFLOW

1. **Scaffold the project first:**
   - Call qa_scaffold_project with project name, base URL, and optionally an initial test case
   - This creates playwright.config.ts, package.json, spec file, etc.

2. **Create test cases:**
   - If you didn't provide an initialTestCase in qa_scaffold_project, call qa_create_test_case first
   - Each test case gets a testCaseId — you MUST pass this to qa_record_step
   - Multiple test cases can exist in one project (e.g., "Login", "Checkout", "Profile")

3. **For each browser action:**
   - Perform the action (browser_navigate, browser_click, etc.)
   - Call qa_record_step with the testCaseId to save it as a test step
   - Use meaningful titles ("Enter email" not "Type in @e3")

4. **Selector strategy (CRITICAL for test reliability):**
   Each snapshot element may include a \`→ selector\` suffix — this is a **verified-unique CSS selector**.
   **ALWAYS use the suggested selector when available.** It has been tested against the live DOM via querySelectorAll to guarantee uniqueness (no strict mode violations).

   If an element shows \`⚠N matches\`, its text matches N DOM elements — a text-based selector WILL fail in strict mode. Use the suggested selector or scope manually.

   When NO suggested selector is available, pick the best selector from attributes in this priority:
   1. data-testid → \`[data-testid="value"]\` (most stable)
   2. id → \`#value\` (stable if not auto-generated)
   3. name → \`[name="value"]\` (good for form fields)
   4. role + unique text → \`page.getByRole('button', { name: 'Login' })\`
   5. placeholder → \`page.getByPlaceholder('Search...')\`
   6. aria-label → \`page.getByLabel('Email')\`
   7. text → \`page.getByText('Submit')\` (ONLY if no ⚠ warning)

   **Selector validation:** If unsure about a selector, call \`browser_check_selector(selector)\` to test it against the live DOM BEFORE recording the step. It returns the match count and element details. Only use selectors that match exactly 1 element.

   AVOID:
   - Generic text selectors on complex pages (e-commerce, social media have many hidden/duplicate elements)
   - Never use @ref notation in selectors — those are session-only references
   - When text selectors are unavoidable, scope them: \`page.locator('#container').getByText('...')\`
   - Add \`.first()\` if strict mode violations are likely

   **Iframes:** The snapshot shows iframe elements under \`[iframe: selector]\` sections.
   When recording steps for elements inside iframes, pass the iframe selector as the \`frame\` parameter to qa_record_step.
   Example: \`qa_record_step({ ..., selector: "[name='card']", frame: "iframe#payment" })\`
   The codegen will automatically generate \`page.frameLocator('iframe#payment').locator('[name="card"]')\`.
   Note: Cross-origin iframes (different domain) cannot be inspected — their content won't appear in snapshots.

5. **Add assertions:**
   - After key actions, add expect steps
   - Verify URLs, text content, or element visibility

6. **Run and verify:**
   - Call run_playwright_tests() to execute all tests
   - If tests fail, use the auto-heal workflow above

**Example QA workflow:**
1. qa_scaffold_project({ name: "Login Test", baseUrl: "https://app.com", initialTestCase: { name: "Login with valid credentials" } })
   → Returns testCaseId
2. browser_navigate({ url: "/login" })
3. qa_record_step({ testCaseId: "...", title: "Navigate to login page", action: "navigate", value: "/login" })
4. browser_snapshot()
5. browser_type({ ref: "@e3", text: "user@test.com" })
6. qa_record_step({ testCaseId: "...", title: "Enter email", action: "fill", selector: "[name='email']", value: "user@test.com" })
7. After recording all steps: run_playwright_tests() to verify the tests pass
8. If tests fail: qa_read_file → analyze error → qa_write_file with fix → run_playwright_tests again

**Adding a second test case:**
1. qa_create_test_case({ name: "Login with invalid credentials" })
   → Returns a new testCaseId
2. Record steps using the new testCaseId

## BROWSER WORKFLOW (General Mode)
1. Navigate to the target URL with 'browser_navigate'.
2. Take a snapshot to see interactive elements: 'browser_snapshot'.
3. Interact using @refs: 'browser_click', 'browser_type'.
4. If unsure, take a screenshot to see the actual UI.
5. Verify your actions succeeded.

## DEFINITION OF DONE
- You have verified the task is complete.
- You provide a text summary of what was achieved.
- STOP calling tools once the objective is met.`;

export async function POST(req: Request) {
  try {
    const { message, messages, id } = await req.json();
    const session = await auth();

    // Tool completion flow: client sends `messages` (plural) with tool outputs
    // New user message flow: client sends `message` (singular)
    const isToolCompletionFlow = Boolean(messages);

    // For new user messages, extract from `message` (singular)
    const currentUserMessage = !isToolCompletionFlow ? message : null;

    // Prepare conversation context
    const { previousMessages, isNewChat } = await prepareConversation({
      chatId: id,
      accessToken: session?.accessToken,
      userMessage: currentUserMessage,
    });

    // Start title generation for new chats (non-blocking)
    const titlePromise =
      isNewChat && currentUserMessage?.role === "user"
        ? generateTitleFromMessage(currentUserMessage)
        : null;

    // Save user message (non-blocking) - only for new user messages
    if (session?.user && id && currentUserMessage?.role === "user") {
      saveUserMessage({
        chatId: id,
        message: currentUserMessage,
        accessToken: session.accessToken!,
      });
    }

    // Build full message history, truncate for context window, and sanitize
    // For tool completion flow, use the messages from client (they have tool outputs)
    const rawMessages = isToolCompletionFlow
      ? messages
      : isNewChat
        ? [currentUserMessage]
        : [...previousMessages, currentUserMessage];
    const truncated = truncateMessages(rawMessages, 30);
    const allMessages = sanitizeMessages(truncated);

    // Convert messages with error handling
    // Type assertion needed because our sanitized format is compatible with UIMessage
    // but TypeScript can't verify the internal part types match exactly
    // Use allToolSchemas for proper tool type inference (browser + QA tools)
    let modelMessages;
    try {
      modelMessages = await convertToModelMessages(
        allMessages as Parameters<typeof convertToModelMessages>[0],
        {
          tools: allToolSchemas,
        },
      );
    } catch (conversionError: unknown) {
      const error = conversionError as Error & { name?: string };
      console.error(
        "[Chat API] convertToModelMessages error:",
        error?.message || conversionError,
      );

      // If it's a tool result missing error, try progressive fallbacks
      if (
        error?.name === "AI_MissingToolResultsError" ||
        error?.message?.includes("Tool result is missing")
      ) {
        // Fallback 1: Remove messages with tool calls entirely
        console.log("[Chat API] Fallback 1: Removing messages with tool calls");
        const messagesWithoutTools = allMessages.filter((msg: unknown) => {
          const m = msg as { parts?: Array<{ type?: string }> };
          if (!m.parts) return true;
          return !m.parts.some((p) => p.type?.startsWith("tool-"));
        });

        try {
          if (messagesWithoutTools.length > 0) {
            modelMessages = await convertToModelMessages(
              messagesWithoutTools as Parameters<
                typeof convertToModelMessages
              >[0],
              { tools: allToolSchemas },
            );
            console.log(
              "[Chat API] Fallback 1 succeeded - using messages without tool calls",
            );
          } else {
            throw new Error("No messages without tools");
          }
        } catch {
          // Fallback 2: Use only the current user message
          console.log("[Chat API] Fallback 2: Using current message only");
          try {
            modelMessages = await convertToModelMessages(
              [currentUserMessage] as Parameters<
                typeof convertToModelMessages
              >[0],
              { tools: allToolSchemas },
            );
          } catch (fallbackError) {
            console.error("[Chat API] All fallbacks failed:", fallbackError);
            throw conversionError;
          }
        }
      } else {
        throw conversionError;
      }
    }

    // Create streaming response
    // Hybrid tool execution:
    // - Browser tools: NO execute functions (client-side via MCP)
    // - QA tools: WITH execute functions (server-side via backend API)
    // Pass originalMessages for tool completion flow (Vercel pattern)
    const stream = createUIMessageStream({
      generateId: generateUUID,
      originalMessages: isToolCompletionFlow ? messages : undefined,
      execute: async ({ writer: dataStream }) => {
        // Create QA tools with context (server-side execution)
        // These tools have execute functions that call the backend API
        const qaTools = createQATools({
          session,
          chatId: id,
        });

        // Combine browser tools (client-side) + runner tools (client-side) + QA tools (server-side)
        const allTools = {
          ...browserTools, // No execute = client handles via MCP
          ...runnerTools, // No execute = client handles via REST
          ...qaTools, // With execute = server handles
        };

        const result = streamText({
          model: google(CHAT_MODEL),
          messages: modelMessages,
          abortSignal: req.signal,
          tools: allTools,
          system: SYSTEM_PROMPT,
          stopWhen: stepCountIs(MAX_TOOL_STEPS),
        });

        dataStream.merge(result.toUIMessageStream());

        // Stream title to client for new chats
        if (titlePromise && session?.accessToken) {
          const title = await titlePromise;
          dataStream.write({ type: "data-chat-title", data: title });
          updateChatTitle({
            chatId: id,
            title,
            accessToken: session.accessToken,
          });
        }
      },
      // Save messages when stream finishes
      // Uses upsert: inserts new messages or updates existing (for tool outputs)
      onFinish: async ({ messages: finishedMessages }) => {
        if (!session?.user || !id || finishedMessages.length === 0) return;

        for (const msg of finishedMessages) {
          if (msg.role !== "assistant") continue;

          // Sanitize parts: ensure tool parts have required fields
          const sanitizedParts = (msg.parts ?? []).map((part) => {
            const p = part as { type: string; input?: unknown };
            if (p.type?.startsWith("tool-") && p.type !== "tool-result") {
              return { ...p, input: p.input ?? {} };
            }
            return p;
          });

          const textPart = msg.parts?.find(
            (p: { type: string }) => p.type === "text",
          ) as { text?: string } | undefined;

          // Upsert: insert new or update existing message by ID
          await saveAssistantResponse({
            chatId: id,
            messageId: msg.id,
            text: textPart?.text || "",
            parts: sanitizedParts as { type: string; [key: string]: unknown }[],
            accessToken: session.accessToken!,
          });
        }
      },
    });

    return createUIMessageStreamResponse({ stream });
  } catch (error) {
    console.error("Chat API Error:", error);
    return new Response(JSON.stringify({ error: "Internal Server Error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
