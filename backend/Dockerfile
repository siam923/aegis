# =============================================================================
# QA Engine Backend - Production Dockerfile
# =============================================================================
#
# Multi-stage build with Node.js 24 Alpine
# Uses Playwright for browser automation via CDP connection to Browserless
#
# Architecture:
#   This container runs the AI agent with Playwright client.
#   Browserless container (separate) runs the actual Chrome browser.
#   They connect via CDP/WebSocket.
#
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Dependencies
# -----------------------------------------------------------------------------
FROM node:24-alpine AS deps

WORKDIR /app

COPY package.json ./

RUN npm install --omit=dev && \
    npm cache clean --force

# -----------------------------------------------------------------------------
# Stage 2: Production
# -----------------------------------------------------------------------------
FROM node:24-alpine AS production

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

# QA Agent - connects to Browserless via CDP
ENV BROWSER_WS_ENDPOINT=ws://browserless:3000

# Install minimal system dependencies for Playwright client
RUN apk add --no-cache \
    dumb-init \
    ca-certificates

# Copy dependencies
COPY --from=deps /app/node_modules ./node_modules

# Copy application source
COPY package.json ./
COPY src ./src

# Create non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 --ingroup nodejs app && \
    chown -R app:nodejs /app && \
    mkdir -p /tmp/qa-screenshots && \
    chown app:nodejs /tmp/qa-screenshots

USER app

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://localhost:4000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["dumb-init", "node", "src/server.js"]
