"use client";

/**
 * Chat Message Component
 *
 * Renders individual chat messages following AI SDK v6 patterns.
 * Only handles SDK v6 format: text parts and typed tool parts (tool-{toolName}).
 *
 * @see docs/example.md for Vercel's AI SDK v6 message rendering pattern
 */

import { Copy, RotateCcw, ThumbsUp, ThumbsDown } from "lucide-react";
import { Response } from "@/components/elements/response";
import { Actions, Action } from "@/components/elements/actions";
import { ChatToolCard } from "./chat-tool-card";

export interface ChatMessageProps {
  message: {
    id: string;
    role: "user" | "assistant" | "system";
    parts?: Array<{ type: string; text?: string; [key: string]: any }>;
  };
}

/**
 * Check if a part type is a typed tool part (SDK v6 format)
 * SDK v6 uses: tool-browser_navigate, tool-browser_screenshot, etc.
 */
function isTypedToolPart(type: string): boolean {
  if (!type.startsWith("tool-")) return false;
  // Skip old format - SDK v6 uses tool-{toolName} not tool-invocation/tool-result
  if (type === "tool-invocation" || type === "tool-result") return false;
  return true;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === "user";

  // User message - clean pill style
  if (isUser) {
    return (
      <div className="flex w-full justify-end">
        <div className="max-w-[85%]">
          {message.parts?.map((part, i) => {
            if (part.type === "text") {
              return (
                <div
                  key={i}
                  className="rounded-2xl bg-primary px-4 py-2 text-primary-foreground text-sm"
                >
                  {part.text || ""}
                </div>
              );
            }
            return null;
          })}
        </div>
      </div>
    );
  }

  // Assistant message - render text and typed tool parts (SDK v6 format only)
  return (
    <div className="w-full">
      <div className="flex flex-col gap-3">
        {message.parts?.map((part, i) => {
          const { type } = part;

          // Text content
          if (type === "text") {
            // Skip empty text parts
            if (!part.text?.trim()) return null;

            return (
              <div key={i} className="group relative">
                <div className="prose prose-sm dark:prose-invert max-w-none text-foreground [&>p]:leading-relaxed [&>p]:m-0 [&>p:not(:last-child)]:mb-3 [&>ul]:my-2 [&>ol]:my-2 [&>li]:my-0.5">
                  <Response>{part.text}</Response>
                </div>

                {/* Action buttons on hover */}
                <Actions className="mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Action tooltip="Copy">
                    <Copy size={13} />
                  </Action>
                  <Action tooltip="Regenerate">
                    <RotateCcw size={13} />
                  </Action>
                  <Action tooltip="Good response">
                    <ThumbsUp size={13} />
                  </Action>
                  <Action tooltip="Bad response">
                    <ThumbsDown size={13} />
                  </Action>
                </Actions>
              </div>
            );
          }

          // Typed tool parts (SDK v6 format: tool-browser_navigate, etc.)
          // Each typed tool has: state, input, output built-in
          if (isTypedToolPart(type)) {
            return <ChatToolCard key={part.toolCallId || i} part={part} />;
          }

          // Skip everything else (including old format: tool-invocation, tool-result)
          return null;
        })}
      </div>
    </div>
  );
}
