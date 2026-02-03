#!/usr/bin/env node
/**
 * @classytic/browser-mcp
 *
 * Browser automation MCP server for AI SDK clients.
 * Provides multiple providers on different endpoints:
 *   - /mcp/snap       - Lightweight with AI-optimized @ref snapshot system
 *   - /mcp/playwright - Official @playwright/mcp (full features)
 *   - /mcp            - Alias for /mcp/snap (default)
 *   - /run-tests      - REST endpoint for Playwright test execution
 */

import { VERSION, DEFAULT_MCP_PORT } from './src/constants.js';
import { startMultiProviderMcpServer } from './src/mcp/index.js';
import { BrowserManager } from './src/browser/index.js';
import { PlaywrightMcpProvider } from './src/providers/playwright-mcp.js';

// ── CLI flags ───────────────────────────────────────────────────────────
const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`
  @classytic/browser-mcp v${VERSION}

  Browser automation MCP server with Playwright test runner.

  USAGE
    npx @classytic/browser-mcp    Start the server
    browser-mcp --help            Show this help
    browser-mcp --version         Show version

  ENDPOINTS
    MCP:         http://localhost:${DEFAULT_MCP_PORT}/mcp
    Test runner: http://localhost:${DEFAULT_MCP_PORT}/run-tests
    Health:      http://localhost:${DEFAULT_MCP_PORT}/health

  BROWSER DATA
    Persistent sessions stored in ~/.classytic/browser-data

  STOPPING
    Press Ctrl+C to stop the server.
`);
  process.exit(0);
}

if (args.includes('--version') || args.includes('-v')) {
  console.log(VERSION);
  process.exit(0);
}

// ── Server startup ──────────────────────────────────────────────────────
const MCP_PORT = DEFAULT_MCP_PORT;

let mcpServer;
let browser;
let playwrightProvider;

async function start() {
  try {
    // Banner
    console.log(`
┌──────────────────────────────────────────┐
│     @classytic/browser-mcp v${VERSION}        │
├──────────────────────────────────────────┤
│  MCP:     http://localhost:${MCP_PORT}/mcp         │
│  Runner:  http://localhost:${MCP_PORT}/run-tests   │
│  Health:  http://localhost:${MCP_PORT}/health       │
└──────────────────────────────────────────┘
`);

    // Initialize snap browser (always available)
    browser = new BrowserManager();
    console.log('  Providers:');
    console.log('    ✓ snap (lightweight @ref snapshot system)');

    // Initialize @playwright/mcp (bundled by default)
    try {
      playwrightProvider = new PlaywrightMcpProvider();
      await playwrightProvider.initialize();
      console.log('    ✓ playwright (full features)');
    } catch (err) {
      console.log(`    ✗ playwright (${err.message})`);
      playwrightProvider = null;
    }

    console.log('');

    // Start multi-provider MCP server
    mcpServer = await startMultiProviderMcpServer({
      browser,
      playwrightProvider,
      port: MCP_PORT,
    });

    console.log('\n  Ready for connections.');
    console.log('  Press Ctrl+C to stop.\n');

    // Graceful shutdown
    let shuttingDown = false;
    async function shutdown() {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log('\n  Shutting down...');
      await browser.close();
      if (playwrightProvider) {
        await playwrightProvider.shutdown();
      }
      mcpServer.close();
      console.log('  Stopped.\n');
      process.exit(0);
    }

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('Failed to start:', error.message);
    process.exit(1);
  }
}

start();
