"use client";

import { type UIMessage } from "ai";
import { ArrowLeft, Sparkles } from "lucide-react";
import Link from "next/link";

// Vercel AI Elements
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputToolbar,
  PromptInputTools,
  PromptInputSubmit,
} from "@/components/elements/prompt-input";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/elements/conversation";

// Chat components
import { ChatMessage } from "./chat-message";
import { ChatEmptyState } from "./chat-empty-state";
import { ThinkingMessage } from "./thinking-message";

export interface ChatPanelProps {
  messages: UIMessage[];
  input: string;
  setInput: (value: string) => void;
  handleSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
  status: "streaming" | "submitted" | "ready" | "error";
  stop: () => void;
}

export function ChatPanel({
  messages,
  input,
  setInput,
  handleSubmit,
  isLoading,
  status,
  stop,
}: ChatPanelProps) {
  return (
    <div className="h-full flex flex-col bg-background">
      {/* Header */}
      <header className="h-12 px-3 flex items-center justify-between border-b border-border shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="size-7 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-sm">
            <Sparkles size={14} className="text-white" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground leading-tight">
              AEGIS
            </span>
            <span className="text-[10px] text-muted-foreground leading-tight">
              QA Agent
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Link
            href="/chat"
            className="size-7 rounded-md hover:bg-accent flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            title="Back to chat"
          >
            <ArrowLeft size={15} />
          </Link>
        </div>
      </header>

      {/* Messages */}
      <Conversation className="flex-1 min-h-0">
        <ConversationContent className="space-y-6 p-4">
          {messages.length === 0 ? (
            <ChatEmptyState onSuggestionClick={setInput} />
          ) : (
            <>
              {messages.map((m) => (
                <ChatMessage key={m.id} message={m as any} />
              ))}

              {/* Thinking/Loading State - shown when request is submitted but not yet streaming */}
              {status === "submitted" && <ThinkingMessage />}
            </>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {/* Input */}
      <div className="p-3 border-t border-border shrink-0">
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputTextarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message AEGIS..."
            disabled={isLoading}
          />
          <PromptInputToolbar>
            <PromptInputTools />
            <PromptInputSubmit
              status={status}
              disabled={isLoading ? false : !input.trim()}
              onClick={(e) => {
                if (isLoading) {
                  e.preventDefault();
                  stop();
                }
              }}
            />
          </PromptInputToolbar>
        </PromptInput>
        <p className="text-[10px] text-muted-foreground text-center mt-2 opacity-60">
          AEGIS can make mistakes. Verify important actions.
        </p>
      </div>
    </div>
  );
}
