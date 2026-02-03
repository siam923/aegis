# QA Local Agent

Lightweight browser automation agent. Web app connects via WebSocket to control a local browser.

## Structure

```
local-agent/
├── index.js           # Entry point
├── src/
│   ├── server.js      # WebSocket server
│   ├── browser.js     # Playwright control (swap for puppeteer/agent-browser)
│   └── handlers.js    # Message handlers (add new commands here)
└── package.json
```

## Quick Start

```bash
npm install    # Install deps
npm start      # Run agent
```

## Build Executable

```bash
npm run build  # Creates dist/qa-local-agent-win.exe, etc.
```

Users download and run - no Node.js needed.

## WebSocket API

Connect to `ws://localhost:5001` and send JSON.

### Browser Lifecycle
```js
// Launch with viewport config (for mobile/tablet testing)
{ type: 'launch', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
{ type: 'launch', viewport: { width: 1920, height: 1080 } }  // Desktop default
{ type: 'launch', noStream: true }  // Launch without auto-streaming

{ type: 'set_viewport', width: 768, height: 1024 }  // Change viewport
{ type: 'close' }  // Close browser
```

### Navigation
```js
{ type: 'navigate', url: 'https://example.com' }
{ type: 'open', url: '...' }  // alias (agent-browser style)
```

### Accessibility Tree (for AI - 93% less tokens than screenshots)
```js
{ type: 'snapshot' }           // Get elements with @refs
{ type: 'accessibility_tree' } // Get formatted text tree
```

Response:
```js
{
  type: 'snapshot',
  data: {
    url: '...',
    title: '...',
    elements: [
      { ref: '@e0', role: 'button', text: 'Submit', rect: {...} },
      { ref: '@e1', role: 'textbox', text: '', type: 'email', ... }
    ]
  }
}
```

### Interaction by @ref (for AI agents)
```js
{ type: 'click_ref', ref: '@e0' }           // Click by ref
{ type: 'fill_ref', ref: '@e1', text: '...' } // Fill input by ref
```

### Interaction by coordinates (for visual UI)
```js
{ type: 'click', x: 100, y: 200 }
{ type: 'type', text: 'hello' }
{ type: 'press', key: 'Enter' }
{ type: 'scroll', direction: 'down', pixels: 300 }
```

### Screenshots & Streaming
```js
{ type: 'screenshot' }    // Returns binary JPEG
{ type: 'stream_start' }  // 10fps JPEG frames
{ type: 'stream_stop' }
```

### Utilities
```js
{ type: 'wait', ms: 1000 }
{ type: 'wait_for', selector: '#loaded' }
{ type: 'evaluate', code: 'document.title' }
```

## Extending

**Add command** → Edit `src/handlers.js`
**Add browser method** → Edit `src/browser.js`
**Swap library** → Replace `src/browser.js` (keep same interface)

## First Run

```bash
npx playwright install chromium
```
