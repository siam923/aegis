"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useCallback } from "react";
import { HistoryApi } from "@/api/history/history.api";
import type { OffsetPaginationResponse } from "@/api/api-factory";

// Query keys
export const HISTORY_KEYS = {
  all: ["history"] as const,
  chats: (search?: string) => ["history", "chats", { search }] as const,
};

// Types
interface Chat {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

type ChatsResponse = OffsetPaginationResponse<Chat>;

/**
 * Hook for fetching user's chat history with search and pagination
 */
export function useHistory(token: string | undefined, initialLimit = 20) {
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch, isFetching } = useQuery<ChatsResponse>({
    queryKey: HISTORY_KEYS.chats(search),
    queryFn: async (): Promise<ChatsResponse> => {
      const result = await HistoryApi.getChats({
        token: token!,
        search: search || undefined,
        limit: initialLimit,
        page: 1,
      });
      // Cast the untyped API result to the expected type
      return result as unknown as ChatsResponse;
    },
    enabled: !!token,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: true, // Refetch when returning to window
    refetchOnMount: true, // Always refetch on mount if data is stale
  });

  const chats = data?.docs || [];
  const pagination = {
    total: data?.total || 0,
    pages: data?.pages || 1,
    page: data?.page || 1,
    limit: data?.limit || initialLimit,
    hasNext: data?.hasNext || false,
    hasPrev: data?.hasPrev || false,
  };

  // Search
  const handleSearch = useCallback((term: string) => {
    setSearch(term);
  }, []);

  const clearSearch = useCallback(() => {
    setSearch("");
  }, []);

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => HistoryApi.deleteChat({ id, token: token! }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: HISTORY_KEYS.all });

      const previousData = queryClient.getQueryData<ChatsResponse>(
        HISTORY_KEYS.chats(search)
      );

      if (previousData) {
        queryClient.setQueryData<ChatsResponse>(HISTORY_KEYS.chats(search), {
          ...previousData,
          docs: previousData.docs.filter((chat) => chat.id !== id),
          total: Math.max(0, previousData.total - 1),
        });
      }

      return { previousData };
    },
    onError: (_err, _id, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(HISTORY_KEYS.chats(search), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: HISTORY_KEYS.all });
    },
  });

  // Rename mutation
  const renameMutation = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      HistoryApi.renameChat({ id, title, token: token! }),
    onMutate: async ({ id, title }) => {
      await queryClient.cancelQueries({ queryKey: HISTORY_KEYS.all });

      const previousData = queryClient.getQueryData<ChatsResponse>(
        HISTORY_KEYS.chats(search)
      );

      if (previousData) {
        queryClient.setQueryData<ChatsResponse>(HISTORY_KEYS.chats(search), {
          ...previousData,
          docs: previousData.docs.map((chat) =>
            chat.id === id ? { ...chat, title } : chat
          ),
        });
      }

      return { previousData };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(HISTORY_KEYS.chats(search), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: HISTORY_KEYS.all });
    },
  });

  return {
    // Data
    chats,
    pagination,
    // State
    isLoading,
    isFetching,
    error,
    search,
    // Actions
    refetch,
    handleSearch,
    clearSearch,
    deleteChat: deleteMutation.mutateAsync,
    renameChat: renameMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    isRenaming: renameMutation.isPending,
  };
}
