"use client";
import { DocumentApi } from "@/api/history/document.api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useCallback, useEffect } from "react";

export const DOCUMENT_QUERY_KEYS = {
  all: ["document"],
  byId: (id) => ["document", "id", id],
};

/**
 * Hook for fetching chat history by agent with search and pagination
 */
export function useDocumentById(id, token) {
  const shouldFetch = !!(id && id !== 'init' && id !== null);

  
  // Don't create query at all if we shouldn't fetch
  const queryResult = useQuery({
    queryKey: DOCUMENT_QUERY_KEYS.byId(id || 'disabled'),
    queryFn: shouldFetch ? async () => {
      const response = await DocumentApi.getAll({token, params: {id}});
      return response;
    } : () => {
      return Promise.resolve({ docs: [] });
    },
    enabled: shouldFetch,
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  });

  const documents = queryResult.data?.docs || [];
 
  return {
    document: documents[0],
    isLoading: shouldFetch ? queryResult.isLoading : false,
    error: queryResult.error,
    refetch: queryResult.refetch,
  };
}


/**
 * Hook for agent CRUD operations
 */
export function useDocumentActions(token) {
  const queryClient = useQueryClient();



  // Update agent mutation
  const updateDocumentMutation = useMutation({
    mutationFn: ({ id, data }) => DocumentApi.updateById({ token, id, data }),
    onSuccess: (updatedDocument, variables) => {
      // Invalidate the specific document query using the id from variables
      // queryClient.invalidateQueries({ 
      //   queryKey: DOCUMENT_QUERY_KEYS.byId(variables.id) 
      // });
    },
    onError: (error) => {
      // Error handling will be done in the component
      throw error;
    },
  });

  
  return {
    updateDocument: updateDocumentMutation.mutateAsync, 
    isUpdating: updateDocumentMutation.isPending,
  };
}