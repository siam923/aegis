"use client";

import { Sparkles, ChevronRight } from "lucide-react";

export interface ChatEmptyStateProps {
  onSuggestionClick: (text: string) => void;
}

const suggestions = [
  {
    label: "Browse Github Trending",
    description: "Check the top repositories",
    text: "Go to github.com/trending and tell me about the top repository.",
  },
  {
    label: "Google Search Test",
    description: "Search and verify results",
    text: "Navigate to google.com, search for 'Playwright' and verify results.",
  },
  {
    label: "Form Interaction",
    description: "Fill and submit test forms",
    text: "Go to httpbin.org/forms/post, fill the form and submit it.",
  },
];

export function ChatEmptyState({ onSuggestionClick }: ChatEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-8">
      {/* Hero */}
      <div className="size-14 rounded-2xl bg-gradient-to-br from-violet-500/20 to-purple-600/20 border border-violet-500/30 flex items-center justify-center mb-4">
        <Sparkles size={24} className="text-violet-400" />
      </div>
      <h2 className="text-lg font-semibold text-foreground mb-1">
        Hi, I'm AEGIS
      </h2>
      <p className="text-sm text-muted-foreground text-center max-w-[260px] mb-6">
        I can browse websites, interact with elements, and run QA tests for you.
      </p>

      {/* Suggestions */}
      <div className="w-full space-y-2">
        <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider px-1">
          Try something
        </p>
        {suggestions.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => onSuggestionClick(s.text)}
            className="w-full flex items-center justify-between p-3 rounded-xl bg-card hover:bg-accent border border-border hover:border-border text-left transition-all group"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground group-hover:text-foreground">
                {s.label}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {s.description}
              </p>
            </div>
            <ChevronRight
              size={14}
              className="text-muted-foreground shrink-0 group-hover:translate-x-0.5 transition-transform"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
