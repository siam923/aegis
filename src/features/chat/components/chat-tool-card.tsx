"use client";

import {
  Globe,
  MousePointer,
  Type,
  Scan,
  MessageCircle,
  Camera,
  FileCode,
} from "lucide-react";
import {
  Tool,
  ToolHeader,
  ToolContent,
  ToolInput,
  ToolOutput,
} from "@/components/elements/tool";

// Tool configuration with icons and colors
export const toolConfig: Record<
  string,
  { icon: React.ElementType; label: string; color: string }
> = {
  // Browser tools (our MCP tools)
  navigate: { icon: Globe, label: "Navigate", color: "text-blue-500" },
  click: { icon: MousePointer, label: "Click", color: "text-amber-500" },
  type: { icon: Type, label: "Type", color: "text-purple-500" },
  snapshot: { icon: Scan, label: "Snapshot", color: "text-cyan-500" },
  screenshot: { icon: Camera, label: "Screenshot", color: "text-emerald-500" },
  scroll: { icon: FileCode, label: "Scroll", color: "text-indigo-500" },
  press_key: { icon: Type, label: "Press Key", color: "text-orange-500" },
  close: { icon: FileCode, label: "Close", color: "text-red-500" },
  // Legacy tools
  analyze_page: { icon: Scan, label: "Analyze Page", color: "text-cyan-500" },
  ask_user: { icon: MessageCircle, label: "Ask User", color: "text-rose-500" },
  capture_screenshot: { icon: Camera, label: "Screenshot", color: "text-emerald-500" },
  save_test: { icon: FileCode, label: "Save Test", color: "text-green-500" },
};

/**
 * Tool part from AI SDK v6
 * Type format: tool-{toolName} e.g. tool-browser_navigate
 */
export interface ChatToolCardProps {
  part: {
    type: string;
    toolCallId?: string;
    state?: "input-available" | "output-available" | "streaming" | string;
    input?: Record<string, unknown>;
    output?: unknown;
    errorText?: string;
  };
}

export function ChatToolCard({ part }: ChatToolCardProps) {
  // SDK v6 format: type = "tool-browser_navigate" → extract "browser_navigate"
  const toolName = part.type.slice(5); // Remove "tool-" prefix

  // Normalize for config lookup (remove "browser_" prefix if present)
  const configKey = toolName.replace("browser_", "");

  const config = toolConfig[configKey] || {
    icon: FileCode,
    label: configKey.replace(/_/g, " "),
    color: "text-muted-foreground",
  };
  const Icon = config.icon;

  // Build output display
  const output = part.output as { publicUrl?: string; url?: string; type?: string } | string | null;
  // Handle different output formats for screenshots
  // - { type: "image-url", url: "https://..." } - S3 uploaded
  // - { publicUrl: "https://..." } - legacy format
  // - { type: "image", data: "base64..." } - fallback base64
  const getImageUrl = (): string | null => {
    if (!output || typeof output !== "object") return null;
    if (output.type === "image-url" && output.url) return output.url;
    if (output.publicUrl) return output.publicUrl;
    return null;
  };

  const imageUrl = getImageUrl();
  const outputDisplay = imageUrl ? (
    <div className="p-3">
      <img
        src={imageUrl}
        alt="Screenshot"
        className="rounded-lg border border-border max-w-full h-auto"
      />
    </div>
  ) : output ? (
    <pre className="p-3 text-xs overflow-x-auto bg-muted/50 rounded-md font-mono text-muted-foreground">
      {typeof output === "string" ? output : JSON.stringify(output, null, 2)}
    </pre>
  ) : null;

  return (
    <Tool defaultOpen={false} className="border-border/50 shadow-sm bg-card/50">
      <ToolHeader
        type={config.label as any}
        state={part.state as any}
        icon={<Icon size={14} className={config.color} />}
      />
      <ToolContent>
        <ToolInput input={part.input} />
        {(part.output || part.errorText) && (
          <ToolOutput output={outputDisplay} errorText={part.errorText} />
        )}
      </ToolContent>
    </Tool>
  );
}
