"use client";

import { Bot, X } from "lucide-react";

interface ChatHeaderProps {
  onClose?: () => void;
}

export function ChatHeader({ onClose }: ChatHeaderProps) {
  return (
    <header className="h-14 border-b border-zinc-800 flex items-center justify-between px-4 shrink-0">
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-zinc-600 to-zinc-700 flex items-center justify-center">
          <Bot size={16} className="text-zinc-200" />
        </div>
        <div>
          <h1 className="text-sm font-semibold text-zinc-100">AEGIS</h1>
          <p className="text-[10px] text-zinc-500 -mt-0.5">QA Agent</p>
        </div>
      </div>
      {onClose && (
        <button
          onClick={onClose}
          className="h-7 w-7 rounded-md hover:bg-zinc-800 flex items-center justify-center text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <X size={14} />
        </button>
      )}
    </header>
  );
}
