/**
 * MCP Server Factory (v1.x)
 *
 * Factory functions for creating MCP servers with browser automation tools.
 * Uses the tool registry pattern for maintainable, organized code.
 *
 * @see https://github.com/modelcontextprotocol/typescript-sdk
 * @see ./tools.js - Tool factory and registry helpers
 * @see ./browser-tools.js - Browser tool definitions
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { VERSION } from "../constants.js";
import { ToolRegistry } from "./tools.js";
import { createBrowserToolRegistry, createProviderInfoTool } from "./browser-tools.js";

/**
 * Create an MCP server instance with standard configuration
 * @returns {McpServer}
 */
function createServer() {
    return new McpServer({
        name: "classytic-browser-mcp",
        version: VERSION,
    });
}

/**
 * Create MCP server with tools from a provider
 *
 * Used for external providers like Playwright MCP that have their own tools.
 * Wraps provider tools and adds our standard provider info tool.
 *
 * @param {Object} provider - Provider with name, description, getTools(), isRunning()
 * @returns {McpServer}
 */
export function createMcpServerFromProvider(provider) {
    const server = createServer();
    const registry = new ToolRegistry();

    // Register all tools from the provider
    const providerTools = provider.getTools();
    for (const tool of providerTools) {
        registry.register({
            name: tool.name,
            title: tool.title || tool.name,
            description: tool.description,
            inputSchema: tool.inputSchema,
            outputSchema: tool.outputSchema,
            handler: tool.handler,
        }, "provider");
    }

    // Add our standard provider info tool
    registry.register(createProviderInfoTool(provider), "meta");

    // Register all tools with the server
    registry.registerWithServer(server);

    return server;
}

/**
 * Create browser automation MCP server with snap provider
 *
 * Uses our lightweight BrowserManager with the @ref snapshot system.
 * Tools are organized by category for maintainability.
 *
 * @param {import('../browser/manager.js').BrowserManager} browser
 * @returns {McpServer}
 */
export function createBrowserMcpServer(browser) {
    const server = createServer();

    // Create tool registry with all browser tools
    const registry = createBrowserToolRegistry(browser);

    // Add provider info for snap provider
    registry.register(
        createProviderInfoTool({
            name: "snap",
            description: "Lightweight browser automation with AI-optimized @ref snapshot system",
            isRunning: () => browser.isRunning(),
        }),
        "meta"
    );

    // Register all tools with the server
    registry.registerWithServer(server);

    return server;
}

/**
 * Create a minimal MCP server with custom tools
 *
 * Use this when you need a server with only specific tools.
 *
 * @param {import('./tools.js').ToolDefinition[]} tools
 * @returns {McpServer}
 */
export function createMcpServerWithTools(tools) {
    const server = createServer();
    const registry = new ToolRegistry();

    registry.registerAll(tools, "custom");
    registry.registerWithServer(server);

    return server;
}
