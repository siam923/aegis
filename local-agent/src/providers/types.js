/**
 * Browser Provider Interface
 *
 * Common interface for different browser automation backends.
 * @typedef {Object} BrowserProvider
 * @property {string} name - Provider name
 * @property {string} description - Human-readable description
 * @property {() => Promise<void>} initialize - Initialize the provider
 * @property {() => Promise<void>} shutdown - Cleanup resources
 * @property {() => Object} getTools - Get MCP tools for this provider
 * @property {() => boolean} isRunning - Check if browser is running
 */

/**
 * @typedef {Object} ProviderInfo
 * @property {string} name
 * @property {string} description
 * @property {string[]} features
 */

export const PROVIDERS = {
  snap: {
    name: 'snap',
    description: 'Lightweight browser automation with AI-optimized @ref snapshot system',
    features: [
      'Simple @ref element references (@e0, @e1, etc.)',
      'Optimized accessibility tree for AI',
      'Single binary distribution',
      'Persistent browser sessions',
    ],
  },
  'playwright-mcp': {
    name: 'playwright-mcp',
    description: 'Official Microsoft @playwright/mcp with full Playwright features',
    features: [
      'Full Playwright API',
      'File uploads and downloads',
      'PDF generation',
      'Network interception',
      'Console log capture',
      'Tab management',
    ],
  },
};
