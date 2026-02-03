"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  MessageSquare,
  Clock,
  Loader2,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useHistory } from "@/hooks/query/useHistory";
import { generateUUID } from "@/lib/utils";
import { cn } from "@/lib/utils";

interface Chat {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

function formatRelativeTime(date: string): string {
  const now = new Date();
  const then = new Date(date);
  const diffMs = now.getTime() - then.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return then.toLocaleDateString();
}

interface HomePageProps {
  accessToken?: string;
}

export function HomePage({ accessToken }: HomePageProps) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const {
    chats,
    isLoading,
    deleteChat,
    renameChat,
    isDeleting,
    isRenaming,
  } = useHistory(accessToken);

  const handleStartSession = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isStarting) return;

    setIsStarting(true);
    const newId = generateUUID();

    if (input.trim()) {
      router.push(`/chat/${newId}?query=${encodeURIComponent(input.trim())}`);
    } else {
      router.push(`/chat/${newId}`);
    }
  };

  const handleOpenChat = (chatId: string) => {
    router.push(`/chat/${chatId}`);
  };

  const handleDelete = async (e: React.MouseEvent, chatId: string) => {
    e.stopPropagation();
    if (isDeleting) return;

    try {
      await deleteChat(chatId);
    } catch (error) {
      console.error("Failed to delete chat:", error);
    }
  };

  const handleStartRename = (e: React.MouseEvent, chat: Chat) => {
    e.stopPropagation();
    setEditingId(chat.id);
    setEditTitle(chat.title);
  };

  const handleRename = async (chatId: string) => {
    if (!editTitle.trim() || isRenaming) return;

    try {
      await renameChat({ id: chatId, title: editTitle.trim() });
      setEditingId(null);
      setEditTitle("");
    } catch (error) {
      console.error("Failed to rename chat:", error);
    }
  };

  const handleRenameKeyDown = (e: React.KeyboardEvent, chatId: string) => {
    if (e.key === "Enter") {
      handleRename(chatId);
    } else if (e.key === "Escape") {
      setEditingId(null);
      setEditTitle("");
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-16">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-3xl font-semibold text-foreground mb-2">
            QA Testing Assistant
          </h1>
          <p className="text-muted-foreground">
            Start a new browser automation session or continue a previous one
          </p>
        </div>

        {/* New Session Input */}
        <form onSubmit={handleStartSession} className="mb-12">
          <div className="flex gap-3">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Describe what you want to test..."
              className="h-12 text-base"
              disabled={isStarting}
            />
            <Button
              type="submit"
              size="lg"
              className="h-12 px-6"
              disabled={isStarting}
            >
              {isStarting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <>
                  <Plus className="size-4" />
                  Start
                </>
              )}
            </Button>
          </div>
        </form>

        {/* Previous Sessions */}
        <div>
          <h2 className="text-sm font-medium text-muted-foreground mb-4">
            Previous Sessions
          </h2>

          {isLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : chats.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <MessageSquare className="size-8 mx-auto mb-3 opacity-50" />
              <p>No previous sessions</p>
              <p className="text-sm mt-1">
                Start a new session to begin testing
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {chats.map((chat: Chat) => (
                <div
                  key={chat.id}
                  onClick={() => !editingId && handleOpenChat(chat.id)}
                  className={cn(
                    "w-full p-4 rounded-lg border bg-card",
                    "flex items-center justify-between gap-4",
                    "transition-colors cursor-pointer",
                    "hover:bg-accent/50 hover:border-accent-foreground/20",
                    editingId === chat.id && "cursor-default"
                  )}
                >
                  <div className="flex-1 min-w-0">
                    {editingId === chat.id ? (
                      <Input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={(e) => handleRenameKeyDown(e, chat.id)}
                        onBlur={() => handleRename(chat.id)}
                        className="h-8"
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : (
                      <h3 className="font-medium text-foreground truncate">
                        {chat.title}
                      </h3>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="size-3" />
                      {formatRelativeTime(chat.updatedAt || chat.createdAt)}
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <MoreVertical className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={(e) => handleStartRename(e, chat)}
                        >
                          <Pencil className="size-4 mr-2" />
                          Rename
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={(e) => handleDelete(e, chat.id)}
                          disabled={isDeleting}
                        >
                          <Trash2 className="size-4 mr-2" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
