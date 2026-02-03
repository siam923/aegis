/**
 * Browser MCP Client Hook
 *
 * Client-side hook for calling browser tools on the local agent.
 * Uses MCP over HTTP with SSE response handling.
 *
 * @example
 * ```tsx
 * const { callTool, isConnected, error } = useBrowserMcp();
 *
 * // In onToolCall callback:
 * const result = await callTool("browser_navigate", { url: "https://example.com" });
 * ```
 */
"use client";

import { useCallback, useRef, useState } from "react";
import type { BrowserToolName } from "./browser.definitions";

/** Local agent URL - can be configured via env */
const LOCAL_AGENT_URL =
  process.env.NEXT_PUBLIC_LOCAL_AGENT_URL || "http://localhost:5001";

/** MCP endpoint for snap provider */
const MCP_ENDPOINT = `${LOCAL_AGENT_URL}/mcp/snap`;

/** MCP JSON-RPC request */
interface McpRequest {
  jsonrpc: "2.0";
  method: string;
  params?: Record<string, unknown>;
  id: number;
}

/** MCP JSON-RPC response */
interface McpResponse {
  jsonrpc: "2.0";
  id: number;
  result?: {
    content?: Array<{
      type: string;
      text?: string;
      data?: string;
      url?: string;
    }>;
    [key: string]: unknown;
  };
  error?: {
    code: number;
    message: string;
  };
}

/** Tool call result */
export interface ToolResult {
  success: boolean;
  output?: unknown;
  error?: string;
}

/**
 * Parse SSE response to extract JSON-RPC message
 *
 * MCP StreamableHTTPServerTransport returns SSE format:
 * ```
 * event: message
 * data: {"jsonrpc":"2.0","id":1,"result":{...}}
 * ```
 */
async function parseResponse(response: Response): Promise<McpResponse> {
  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();

  // If it's JSON, parse directly
  if (contentType.includes("application/json")) {
    return JSON.parse(text);
  }

  // If it's SSE, extract the data from "data: {...}" lines
  if (contentType.includes("text/event-stream") || text.startsWith("event:")) {
    const lines = text.split("\n");
    for (const line of lines) {
      if (line.startsWith("data: ")) {
        const jsonStr = line.slice(6); // Remove "data: " prefix
        if (jsonStr.trim()) {
          return JSON.parse(jsonStr);
        }
      }
    }
    throw new Error("No data found in SSE response");
  }

  // Try parsing as JSON anyway
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Unexpected response format: ${text.slice(0, 100)}`);
  }
}

/**
 * Browser MCP client hook
 *
 * Manages MCP session and provides callTool function for client-side tool execution.
 */
export function useBrowserMcp() {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const requestIdRef = useRef(1);

  /**
   * Initialize MCP session if not already connected
   */
  const ensureSession = useCallback(async (): Promise<boolean> => {
    if (sessionIdRef.current) {
      return true;
    }

    try {
      const initRequest: McpRequest = {
        jsonrpc: "2.0",
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: {
            name: "qa-tool-browser",
            version: "1.0.0",
          },
        },
        id: requestIdRef.current++,
      };

      const response = await fetch(MCP_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify(initRequest),
      });

      // Parse response first to check for errors
      const data = await parseResponse(response);
      if (data.error) {
        throw new Error(data.error.message);
      }

      // Get session ID from response header
      const newSessionId = response.headers.get("mcp-session-id");
      if (newSessionId) {
        sessionIdRef.current = newSessionId;
        setIsConnected(true);
        setError(null);
        return true;
      }

      // No session ID received - this is an error
      throw new Error("No session ID received from server");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to connect to local agent";
      setError(message);
      setIsConnected(false);
      return false;
    }
  }, []);

  /**
   * Execute a single MCP tool call (no retry logic)
   * Returns shouldRetry=true if the session is stale and needs re-init.
   */
  const executeToolCall = useCallback(
    async (
      toolName: string,
      input: Record<string, unknown>
    ): Promise<{ result?: ToolResult; shouldRetry?: boolean }> => {
      try {
        const request: McpRequest = {
          jsonrpc: "2.0",
          method: "tools/call",
          params: {
            name: toolName,
            arguments: input,
          },
          id: requestIdRef.current++,
        };

        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        };

        if (sessionIdRef.current) {
          headers["mcp-session-id"] = sessionIdRef.current;
        }

        const response = await fetch(MCP_ENDPOINT, {
          method: "POST",
          headers,
          body: JSON.stringify(request),
        });

        if (!response.ok) {
          const errorText = await response.text();

          // Stale session — server restarted or session expired
          // Reset and signal retry with a fresh session
          if (response.status === 400 && errorText.includes("session")) {
            sessionIdRef.current = null;
            setIsConnected(false);
            return { shouldRetry: true };
          }

          throw new Error(
            `HTTP ${response.status}: ${errorText || response.statusText}`
          );
        }

        const data = await parseResponse(response);

        if (data.error) {
          const errorMsg = data.error.message;

          // Reset session on browser-closed errors to allow reconnection
          if (
            errorMsg.includes("closed") ||
            errorMsg.includes("Target") ||
            errorMsg.includes("Browser")
          ) {
            sessionIdRef.current = null;
            setIsConnected(false);
          }

          return { result: { success: false, error: errorMsg } };
        }

        // Extract output from MCP response
        const content = data.result?.content;
        let output: unknown;

        if (Array.isArray(content) && content.length > 0) {
          const first = content[0];

          if (first.type === "text" && first.text) {
            try {
              output = JSON.parse(first.text);
            } catch {
              output = first.text;
            }
          } else if (first.type === "image" && first.data) {
            output = { type: "image", data: first.data };
          } else if (first.type === "image-url" && first.url) {
            output = { type: "image-url", url: first.url };
          } else {
            output = first;
          }
        } else {
          output = data.result;
        }

        return { result: { success: true, output } };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Tool execution failed";

        // Reset session on connection or browser-closed errors
        if (
          message.includes("fetch") ||
          message.includes("network") ||
          message.includes("ECONNREFUSED") ||
          message.includes("closed") ||
          message.includes("Target") ||
          message.includes("Browser")
        ) {
          sessionIdRef.current = null;
          setIsConnected(false);
        }

        return { result: { success: false, error: message } };
      }
    },
    []
  );

  /**
   * Call a browser tool on the local agent
   *
   * Auto-recovers from stale sessions (e.g., after server restart)
   * by re-initializing and retrying once.
   */
  const callTool = useCallback(
    async (
      toolName: BrowserToolName,
      input: Record<string, unknown>
    ): Promise<ToolResult> => {
      // Ensure we have a session
      const hasSession = await ensureSession();
      if (!hasSession) {
        return {
          success: false,
          error: `Not connected to local agent. Is it running at ${LOCAL_AGENT_URL}?`,
        };
      }

      const { result, shouldRetry } = await executeToolCall(toolName, input);

      // Stale session — re-initialize and retry once
      if (shouldRetry) {
        const recovered = await ensureSession();
        if (!recovered) {
          return {
            success: false,
            error: `Session expired and reconnection failed. Is the agent running at ${LOCAL_AGENT_URL}?`,
          };
        }
        const retry = await executeToolCall(toolName, input);
        return retry.result ?? { success: false, error: "Retry failed" };
      }

      return result ?? { success: false, error: "No result" };
    },
    [ensureSession, executeToolCall]
  );

  /**
   * Reset the MCP session
   */
  const resetSession = useCallback(() => {
    sessionIdRef.current = null;
    setIsConnected(false);
    setError(null);
  }, []);

  return {
    callTool,
    isConnected,
    error,
    resetSession,
    agentUrl: LOCAL_AGENT_URL,
  };
}
