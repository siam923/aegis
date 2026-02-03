/**
 * Browser Tools - Zod Schemas
 *
 * Input and output schemas for browser automation tools.
 * Separated by provider (custom lightweight vs playwright full).
 */
import { z } from "zod";

// ============================================================================
// Custom Provider Schemas (Lightweight @ref system)
// ============================================================================

export const customSchemas = {
  browser_navigate: {
    inputSchema: z.object({
      url: z.string().describe("The URL to navigate to"),
    }),
    outputSchema: z.object({
      url: z.string(),
      title: z.string(),
    }),
  },

  browser_snapshot: {
    inputSchema: z.object({}),
    outputSchema: z.object({
      title: z.string(),
      url: z.string(),
      elements: z.array(
        z.object({
          ref: z.string(),
          role: z.string(),
          text: z.string(),
          type: z.string().optional(),
          name: z.string().optional(),
          value: z.string().optional(),
          checked: z.boolean().optional(),
        })
      ),
    }),
  },

  browser_click: {
    inputSchema: z.object({
      ref: z.string().describe("Element ref from browser_snapshot (e.g., @e0)"),
    }),
    outputSchema: z.object({
      clicked: z.string(),
      text: z.string(),
    }),
  },

  browser_type: {
    inputSchema: z.object({
      ref: z.string().describe("Element ref from browser_snapshot (e.g., @e3)"),
      text: z.string().describe("Text to type"),
    }),
    outputSchema: z.object({
      filled: z.string(),
      text: z.string(),
    }),
  },

  browser_scroll: {
    inputSchema: z.object({
      direction: z.enum(["up", "down"]).default("down"),
      pixels: z.number().default(300),
    }),
    outputSchema: z.object({
      direction: z.string(),
      pixels: z.number(),
      scrollX: z.number().optional(),
      scrollY: z.number().optional(),
    }),
  },

  browser_press_key: {
    inputSchema: z.object({
      key: z.string().describe("Key to press (e.g., Enter, Tab, Escape)"),
    }),
    outputSchema: z.object({
      key: z.string(),
    }),
  },

  browser_screenshot: {
    inputSchema: z.object({}),
    // No outputSchema - returns binary image data handled by toModelOutput
  },

  browser_close: {
    inputSchema: z.object({}),
    outputSchema: z.object({
      closed: z.boolean(),
    }),
  },
} as const;

// ============================================================================
// Playwright Provider Schemas (Full features)
// ============================================================================

export const playwrightSchemas = {
  browser_navigate: {
    inputSchema: z.object({
      url: z.string().describe("The URL to navigate to"),
    }),
  },

  browser_snapshot: {
    inputSchema: z.object({}),
  },

  browser_click: {
    inputSchema: z.object({
      element: z.string().describe("Human-readable element description"),
      ref: z.string().optional().describe("Exact target element ref from snapshot"),
    }),
  },

  browser_type: {
    inputSchema: z.object({
      element: z.string().describe("Human-readable element description"),
      ref: z.string().optional().describe("Exact target element ref from snapshot"),
      text: z.string().describe("Text to type"),
      submit: z.boolean().optional().describe("Submit after typing"),
    }),
  },

  browser_take_screenshot: {
    inputSchema: z.object({
      raw: z.boolean().optional().describe("Return raw base64 image"),
    }),
  },

  browser_select_option: {
    inputSchema: z.object({
      element: z.string().describe("Human-readable element description"),
      ref: z.string().optional(),
      values: z.array(z.string()).describe("Values to select"),
    }),
  },

  browser_press_key: {
    inputSchema: z.object({
      key: z.string().describe("Key to press"),
    }),
  },

  browser_wait_for: {
    inputSchema: z.object({
      text: z.string().describe("Text to wait for"),
      timeout: z.number().optional().describe("Timeout in ms"),
    }),
  },

  browser_tab_list: {
    inputSchema: z.object({}),
  },

  browser_tab_new: {
    inputSchema: z.object({
      url: z.string().optional().describe("URL to open in new tab"),
    }),
  },

  browser_tab_select: {
    inputSchema: z.object({
      index: z.number().describe("Tab index"),
    }),
  },

  browser_tab_close: {
    inputSchema: z.object({
      index: z.number().optional().describe("Tab index to close"),
    }),
  },

  browser_file_upload: {
    inputSchema: z.object({
      paths: z.array(z.string()).describe("File paths to upload"),
    }),
  },

  browser_pdf_save: {
    inputSchema: z.object({
      filename: z.string().optional().describe("Output filename"),
    }),
  },

  browser_console_messages: {
    inputSchema: z.object({}),
  },

  browser_network_requests: {
    inputSchema: z.object({}),
  },
} as const;
