/**
 * Browser Tool Definitions (AI SDK v6)
 *
 * Server-side tool definitions WITHOUT execute functions.
 * Tools are executed client-side via onToolCall + addToolOutput.
 *
 * @see https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage
 */
import { z } from "zod";

/**
 * Browser tools for AI SDK streamText
 *
 * These tools have NO execute function - they're executed client-side.
 * The client receives tool calls via onToolCall and provides results
 * via addToolOutput.
 */
export const browserTools = {
  browser_navigate: {
    description: "Navigate to a URL in the browser",
    inputSchema: z.object({
      url: z.string().describe("The URL to navigate to"),
    }),
  },

  browser_snapshot: {
    description:
      "Get a snapshot of the current page with interactive elements. " +
      "Returns elements with @refs (e.g., @e0, @e1) that can be used with click/type tools.",
    inputSchema: z.object({}),
  },

  browser_click: {
    description: "Click an element on the page using its @ref from snapshot",
    inputSchema: z.object({
      ref: z.string().describe("Element ref from browser_snapshot (e.g., @e0)"),
    }),
  },

  browser_type: {
    description: "Type text into an input element using its @ref from snapshot",
    inputSchema: z.object({
      ref: z.string().describe("Element ref from browser_snapshot (e.g., @e3)"),
      text: z.string().describe("Text to type into the element"),
    }),
  },

  browser_scroll: {
    description: "Scroll the page up or down",
    inputSchema: z.object({
      direction: z
        .enum(["up", "down"])
        .default("down")
        .describe("Scroll direction"),
      pixels: z.number().default(300).describe("Pixels to scroll"),
    }),
  },

  browser_press_key: {
    description: "Press a keyboard key (e.g., Enter, Tab, Escape)",
    inputSchema: z.object({
      key: z.string().describe("Key to press (e.g., Enter, Tab, Escape)"),
    }),
  },

  browser_screenshot: {
    description:
      "Take a screenshot of the current page. Use this to see the visual state of the page.",
    inputSchema: z.object({}),
  },

  browser_check_selector: {
    description:
      "Test a Playwright selector against the live DOM before using it in a test. " +
      "Returns how many elements match and details of the first few. " +
      "Use this to validate selectors will work in Playwright strict mode (exactly 1 match). " +
      "Call this BEFORE recording a step if you're unsure a selector is unique.",
    inputSchema: z.object({
      selector: z
        .string()
        .describe(
          "Playwright selector to validate (e.g., 'h2:has-text(\"Results\")', '#search-btn', '[data-testid=\"email\"]')"
        ),
    }),
  },

  browser_close: {
    description: "Close the browser",
    inputSchema: z.object({}),
  },
};

/** Tool names for type safety */
export type BrowserToolName = keyof typeof browserTools;

/** All browser tool names */
export const BROWSER_TOOL_NAMES = Object.keys(browserTools) as BrowserToolName[];
