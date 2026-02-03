/**
 * Snap Browser Provider
 *
 * Lightweight browser automation with AI-optimized @ref snapshot system.
 * Uses BrowserManager directly.
 */
import { z } from 'zod';
import { BrowserManager } from '../browser/index.js';

export class SnapProvider {
  constructor() {
    this.name = 'snap';
    this.description = 'Lightweight browser automation with @ref snapshot system';
    this.browser = new BrowserManager();
  }

  async initialize() {
    // Browser launches on first navigation
    console.log(`  Provider: ${this.name}`);
  }

  async shutdown() {
    await this.browser.close();
  }

  isRunning() {
    return this.browser.isRunning();
  }

  /**
   * Get MCP tool definitions for custom provider
   * Returns tools compatible with McpServer.registerTool()
   */
  getTools() {
    const browser = this.browser;

    return [
      {
        name: 'browser_navigate',
        description: 'Navigate to a URL in the browser',
        inputSchema: {
          url: z.string().describe('The URL to navigate to'),
        },
        handler: async ({ url }) => {
          const result = await browser.navigate(url);
          return {
            content: [{ type: 'text', text: `Navigated to: ${result.url}\nTitle: ${result.title}` }],
          };
        },
      },
      {
        name: 'browser_snapshot',
        description: 'Get accessibility tree snapshot with interactive elements. Returns refs like @e0, @e1 for use with browser_click and browser_type.',
        inputSchema: {},
        handler: async () => {
          const snapshot = await browser.snapshot();
          if (!snapshot) {
            return { content: [{ type: 'text', text: 'Browser not running. Navigate to a URL first.' }] };
          }

          let output = `Page: ${snapshot.title}\nURL: ${snapshot.url}\n\nElements:\n`;
          for (const el of snapshot.elements) {
            const attrs = [];
            if (el.type) attrs.push(`type="${el.type}"`);
            if (el.name) attrs.push(`name="${el.name}"`);
            if (el.value) attrs.push(`value="${el.value}"`);
            if (el.checked) attrs.push('checked');

            output += `  ${el.ref} [${el.role}]${attrs.length ? ` (${attrs.join(', ')})` : ''}: "${el.text}"\n`;
          }

          return { content: [{ type: 'text', text: output }] };
        },
      },
      {
        name: 'browser_click',
        description: 'Click an element by @ref (e.g., @e0) or CSS selector (e.g., [data-testid="login"], button.submit). Use @refs from snapshot for AI interaction, or CSS selectors for test replay.',
        inputSchema: {
          ref: z.string().describe('Element @ref from snapshot (e.g., @e0) or CSS selector (e.g., [data-testid="login"])'),
        },
        handler: async ({ ref }) => {
          const result = await browser.clickRef(ref);
          return { content: [{ type: 'text', text: `Clicked ${result.clicked}: "${result.text}"` }] };
        },
      },
      {
        name: 'browser_type',
        description: 'Type text into an input element by @ref (e.g., @e0) or CSS selector (e.g., input[name="email"]). Use @refs from snapshot for AI interaction, or CSS selectors for test replay.',
        inputSchema: {
          ref: z.string().describe('Element @ref from snapshot (e.g., @e3) or CSS selector (e.g., input[name="email"])'),
          text: z.string().describe('Text to type'),
        },
        handler: async ({ ref, text }) => {
          const result = await browser.fillRef(ref, text);
          return { content: [{ type: 'text', text: `Typed into ${result.filled}: "${text}"` }] };
        },
      },
      {
        name: 'browser_scroll',
        description: 'Scroll the page up or down',
        inputSchema: {
          direction: z.enum(['up', 'down']).default('down').describe('Scroll direction'),
          pixels: z.number().default(300).describe('Pixels to scroll'),
        },
        handler: async ({ direction = 'down', pixels = 300 }) => {
          await browser.scroll(direction, pixels);
          return { content: [{ type: 'text', text: `Scrolled ${direction} ${pixels}px` }] };
        },
      },
      {
        name: 'browser_press_key',
        description: 'Press a keyboard key (Enter, Tab, Escape, etc.)',
        inputSchema: {
          key: z.string().describe('Key to press (e.g., Enter, Tab, Escape)'),
        },
        handler: async ({ key }) => {
          await browser.press(key);
          return { content: [{ type: 'text', text: `Pressed key: ${key}` }] };
        },
      },
      {
        name: 'browser_screenshot',
        description: 'Take a screenshot of the current page',
        inputSchema: {},
        handler: async () => {
          const buffer = await browser.screenshot();
          if (!buffer) {
            return { content: [{ type: 'text', text: 'Browser not running' }] };
          }
          return {
            content: [{ type: 'image', data: buffer.toString('base64'), mimeType: 'image/jpeg' }],
          };
        },
      },
      {
        name: 'browser_close',
        description: 'Close the browser',
        inputSchema: {},
        handler: async () => {
          await browser.close();
          return { content: [{ type: 'text', text: 'Browser closed' }] };
        },
      },
    ];
  }
}
