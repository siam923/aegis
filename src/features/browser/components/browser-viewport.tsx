"use client";

import { useState } from "react";
import { Globe, PanelLeft, RotateCw, Monitor } from "lucide-react";

interface BrowserViewportProps {
  browserUrl: string;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
}

export function BrowserViewport({
  browserUrl,
  sidebarOpen,
  onToggleSidebar,
}: BrowserViewportProps) {
  const [currentUrl, setCurrentUrl] = useState(browserUrl);

  const handleRefresh = () => {
    const iframe = document.getElementById(
      "browser-frame",
    ) as HTMLIFrameElement;
    if (iframe) {
      iframe.src = iframe.src;
    }
  };

  return (
    <main className="flex-1 flex flex-col bg-zinc-950 overflow-hidden">
      {/* Toolbar */}
      <div className="h-12 bg-zinc-900 border-b border-zinc-800 flex items-center gap-3 px-3 shrink-0">
        {/* Toggle */}
        <button
          onClick={onToggleSidebar}
          className="h-8 w-8 rounded-lg hover:bg-zinc-800 flex items-center justify-center text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <PanelLeft size={16} />
        </button>

        {/* Divider */}
        <div className="h-5 w-px bg-zinc-800" />

        {/* URL Bar */}
        <div className="flex-1 flex items-center gap-2 h-8 px-3 bg-zinc-800/50 rounded-lg border border-zinc-700/50 text-xs text-zinc-400">
          <Globe size={12} className="text-zinc-500 shrink-0" />
          <span className="flex-1 truncate font-mono text-[11px]">
            {currentUrl === "about:blank"
              ? "Browser ready - Agent will navigate"
              : currentUrl}
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        </div>

        {/* Refresh */}
        <button
          onClick={handleRefresh}
          className="h-8 w-8 rounded-lg hover:bg-zinc-800 flex items-center justify-center text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <RotateCw size={14} />
        </button>
      </div>

      {/* Browser View */}
      <div className="flex-1 relative">
        {currentUrl === "about:blank" ? (
          // Empty state when no URL
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-900">
            <div className="text-center">
              <div className="h-16 w-16 rounded-2xl bg-zinc-800 flex items-center justify-center mx-auto mb-4">
                <Monitor size={28} className="text-zinc-600" />
              </div>
              <p className="text-zinc-500 text-sm">Browser ready</p>
              <p className="text-zinc-600 text-xs mt-1">
                Start a task and watch the agent work
              </p>
            </div>
          </div>
        ) : (
          <iframe
            id="browser-frame"
            src={currentUrl}
            className="absolute inset-0 w-full h-full border-none bg-white"
            title="Remote Browser"
            allow="clipboard-read; clipboard-write"
          />
        )}
      </div>
    </main>
  );
}
