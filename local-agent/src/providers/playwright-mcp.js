/**
 * Playwright MCP Provider
 *
 * Wraps the official Microsoft @playwright/mcp server.
 * Spawns playwright-mcp as a subprocess and provides tools through our MCP server.
 *
 * @see https://github.com/microsoft/playwright-mcp
 * Installation: npx @playwright/mcp@latest
 */
import { spawn } from 'child_process';
import { z } from 'zod';

export class PlaywrightMcpProvider {
  constructor() {
    this.name = 'playwright-mcp';
    this.description = 'Official Microsoft @playwright/mcp with full features';
    this.process = null;
    this.ready = false;
    this.mcpEndpoint = null;
  }

  async initialize() {
    console.log(`  Provider: ${this.name}`);
    console.log(`  Starting @playwright/mcp...`);

    return new Promise((resolve, reject) => {
      // Spawn @playwright/mcp as stdio MCP server
      // Per docs: npx @playwright/mcp@latest
      this.process = spawn('npx', ['@playwright/mcp@latest'], {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: true,
      });

      let startupOutput = '';
      let startupError = '';

      this.process.stdout.on('data', (data) => {
        startupOutput += data.toString();
      });

      this.process.stderr.on('data', (data) => {
        const error = data.toString();
        startupError += error;
        // Check for ready signal
        if (error.includes('MCP') || error.includes('ready') || error.includes('listening')) {
          this.ready = true;
        }
      });

      this.process.on('error', (err) => {
        console.error('  Failed to start @playwright/mcp:', err.message);
        console.error('  Run: npx @playwright/mcp@latest');
        reject(new Error(`Failed to start @playwright/mcp: ${err.message}`));
      });

      this.process.on('close', (code) => {
        if (code !== 0 && code !== null && !this.ready) {
          console.error(`  @playwright/mcp exited with code ${code}`);
          console.error(`  stderr: ${startupError}`);
        }
        this.ready = false;
      });

      // Give it time to start, then assume it's ready if process is running
      setTimeout(() => {
        if (this.process && !this.process.killed) {
          this.ready = true;
          console.log(`  ✓ @playwright/mcp started`);
          resolve();
        } else {
          reject(new Error(`@playwright/mcp failed to start. Error: ${startupError}`));
        }
      }, 5000);
    });
  }

  async shutdown() {
    if (this.process) {
      this.process.kill();
      this.process = null;
      this.ready = false;
    }
  }

  isRunning() {
    return this.ready && this.process && !this.process.killed;
  }

  /**
   * Get tools - Playwright-MCP provides comprehensive browser automation tools.
   * We expose these as wrapper tools that communicate with the subprocess.
   */
  getTools() {
    const provider = this;

    // Since playwright-mcp uses stdio transport, we need to wrap it
    // For now, provide direct tools that match playwright-mcp's API
    return [
      {
        name: 'browser_navigate',
        description: 'Navigate to a URL in the browser (playwright)',
        inputSchema: {
          url: z.string().describe('The URL to navigate to'),
        },
        handler: async ({ url }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          // Send command to playwright-mcp via stdio
          return provider._sendCommand('browser_navigate', { url });
        },
      },
      {
        name: 'browser_snapshot',
        description: 'Get accessibility snapshot of the page (playwright)',
        inputSchema: {},
        handler: async () => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_snapshot', {});
        },
      },
      {
        name: 'browser_click',
        description: 'Click an element (playwright)',
        inputSchema: {
          element: z.string().describe('Human-readable element description'),
          ref: z.string().optional().describe('Exact target element ref from snapshot'),
        },
        handler: async ({ element, ref }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_click', { element, ref });
        },
      },
      {
        name: 'browser_type',
        description: 'Type text into an element (playwright)',
        inputSchema: {
          element: z.string().describe('Human-readable element description'),
          ref: z.string().optional().describe('Exact target element ref from snapshot'),
          text: z.string().describe('Text to type'),
          submit: z.boolean().optional().describe('Submit after typing'),
        },
        handler: async ({ element, ref, text, submit }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_type', { element, ref, text, submit });
        },
      },
      {
        name: 'browser_take_screenshot',
        description: 'Take a screenshot of the page (playwright)',
        inputSchema: {
          raw: z.boolean().optional().describe('Return raw base64 image'),
        },
        handler: async ({ raw }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_take_screenshot', { raw });
        },
      },
      {
        name: 'browser_select_option',
        description: 'Select an option from a dropdown (playwright)',
        inputSchema: {
          element: z.string().describe('Human-readable element description'),
          ref: z.string().optional().describe('Exact target element ref from snapshot'),
          values: z.array(z.string()).describe('Values to select'),
        },
        handler: async ({ element, ref, values }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_select_option', { element, ref, values });
        },
      },
      {
        name: 'browser_press_key',
        description: 'Press a keyboard key (playwright)',
        inputSchema: {
          key: z.string().describe('Key to press'),
        },
        handler: async ({ key }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_press_key', { key });
        },
      },
      {
        name: 'browser_wait_for',
        description: 'Wait for text to appear on the page (playwright)',
        inputSchema: {
          text: z.string().describe('Text to wait for'),
          timeout: z.number().optional().describe('Timeout in milliseconds'),
        },
        handler: async ({ text, timeout }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_wait_for', { text, timeout });
        },
      },
      {
        name: 'browser_tab_list',
        description: 'List all open tabs (playwright)',
        inputSchema: {},
        handler: async () => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_tab_list', {});
        },
      },
      {
        name: 'browser_tab_new',
        description: 'Open a new tab (playwright)',
        inputSchema: {
          url: z.string().optional().describe('URL to open in new tab'),
        },
        handler: async ({ url }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_tab_new', { url });
        },
      },
      {
        name: 'browser_tab_select',
        description: 'Switch to a tab by index (playwright)',
        inputSchema: {
          index: z.number().describe('Tab index'),
        },
        handler: async ({ index }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_tab_select', { index });
        },
      },
      {
        name: 'browser_tab_close',
        description: 'Close a tab by index (playwright)',
        inputSchema: {
          index: z.number().optional().describe('Tab index to close'),
        },
        handler: async ({ index }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_tab_close', { index });
        },
      },
      {
        name: 'browser_file_upload',
        description: 'Upload files to an input element (playwright)',
        inputSchema: {
          paths: z.array(z.string()).describe('File paths to upload'),
        },
        handler: async ({ paths }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_file_upload', { paths });
        },
      },
      {
        name: 'browser_pdf_save',
        description: 'Save the page as PDF (playwright)',
        inputSchema: {
          filename: z.string().optional().describe('Output filename'),
        },
        handler: async ({ filename }) => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_pdf_save', { filename });
        },
      },
      {
        name: 'browser_console_messages',
        description: 'Get console messages from the page (playwright)',
        inputSchema: {},
        handler: async () => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_console_messages', {});
        },
      },
      {
        name: 'browser_network_requests',
        description: 'Get network requests from the page (playwright)',
        inputSchema: {},
        handler: async () => {
          if (!provider.isRunning()) {
            return { content: [{ type: 'text', text: 'Playwright provider not running' }] };
          }
          return provider._sendCommand('browser_network_requests', {});
        },
      },
    ];
  }

  /**
   * Send command to playwright-mcp subprocess via MCP protocol over stdio
   * @private
   */
  async _sendCommand(method, params) {
    return new Promise((resolve) => {
      if (!this.process || !this.process.stdin) {
        resolve({ content: [{ type: 'text', text: 'Playwright process not available' }] });
        return;
      }

      const id = Date.now();
      const request = JSON.stringify({
        jsonrpc: '2.0',
        id,
        method: 'tools/call',
        params: {
          name: method,
          arguments: params,
        },
      }) + '\n';

      // Set up response handler
      const handler = (data) => {
        const output = data.toString();
        try {
          // Try to parse JSON-RPC response
          const lines = output.split('\n').filter(Boolean);
          for (const line of lines) {
            const response = JSON.parse(line);
            if (response.id === id) {
              this.process.stdout.off('data', handler);
              if (response.result) {
                resolve(response.result);
              } else if (response.error) {
                resolve({ content: [{ type: 'text', text: `Error: ${response.error.message}` }] });
              }
              return;
            }
          }
        } catch {
          // Not valid JSON, might be partial output
        }
      };

      this.process.stdout.on('data', handler);
      this.process.stdin.write(request);

      // Timeout
      setTimeout(() => {
        this.process.stdout.off('data', handler);
        resolve({ content: [{ type: 'text', text: `Command ${method} timed out` }] });
      }, 30000);
    });
  }
}
