/**
 * Browser Providers
 *
 * Allows switching between different browser automation backends:
 * - snap: Lightweight BrowserManager with @ref snapshot system
 * - playwright-mcp: Official Microsoft playwright-mcp (more features)
 */

export { SnapProvider } from './custom.js';
export { PlaywrightMcpProvider } from './playwright-mcp.js';

/**
 * Get provider by name
 * @param {string} name - Provider name ('snap' | 'playwright-mcp')
 * @returns {Promise<import('./types.js').BrowserProvider>}
 */
export async function getProvider(name = 'snap') {
  switch (name) {
    case 'playwright-mcp':
      const { PlaywrightMcpProvider } = await import('./playwright-mcp.js');
      return new PlaywrightMcpProvider();
    case 'snap':
    default:
      const { SnapProvider } = await import('./custom.js');
      return new SnapProvider();
  }
}
