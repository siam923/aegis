"use client";

/**
 * ThinkingMessage Component
 *
 * Displays a loading state while the AI is processing a request.
 * Follows Vercel AI SDK v6 pattern with avatar and animated dots.
 *
 * @see example.md lines 1823-1850 for reference implementation
 */

import { Sparkles } from "lucide-react";

export function ThinkingMessage() {
  return (
    <div
      className="group/message fade-in w-full animate-in duration-300"
      data-role="assistant"
      data-testid="message-assistant-loading"
    >
      <div className="flex items-start justify-start gap-3">
        {/* Avatar matching assistant messages */}
        <div className="-mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-background ring-1 ring-border">
          <div className="animate-pulse">
            <Sparkles size={14} className="text-muted-foreground" />
          </div>
        </div>

        {/* Thinking text with animated dots */}
        <div className="flex w-full flex-col gap-2 md:gap-4">
          <div className="flex items-center gap-1 p-0 text-muted-foreground text-sm">
            <span className="animate-pulse">Thinking</span>
            <span className="inline-flex">
              <span className="animate-bounce [animation-delay:0ms]">.</span>
              <span className="animate-bounce [animation-delay:150ms]">.</span>
              <span className="animate-bounce [animation-delay:300ms]">.</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
