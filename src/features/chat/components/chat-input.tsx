"use client";

import { Send, Loader2 } from "lucide-react";

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
}

export function ChatInput({
  value,
  onChange,
  onSubmit,
  isLoading,
}: ChatInputProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="p-4 border-t border-zinc-800 shrink-0">
      <form onSubmit={handleSubmit} className="relative">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full h-12 pl-4 pr-12 text-sm bg-zinc-800 rounded-xl border border-zinc-700 focus:border-zinc-600 focus:outline-none focus:ring-1 focus:ring-zinc-600 placeholder:text-zinc-500 text-zinc-100"
          placeholder="Describe what you want to test..."
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading || !value.trim()}
          className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40 disabled:hover:bg-zinc-700 flex items-center justify-center transition-colors"
        >
          {isLoading ? (
            <Loader2 size={14} className="text-zinc-300 animate-spin" />
          ) : (
            <Send size={14} className="text-zinc-300" />
          )}
        </button>
      </form>
    </div>
  );
}
