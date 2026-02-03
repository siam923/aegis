"use client";

import { useState, useEffect, useMemo } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";
import { ChevronRight, Folder, FolderOpen, FileCode, FileJson, FileText, Settings, X, Copy, Check, Pencil } from "lucide-react";
import {
  CodeBlock,
} from "@/components/ai-elements/code-block";
import type { BundledLanguage } from "shiki";
import type { QAProjectFile } from "@/lib/tools/qa";

// ============================================================================
// Types & Utils
// ============================================================================

interface TreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  children: TreeNode[];
  file?: QAProjectFile;
}

const ICONS: Record<string, React.ElementType> = {
  ".ts": FileCode, ".tsx": FileCode, ".js": FileCode,
  ".json": FileJson, ".md": FileText, ".sh": FileText, config: Settings,
};

const getIcon = (path: string, type?: string) =>
  type === "config" ? Settings : ICONS[path.slice(path.lastIndexOf("."))] || FileCode;

// Map file extensions to Shiki language identifiers
const LANGUAGE_MAP: Record<string, BundledLanguage> = {
  ".ts": "typescript",
  ".tsx": "tsx",
  ".js": "javascript",
  ".jsx": "jsx",
  ".json": "json",
  ".md": "markdown",
  ".sh": "bash",
  ".css": "css",
  ".html": "html",
  ".yaml": "yaml",
  ".yml": "yaml",
};

const getLanguage = (path: string): BundledLanguage => {
  const ext = path.slice(path.lastIndexOf("."));
  return LANGUAGE_MAP[ext] || "typescript";
};

function buildTree(files: QAProjectFile[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const file of files) {
    const parts = file.path.split("/");
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const name = parts[i];
      const isLast = i === parts.length - 1;
      let node = current.find((n) => n.name === name);

      if (!node) {
        node = { name, path: parts.slice(0, i + 1).join("/"), isFolder: !isLast, children: [], file: isLast ? file : undefined };
        current.push(node);
      }
      current = node.children;
    }
  }

  const sort = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => (a.isFolder === b.isFolder ? a.name.localeCompare(b.name) : a.isFolder ? -1 : 1));
    nodes.forEach((n) => sort(n.children));
  };
  sort(root);
  return root;
}

// ============================================================================
// FolderNode - Uses Collapsible
// ============================================================================

interface FolderNodeProps {
  node: TreeNode;
  level: number;
  selected: string | null;
  onSelect: (path: string) => void;
}

function FolderNode({ node, level, selected, onSelect }: FolderNodeProps) {
  const [open, setOpen] = useState(["tests", "pages", "tests/fixtures"].includes(node.path));

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        className="w-full flex items-center gap-1 py-1 text-xs hover:bg-accent/50 group"
        style={{ paddingLeft: level * 12 + 8 }}
      >
        <ChevronRight className={cn("size-3 text-muted-foreground transition-transform", open && "rotate-90")} />
        {open ? <FolderOpen className="size-4 text-amber-500" /> : <Folder className="size-4 text-amber-500" />}
        <span className="truncate">{node.name}</span>
        <Badge variant="secondary" className="ml-auto mr-2 h-4 px-1.5 text-[10px] opacity-0 group-hover:opacity-100">
          {node.children.length}
        </Badge>
      </CollapsibleTrigger>
      <CollapsibleContent>
        {node.children.map((child) =>
          child.isFolder ? (
            <FolderNode key={child.path} node={child} level={level + 1} selected={selected} onSelect={onSelect} />
          ) : (
            <FileNode key={child.path} node={child} level={level + 1} selected={selected} onSelect={onSelect} />
          )
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

// ============================================================================
// FileNode
// ============================================================================

interface FileNodeProps {
  node: TreeNode;
  level: number;
  selected: string | null;
  onSelect: (path: string) => void;
}

function FileNode({ node, level, selected, onSelect }: FileNodeProps) {
  const Icon = getIcon(node.path, node.file?.fileType);
  const isSelected = selected === node.path;

  return (
    <button
      onClick={() => onSelect(node.path)}
      className={cn(
        "w-full flex items-center gap-1.5 py-1 text-xs transition-colors",
        isSelected ? "bg-accent text-accent-foreground" : "hover:bg-accent/50"
      )}
      style={{ paddingLeft: level * 12 + 20 }}
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate">{node.name}</span>
    </button>
  );
}

// ============================================================================
// CodeViewer with Edit Mode
// ============================================================================

interface CodeViewerProps {
  file: QAProjectFile;
  onClose: () => void;
  onSave?: (fileId: string, content: string) => Promise<void>;
  isSaving?: boolean;
}

function CodeViewer({ file, onClose, onSave, isSaving }: CodeViewerProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(file.content);
  const [copied, setCopied] = useState(false);

  const lines = file.content.split("\n");
  const name = file.path.split("/").pop() || file.path;
  const Icon = getIcon(file.path, file.fileType);
  const language = getLanguage(file.path);

  // Reset edit state when file changes
  useEffect(() => {
    setEditContent(file.content);
    setIsEditing(false);
  }, [file.id, file.content]);

  const handleSave = async () => {
    if (!onSave) return;
    await onSave(file.id, editContent);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditContent(file.content);
    setIsEditing(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(isEditing ? editContent : file.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const hasChanges = isEditing && editContent !== file.content;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between border-b bg-muted/30 px-3 h-9">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="size-3.5 text-muted-foreground shrink-0" />
          <span className="text-xs font-mono truncate">{name}</span>
          <Badge variant="outline" className="text-[10px] h-4 px-1 shrink-0">
            {lines.length}
          </Badge>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isEditing ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-xs"
                onClick={handleCancel}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={handleSave}
                disabled={isSaving || !hasChanges}
              >
                {isSaving ? "Saving..." : "Save"}
              </Button>
            </>
          ) : (
            <>
              {onSave && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="size-6 flex items-center justify-center hover:bg-accent rounded text-muted-foreground hover:text-foreground transition-colors"
                  title="Edit file"
                >
                  <Pencil className="size-3" />
                </button>
              )}
              <button
                onClick={handleCopy}
                className="size-6 flex items-center justify-center hover:bg-accent rounded text-muted-foreground hover:text-foreground transition-colors"
                title="Copy to clipboard"
              >
                {copied ? <Check className="size-3 text-green-500" /> : <Copy className="size-3" />}
              </button>
            </>
          )}
          <button
            onClick={onClose}
            className="size-6 flex items-center justify-center hover:bg-accent rounded text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Content: Shiki viewer OR textarea editor */}
      <div className="flex-1 min-h-0">
        {isEditing ? (
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                e.preventDefault();
                const target = e.currentTarget;
                const start = target.selectionStart;
                const end = target.selectionEnd;
                const newValue = editContent.substring(0, start) + "  " + editContent.substring(end);
                setEditContent(newValue);
                requestAnimationFrame(() => {
                  target.selectionStart = target.selectionEnd = start + 2;
                });
              }
            }}
            className="w-full h-full p-4 font-mono text-sm bg-background text-foreground resize-none outline-none border-none leading-relaxed"
            spellCheck={false}
            autoFocus
          />
        ) : (
          <CodeBlock
            code={file.content}
            language={language}
            showLineNumbers
            className="flex flex-col h-full border-0 rounded-none overflow-hidden [&_.relative]:flex-1 [&_.relative]:min-h-0"
          />
        )}
      </div>
    </div>
  );
}

// ============================================================================
// FileTree (Export)
// ============================================================================

interface FileTreeProps {
  files: QAProjectFile[];
  onSaveFile?: (fileId: string, content: string) => Promise<void>;
  isSavingFile?: boolean;
}

export function FileTree({ files, onSaveFile, isSavingFile }: FileTreeProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const tree = useMemo(() => buildTree(files), [files]);
  const selectedFile = files.find((f) => f.path === selected);

  if (!files.length) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
        No files yet
      </div>
    );
  }

  return (
    <ResizablePanelGroup direction="horizontal" className="h-full">
      {/* Tree sidebar - resizable */}
      <ResizablePanel defaultSize={30} minSize={20} maxSize={50}>
        <ScrollArea className="h-full">
          <div className="py-1">
            {tree.map((node) =>
              node.isFolder ? (
                <FolderNode key={node.path} node={node} level={0} selected={selected} onSelect={setSelected} />
              ) : (
                <FileNode key={node.path} node={node} level={0} selected={selected} onSelect={setSelected} />
              )
            )}
          </div>
        </ScrollArea>
      </ResizablePanel>

      <ResizableHandle className="w-px bg-border hover:bg-ring hover:w-1 transition-all" />

      {/* Code viewer / editor */}
      <ResizablePanel defaultSize={70} minSize={40}>
        {selectedFile ? (
          <CodeViewer
            file={selectedFile}
            onClose={() => setSelected(null)}
            onSave={onSaveFile}
            isSaving={isSavingFile}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-2">
            <FileCode className="size-8 opacity-30" />
            <span className="text-sm">Select a file to view</span>
          </div>
        )}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
