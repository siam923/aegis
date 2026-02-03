/**
 * MCP Tool Factory and Registry (v2)
 *
 * Provides factory methods and helpers for creating MCP v2 compliant tools.
 * Following patterns from @modelcontextprotocol/server v2.
 *
 * @see https://github.com/modelcontextprotocol/typescript-sdk
 */
import { z } from "zod";

/**
 * @typedef {Object} ToolDefinition
 * @property {string} name - Tool identifier
 * @property {string} title - Human-readable title
 * @property {string} description - Tool description for LLMs
 * @property {Object} inputSchema - Zod schema for input validation
 * @property {Object} [outputSchema] - Optional Zod schema for typed output
 * @property {Function} handler - Async function that executes the tool
 */

/**
 * @typedef {Object} ToolResult
 * @property {Array<{type: string, text?: string, data?: string, mimeType?: string}>} content
 * @property {Object} [structuredContent] - Typed output matching outputSchema
 */

/**
 * Create a tool definition with v2 signature
 *
 * @param {Object} options
 * @param {string} options.name - Tool identifier (e.g., "browser_navigate")
 * @param {string} options.title - Human-readable title (e.g., "Navigate")
 * @param {string} options.description - Description for LLMs
 * @param {Object} options.inputSchema - Zod schema object for inputs
 * @param {Object} [options.outputSchema] - Optional Zod schema for outputs
 * @param {Function} options.handler - Async (input) => ToolResult
 * @returns {ToolDefinition}
 */
export function defineTool({ name, title, description, inputSchema, outputSchema, handler }) {
    return {
        name,
        title,
        description,
        inputSchema,
        outputSchema,
        handler,
    };
}

/**
 * Create a text response for tool result
 * @param {string} text - Response text
 * @param {Object} [structuredContent] - Optional structured output
 * @returns {ToolResult}
 */
export function textResult(text, structuredContent) {
    const result = {
        content: [{ type: "text", text }],
    };
    if (structuredContent !== undefined) {
        result.structuredContent = structuredContent;
    }
    return result;
}

/**
 * Create an image response for tool result
 * @param {Buffer|string} data - Image data (Buffer or base64 string)
 * @param {string} [mimeType="image/jpeg"] - Image MIME type
 * @returns {ToolResult}
 */
export function imageResult(data, mimeType = "image/jpeg") {
    const base64 = Buffer.isBuffer(data) ? data.toString("base64") : data;
    return {
        content: [{ type: "image", data: base64, mimeType }],
    };
}

/**
 * Create an error response for tool result
 * @param {string} message - Error message
 * @returns {ToolResult}
 */
export function errorResult(message) {
    return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
    };
}

/**
 * Tool Registry - organizes tools by category for maintainability
 */
export class ToolRegistry {
    constructor() {
        /** @type {Map<string, ToolDefinition>} */
        this.tools = new Map();
        /** @type {Map<string, string[]>} */
        this.categories = new Map();
    }

    /**
     * Register a tool
     * @param {ToolDefinition} tool
     * @param {string} [category="default"]
     */
    register(tool, category = "default") {
        this.tools.set(tool.name, tool);

        if (!this.categories.has(category)) {
            this.categories.set(category, []);
        }
        this.categories.get(category).push(tool.name);
    }

    /**
     * Register multiple tools at once
     * @param {ToolDefinition[]} tools
     * @param {string} [category="default"]
     */
    registerAll(tools, category = "default") {
        for (const tool of tools) {
            this.register(tool, category);
        }
    }

    /**
     * Get a tool by name
     * @param {string} name
     * @returns {ToolDefinition|undefined}
     */
    get(name) {
        return this.tools.get(name);
    }

    /**
     * Get all tools
     * @returns {ToolDefinition[]}
     */
    getAll() {
        return Array.from(this.tools.values());
    }

    /**
     * Get tools by category
     * @param {string} category
     * @returns {ToolDefinition[]}
     */
    getByCategory(category) {
        const names = this.categories.get(category) || [];
        return names.map(name => this.tools.get(name)).filter(Boolean);
    }

    /**
     * Register all tools with an MCP server
     * @param {import("@modelcontextprotocol/server").McpServer} server
     */
    registerWithServer(server) {
        for (const tool of this.tools.values()) {
            server.registerTool(
                tool.name,
                {
                    title: tool.title,
                    description: tool.description,
                    inputSchema: tool.inputSchema,
                    ...(tool.outputSchema && { outputSchema: tool.outputSchema }),
                },
                tool.handler
            );
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// Common Zod Schemas for Browser Tools
// ═══════════════════════════════════════════════════════════════════════════

export const schemas = {
    // Input schemas
    url: z.string().url().describe("The URL to navigate to"),
    ref: z.string().describe("Element ref from browser_snapshot (e.g., @e0)"),
    text: z.string().describe("Text to type or search for"),
    key: z.string().describe("Keyboard key to press (e.g., Enter, Tab, Escape)"),
    direction: z.enum(["up", "down"]).default("down").describe("Scroll direction"),
    pixels: z.number().default(300).describe("Pixels to scroll"),

    // Output schemas
    navigationResult: z.object({
        url: z.string(),
        title: z.string(),
    }),

    clickResult: z.object({
        clicked: z.string(),
        text: z.string(),
    }),

    typeResult: z.object({
        filled: z.string(),
        text: z.string(),
    }),

    scrollResult: z.object({
        direction: z.string(),
        pixels: z.number(),
    }),

    keyResult: z.object({
        key: z.string(),
    }),

    closeResult: z.object({
        closed: z.boolean(),
    }),

    element: z.object({
        ref: z.string(),
        role: z.string(),
        text: z.string(),
        type: z.string().optional(),
        name: z.string().optional(),
        value: z.string().optional(),
        checked: z.boolean().optional(),
    }),

    snapshotResult: z.object({
        title: z.string(),
        url: z.string(),
        elements: z.array(z.object({
            ref: z.string(),
            role: z.string(),
            text: z.string(),
            type: z.string().optional(),
            name: z.string().optional(),
            value: z.string().optional(),
            checked: z.boolean().optional(),
        })),
    }),

    providerInfo: z.object({
        provider: z.string(),
        description: z.string(),
        running: z.boolean(),
    }),
};
