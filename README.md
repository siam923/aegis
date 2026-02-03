# AEGIS - AI-Powered QA Testing Agent

AEGIS is an autonomous QA engineer that lets you describe tests in natural language. It navigates websites, interacts with elements, records Playwright test scripts, and self-heals failing tests -- all through a conversational interface powered by **Gemini 3 Pro**.

Built for the **Gemini 3 Hackathon**.

## Demo

See AEGIS in action -- watch how it creates and runs Playwright tests from natural language:

<video src="./demo.mkv" controls width="100%" style="max-width: 800px;">
  Your browser doesn't support video playback. <a href="./demo.mkv">Download the demo video</a>
</video>

> **Note:** If the video doesn't play above, [click here to download demo.mkv](./demo.mkv)

## Architecture

```
qa-tool/                  # Next.js 16 frontend (React 19 + AI SDK v6)
backend/                  # Express 5 API server (MongoDB + JWT auth)
local-agent/              # Browser automation MCP server (Playwright)
```

> For simplicity this is not a monorepo. Each directory has its own `package.json` and `node_modules`.

## Prerequisites

- **Node.js** >= 18
- **MongoDB** running locally (default: `mongodb://localhost:27017/qa-engine`)
- **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey)

## Quick Start

### 1. Install dependencies

```bash
# Frontend (root)
npm install

# Backend
cd backend && npm install

# Local Agent (also installs Chromium automatically)
cd local-agent && npm install
```

### 2. Configure environment variables

**Frontend** -- copy `env.example` to `.env.local`:

```bash
cp env.example .env.local
```

```env
AUTH_SECRET=your-random-secret        # NextAuth secret (generate with: openssl rand -base64 32)
AUTH_TRUST_HOST=true
AUTH_URL=http://localhost:3000

NEXT_PUBLIC_API_URL=http://localhost:4000
LOCAL_AGENT_URL=http://localhost:5001

GOOGLE_GENERATIVE_AI_API_KEY=your-gemini-api-key
```

**Backend** -- copy `example.env` to `.env`:

```bash
cd backend
cp example.env .env
```

```env
X_API_KEY=your-api-key
MONGO_URI=mongodb://localhost:27017/qa-engine
JWT_SECRET=your-jwt-secret
JWT_EXPIRY=7d
```

The **local-agent** requires no env configuration.

### 3. Run all three services

Open three terminals:

```bash
# Terminal 1 -- Frontend (http://localhost:3000)
npm run dev

# Terminal 2 -- Backend API (http://localhost:4000)
cd backend && npm run dev

# Terminal 3 -- Browser Agent (http://localhost:5001)
cd local-agent && npm start
```

Or use the convenience scripts from the root:

```bash
npm run dev           # Frontend
npm run stream        # Backend (via root script)
npm run local-agent   # Browser agent (via root script)
```

### 4. Sign up and start chatting

Open [http://localhost:3000](http://localhost:3000), sign up with any email/password, and sign in. No email verification required.

## How It Works

1. **Chat with AEGIS** -- describe what you want to test in natural language
2. **Browser automation** -- AEGIS navigates websites using Playwright via MCP (Model Context Protocol)
3. **Test recording** -- each browser action is recorded as a Playwright test step
4. **Test execution** -- run the generated tests with real Playwright (headed mode, so you can watch)
5. **Self-healing** -- if tests fail, AEGIS reads the error, fixes the code, and re-runs

### Two Modes

| Mode | Trigger | What happens |
|------|---------|--------------|
| **General Browser** | "go to google", "click the button" | Direct browser automation, no test recording |
| **QA Testing** | "test the login flow", "create a test for..." | Full test scaffolding, step recording, Playwright execution |

### Browser MCP Providers

The local agent ships with two MCP providers -- choose based on your needs:

| Endpoint | Provider | Description |
|----------|----------|-------------|
| `/mcp/snap` (default) | Snap | Lightweight `@ref`-based snapshot system. Uses accessibility tree instead of screenshots, consuming ~93% fewer tokens. Ideal for AI agents. |
| `/mcp/playwright` | Playwright MCP | Official `@playwright/mcp` with full feature set (screenshots, tracing, network interception, etc.). |

Both are available simultaneously on the local agent. The frontend defaults to Snap (`/mcp/snap`) for cost-efficient AI interactions.

## Tech Stack

| Layer | Tech |
|-------|------|
| AI | Gemini 3 Pro via Vercel AI SDK v6 |
| Frontend | Next.js 16, React 19, TailwindCSS 4, shadcn/ui |
| Backend | Express 5, MongoDB (Mongoose), JWT auth |
| Browser | Playwright via MCP (Model Context Protocol) |
| Test Runner | Playwright CLI with JSON reporter |

## Project Structure

```
src/
  app/                  # Next.js routes (chat, auth)
  components/           # UI components (chat interface, panels)
  features/qa/          # QA-specific components and hooks
  lib/
    ai/                 # Model configuration
    tools/
      browser/          # Browser tool definitions + MCP client
      qa/               # QA tools (scaffold, record, codegen)
    conversation.ts     # Chat session management

backend/
  src/
    modules/            # Auth, history, storage modules
    server.js           # Express entry point

local-agent/
  src/
    mcp/                # MCP server (Streamable HTTP transport)
    runner/             # Playwright test runner
  index.js              # Entry point (port 5001)
```

## License

MIT
