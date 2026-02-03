/**
 * MCP Module (v1.x)
 *
 * Exports MCP server components for browser automation.
 * Uses @modelcontextprotocol/sdk v1.x API with tool registry pattern.
 *
 * Structure:
 * - tools.js: Factory helpers and ToolRegistry class
 * - browser-tools.js: Browser automation tool definitions
 * - server.js: MCP server factory functions
 * - http.js: HTTP transport with Express middleware
 */

// Server factories
export {
    createBrowserMcpServer,
    createMcpServerFromProvider,
    createMcpServerWithTools,
} from './server.js';

// HTTP transport
export { startMultiProviderMcpServer } from './http.js';

// Tool helpers (for custom tools)
export {
    defineTool,
    textResult,
    imageResult,
    errorResult,
    ToolRegistry,
    schemas,
} from './tools.js';

// Browser tools (for extending)
export {
    createBrowserToolRegistry,
    createProviderInfoTool,
} from './browser-tools.js';
