/**
 * MCP HTTP Transport (v1.x SDK)
 *
 * Exposes MCP server over HTTP using Streamable HTTP transport.
 * Based on the official SDK v1.x simpleStreamableHttp example.
 *
 * @see resource/mcp/mcp-v1.md
 * @see resource/mcp/server-v1.md
 */
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import express from "express";
import cors from "cors";
import { randomUUID } from "crypto";
import { createBrowserMcpServer, createMcpServerFromProvider } from "./server.js";
import { PROVIDERS } from "../providers/types.js";
import { VERSION } from "../constants.js";
import { runPlaywrightTests } from "../runner/test-runner.js";

/**
 * Start HTTP server with multiple MCP providers
 * 
 * Based on the official SDK v1.x simpleStreamableHttp.ts example.
 * Key points:
 * - Uses express with JSON body parsing
 * - Creates new transport only on initialize requests
 * - Passes req.body to handleRequest() as third arg
 * - Stores transports by session ID
 *
 * Endpoints:
 * - /mcp/snap - Snap provider: lightweight @ref snapshot system (always available)
 * - /mcp/playwright - Playwright MCP provider (if enabled)
 * - /mcp - Alias for /mcp/snap (default)
 *
 * @param {object} options
 * @param {import('../browser/manager.js').BrowserManager} options.browser
 * @param {import('../providers/playwright-mcp.js').PlaywrightMcpProvider} [options.playwrightProvider]
 * @param {number} options.port
 * @returns {Promise<import('http').Server>}
 */
export async function startMultiProviderMcpServer({ browser, playwrightProvider, port = 5001 }) {
    const app = express();

    // JSON body parsing - MUST be before MCP routes
    app.use(express.json());

    // CORS for browser clients
    app.use(cors({
        origin: true,
        credentials: true,
        exposedHeaders: ["mcp-session-id"],
    }));

    // Transport storage per provider
    const snapTransports = {};
    const playwrightTransports = {};

    // Create the MCP servers (one per provider)
    const snapServer = createBrowserMcpServer(browser);
    const playwrightServer = playwrightProvider
        ? createMcpServerFromProvider(playwrightProvider)
        : null;

    /**
     * Create handler for an MCP endpoint
     * Following the official SDK v1.x pattern
     */
    function createMcpHandler(mcpServer, transports, providerName) {
        // POST handler for MCP requests
        const postHandler = async (req, res) => {
            const sessionId = req.headers["mcp-session-id"];

            try {
                let transport;

                if (sessionId && transports[sessionId]) {
                    // Reuse existing transport for this session
                    transport = transports[sessionId];
                } else if (isInitializeRequest(req.body)) {
                    // New initialization request - create new transport
                    // Also handles stale session IDs (e.g., after server restart)
                    transport = new StreamableHTTPServerTransport({
                        sessionIdGenerator: () => randomUUID(),
                        onsessioninitialized: (id) => {
                            transports[id] = transport;
                            console.log(`  MCP [${providerName}]: Session ${id.slice(0, 8)}... started`);
                        },
                    });

                    // Set up cleanup on transport close
                    transport.onclose = () => {
                        const sid = transport.sessionId;
                        if (sid && transports[sid]) {
                            console.log(`  MCP [${providerName}]: Session ${sid.slice(0, 8)}... closed`);
                            delete transports[sid];
                        }
                    };

                    // Connect transport to server BEFORE handling request
                    await mcpServer.connect(transport);

                    // Handle the request, passing body as third arg
                    await transport.handleRequest(req, res, req.body);
                    return;
                } else {
                    // Invalid request
                    res.status(400).json({
                        jsonrpc: "2.0",
                        error: {
                            code: -32000,
                            message: "Bad Request: No valid session ID provided",
                        },
                        id: null,
                    });
                    return;
                }

                // Handle with existing transport
                await transport.handleRequest(req, res, req.body);
            } catch (error) {
                console.error(`  MCP [${providerName}] Error:`, error.message);
                if (!res.headersSent) {
                    res.status(500).json({
                        jsonrpc: "2.0",
                        error: {
                            code: -32603,
                            message: "Internal server error",
                        },
                        id: null,
                    });
                }
            }
        };

        // GET handler for SSE streams
        const getHandler = async (req, res) => {
            const sessionId = req.headers["mcp-session-id"];

            if (!sessionId || !transports[sessionId]) {
                res.status(400).send("Invalid or missing session ID");
                return;
            }

            const transport = transports[sessionId];
            await transport.handleRequest(req, res);
        };

        // DELETE handler for session termination
        const deleteHandler = async (req, res) => {
            const sessionId = req.headers["mcp-session-id"];

            if (!sessionId || !transports[sessionId]) {
                res.status(400).send("Invalid or missing session ID");
                return;
            }

            const transport = transports[sessionId];
            await transport.handleRequest(req, res);
        };

        return { postHandler, getHandler, deleteHandler };
    }

    // Snap provider handlers
    const snapHandlers = createMcpHandler(snapServer, snapTransports, "snap");
    app.post("/mcp/snap", snapHandlers.postHandler);
    app.get("/mcp/snap", snapHandlers.getHandler);
    app.delete("/mcp/snap", snapHandlers.deleteHandler);

    // Default /mcp alias for snap provider
    app.post("/mcp", snapHandlers.postHandler);
    app.get("/mcp", snapHandlers.getHandler);
    app.delete("/mcp", snapHandlers.deleteHandler);

    // Playwright provider handlers (if available)
    if (playwrightServer) {
        const playwrightHandlers = createMcpHandler(playwrightServer, playwrightTransports, "playwright");
        app.post("/mcp/playwright", playwrightHandlers.postHandler);
        app.get("/mcp/playwright", playwrightHandlers.getHandler);
        app.delete("/mcp/playwright", playwrightHandlers.deleteHandler);
    }

    // ── Test Runner Endpoint ──────────────────────────────────────────
    // REST endpoint (not MCP) for running Playwright tests.
    // Receives project files, materializes to temp dir, runs tests, returns results.
    app.post("/run-tests", async (req, res) => {
        const { files, testFilter, headed } = req.body;

        if (!files || !Array.isArray(files) || files.length === 0) {
            res.status(400).json({
                success: false,
                error: "Missing or empty 'files' array in request body",
            });
            return;
        }

        console.log(`\n  [Runner] Running Playwright tests (${files.length} files${headed ? ", headed" : ""})...`);

        try {
            const result = await runPlaywrightTests({ files, testFilter, headed: !!headed });
            console.log(`  [Runner] Done: ${result.success ? "PASSED" : "FAILED"} (${result.duration || 0}ms)`);
            res.json(result);
        } catch (error) {
            console.error(`  [Runner] Error:`, error.message);
            res.status(500).json({
                success: false,
                phase: "server",
                error: error.message,
            });
        }
    });

    // Health check
    app.get("/health", (_req, res) => {
        res.json({
            status: "ok",
            version: VERSION,
            sdk: "v1.x",
            providers: {
                snap: {
                    available: true,
                    running: browser.isRunning(),
                    endpoint: "/mcp/snap",
                },
                playwright: {
                    available: !!playwrightProvider,
                    running: playwrightProvider?.isRunning() || false,
                    endpoint: playwrightProvider ? "/mcp/playwright" : null,
                },
            },
        });
    });

    // List providers
    app.get("/providers", (_req, res) => {
        const available = {
            snap: {
                ...PROVIDERS.snap,
                endpoint: `http://localhost:${port}/mcp/snap`,
                available: true,
            },
        };

        if (playwrightProvider) {
            available.playwright = {
                ...PROVIDERS["playwright-mcp"],
                endpoint: `http://localhost:${port}/mcp/playwright`,
                available: playwrightProvider.isRunning(),
            };
        }

        res.json({
            default: "snap",
            providers: available,
        });
    });

    return new Promise((resolve) => {
        const server = app.listen(port, () => {
            console.log(`  MCP Endpoints:`);
            console.log(`    Snap:       http://localhost:${port}/mcp/snap`);
            if (playwrightProvider) {
                console.log(`    Playwright: http://localhost:${port}/mcp/playwright`);
            }
            console.log(`    Default:    http://localhost:${port}/mcp`);
            resolve(server);
        });
    });
}
