"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  Globe,
  PanelLeft,
  RotateCw,
  Circle,
  Laptop,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface BrowserPanelProps {
  collapsed: boolean;
  onExpand: () => void;
  url?: string;
  screenshotUrl?: string;
}

// MCP Agent health check endpoint
const AGENT_HEALTH_URL =
  process.env.NEXT_PUBLIC_AGENT_URL || "http://localhost:5001";

export function BrowserPanel({
  collapsed,
  onExpand,
  url,
  screenshotUrl,
}: BrowserPanelProps) {
  const browserUrl = url || "about:blank";
  const [isPaused, setIsPaused] = useState(false);

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Toolbar */}
      <header className="h-12 px-3 flex items-center gap-2 border-b border-border bg-card shrink-0">
        {collapsed && (
          <button
            onClick={onExpand}
            className="size-8 rounded-lg hover:bg-accent flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          >
            <PanelLeft size={16} />
          </button>
        )}

        {/* Live/Off Toggle */}
        <div className="flex items-center gap-1.5 p-1 bg-muted/50 rounded-lg border border-border mr-2">
          <button
            onClick={() => setIsPaused(false)}
            className={cn(
              "flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-bold transition-all",
              !isPaused
                ? "bg-rose-500 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Circle
              size={8}
              className={cn("fill-current", !isPaused && "animate-pulse")}
            />
            <span>Live</span>
          </button>
          <button
            onClick={() => setIsPaused(true)}
            className={cn(
              "flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-bold transition-all",
              isPaused
                ? "bg-zinc-700 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <div className="size-2 rounded-full bg-current opacity-50" />
            <span>Off</span>
          </button>
        </div>
        {/* URL Bar */}
        <div className="flex-1 flex items-center gap-2.5 h-8 px-3 bg-muted/30 border border-border/50 rounded-lg overflow-hidden">
          <Globe size={12} className="text-muted-foreground shrink-0" />
          <span className="flex-1 text-[11px] text-muted-foreground font-mono truncate">
            {browserUrl === "about:blank"
              ? "Browser Ready - Waiting for task..."
              : browserUrl}
          </span>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="size-8 rounded-lg hover:bg-accent flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          title="Reload Interface"
        >
          <RotateCw size={14} />
        </button>
      </header>

      {/* Browser Viewport */}
      <main className="flex-1 relative bg-zinc-950 overflow-hidden">
        <AgentStatusPanel screenshotUrl={screenshotUrl} isPaused={isPaused} />
      </main>
    </div>
  );
}

type AgentStatus = "checking" | "connected" | "disconnected";

function AgentStatusPanel({
  screenshotUrl,
  isPaused,
}: {
  screenshotUrl?: string;
  isPaused: boolean;
}) {
  const [status, setStatus] = useState<AgentStatus>("checking");
  const [provider, setProvider] = useState<string>("unknown");
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  const checkHealth = useCallback(async () => {
    if (isPaused || !isMountedRef.current) {
      if (isMountedRef.current) setStatus("disconnected");
      return;
    }

    try {
      const res = await fetch(`${AGENT_HEALTH_URL}/health`, {
        method: "GET",
        cache: "no-store",
      });

      if (!isMountedRef.current) return;

      if (res.ok) {
        const data = await res.json();
        setStatus("connected");
        setProvider(data.provider || "custom");
      } else {
        setStatus("disconnected");
      }
    } catch {
      if (isMountedRef.current) setStatus("disconnected");
    }
  }, [isPaused]);

  useEffect(() => {
    isMountedRef.current = true;

    // Clear any existing interval first (StrictMode safety)
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    checkHealth();

    // Poll every 10 seconds when not paused (reduced frequency)
    if (!isPaused) {
      intervalRef.current = setInterval(checkHealth, 10000);
    }

    return () => {
      isMountedRef.current = false;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isPaused, checkHealth]);

  // Show screenshot if available
  if (screenshotUrl && status === "connected") {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-zinc-950">
        <img
          src={screenshotUrl}
          alt="Browser Screenshot"
          className="max-w-full max-h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center p-8 bg-zinc-950 text-zinc-400">
      {status === "connected" ? (
        <ConnectedStatus provider={provider} />
      ) : status === "checking" ? (
        <CheckingStatus />
      ) : (
        <DisconnectedStatus onRetry={checkHealth} />
      )}
    </div>
  );
}

function ConnectedStatus({ provider }: { provider: string }) {
  return (
    <div className="flex flex-col items-center gap-6 animate-in fade-in zoom-in duration-500">
      <div className="relative">
        <div className="size-24 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-blue-500/20 border border-emerald-500/30 flex items-center justify-center shadow-[0_0_30px_rgba(16,185,129,0.1)]">
          <Laptop size={48} className="text-emerald-400" />
        </div>
        <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-zinc-950 text-[10px] font-bold px-2 py-0.5 rounded-full border-2 border-zinc-950 flex items-center gap-1">
          <CheckCircle2 size={10} />
          MCP
        </div>
      </div>

      <div className="text-center space-y-2">
        <h3 className="text-lg font-medium text-zinc-200">
          Browser MCP Connected
        </h3>
        <p className="text-sm max-w-xs mx-auto opacity-70">
          The agent is controlling a Chrome browser via MCP.
        </p>
        <div className="flex items-center justify-center gap-2 mt-4 pt-4 border-t border-zinc-900">
          <span className="text-xs text-zinc-500">Provider:</span>
          <span className="text-xs text-emerald-400 font-mono">{provider}</span>
        </div>
      </div>
    </div>
  );
}

function CheckingStatus() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="size-8 border-3 border-zinc-800 border-t-emerald-500 rounded-full animate-spin" />
      <p className="text-sm text-zinc-500">Connecting to MCP Agent...</p>
    </div>
  );
}

function DisconnectedStatus({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-6 text-center max-w-sm">
      <div className="relative">
        <div className="size-20 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center">
          <AlertCircle size={40} className="text-amber-500" />
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-lg font-medium text-zinc-200">
          MCP Agent Not Running
        </h3>
        <p className="text-sm text-zinc-500">
          Start the Browser MCP server to enable browser automation.
        </p>
      </div>

      <div className="w-full p-4 bg-zinc-900/50 rounded-xl border border-zinc-800 space-y-3">
        <p className="text-xs text-zinc-400 font-medium">Quick Start:</p>
        <code className="block text-xs text-emerald-400 font-mono bg-zinc-950 p-3 rounded-lg">
          npx @classytic/browser-mcp
        </code>
        <p className="text-[10px] text-zinc-600">
          MCP Server will start on http://localhost:5001/mcp
        </p>
      </div>

      <button
        onClick={onRetry}
        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg flex items-center gap-2 transition-colors"
      >
        <RotateCw size={14} />
        Retry Connection
      </button>
    </div>
  );
}
