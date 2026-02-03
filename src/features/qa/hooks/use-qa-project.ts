"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { handleApiRequest } from "@/api/api-handler";
import type { QAProject, QATestCase, QAStep } from "@/lib/tools/qa";

// Query keys
export const QA_KEYS = {
  all: ["qa"] as const,
  project: (chatId: string) => ["qa", "project", chatId] as const,
};

/**
 * Fetch QA project data (files, test cases, and steps) for a chat
 */
async function fetchQAProject(chatId: string, token: string): Promise<QAProject> {
  return handleApiRequest<QAProject>("GET", `/api/history/qa/project/${chatId}`, {
    token,
  });
}

/**
 * Update step status
 */
async function updateStepStatus(
  stepId: string,
  status: string,
  token: string,
  errorMessage?: string
): Promise<void> {
  await handleApiRequest("PATCH", `/api/history/qa/step/${stepId}/status`, {
    token,
    body: { status, errorMessage },
  });
}

/**
 * Update file content
 */
async function updateFileContent(
  fileId: string,
  content: string,
  token: string
): Promise<void> {
  await handleApiRequest("PATCH", `/api/history/document/documentId/${fileId}`, {
    token,
    body: { content },
  });
}

/**
 * Export project as zip
 */
async function exportProject(chatId: string, token: string): Promise<void> {
  const result = await handleApiRequest<{ data: Blob; response: Response }>(
    "POST",
    `/api/history/qa/project/${chatId}/export`,
    { token }
  );

  const blob = result.data;
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `qa-tests-${chatId}.zip`;
  a.click();

  URL.revokeObjectURL(url);
}

/**
 * Hook for fetching and managing QA project data
 */
export function useQAProject(chatId: string | undefined, token: string | undefined) {
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery<QAProject>({
    queryKey: QA_KEYS.project(chatId || ""),
    queryFn: () => fetchQAProject(chatId!, token!),
    enabled: !!chatId && !!token,
    staleTime: 30 * 1000, // 30 seconds
    refetchOnWindowFocus: false,
  });

  // Update step status mutation with optimistic updates
  const updateStatusMutation = useMutation({
    mutationFn: ({
      stepId,
      status,
      errorMessage,
    }: {
      stepId: string;
      status: string;
      errorMessage?: string;
    }) => updateStepStatus(stepId, status, token!, errorMessage),
    onMutate: async ({ stepId, status, errorMessage }) => {
      await queryClient.cancelQueries({ queryKey: QA_KEYS.project(chatId || "") });

      const previous = queryClient.getQueryData<QAProject>(QA_KEYS.project(chatId || ""));

      if (previous) {
        // Helper to update a step
        const updateStep = (step: QAStep): QAStep =>
          step.id === stepId
            ? {
                ...step,
                metadata: {
                  ...step.metadata,
                  qaStep: {
                    ...step.metadata.qaStep,
                    status: status as QAStep["metadata"]["qaStep"]["status"],
                    errorMessage,
                  },
                },
              }
            : step;

        // Helper to compute test case status from steps
        const computeStatus = (steps: QAStep[]): QATestCase["status"] => {
          if (steps.length === 0) return "pending";
          const statuses = steps.map((s) => s.metadata.qaStep.status);
          if (statuses.every((s) => s === "passed")) return "passed";
          if (statuses.some((s) => s === "running")) return "running";
          if (statuses.some((s) => s === "failed")) return "failed";
          if (statuses.some((s) => s === "passed")) return "partial";
          return "pending";
        };

        queryClient.setQueryData<QAProject>(QA_KEYS.project(chatId || ""), {
          ...previous,
          testCases: previous.testCases.map((tc) => {
            const updatedSteps = tc.steps.map(updateStep);
            return {
              ...tc,
              steps: updatedSteps,
              status: computeStatus(updatedSteps),
            };
          }),
        });
      }

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(QA_KEYS.project(chatId || ""), context.previous);
      }
    },
  });

  // Export mutation
  const exportMutation = useMutation({
    mutationFn: () => exportProject(chatId!, token!),
  });

  // Update file content mutation with optimistic updates
  const updateFileMutation = useMutation({
    mutationFn: ({ fileId, content }: { fileId: string; content: string }) =>
      updateFileContent(fileId, content, token!),
    onMutate: async ({ fileId, content }) => {
      await queryClient.cancelQueries({ queryKey: QA_KEYS.project(chatId || "") });
      const previous = queryClient.getQueryData<QAProject>(QA_KEYS.project(chatId || ""));

      if (previous) {
        queryClient.setQueryData<QAProject>(QA_KEYS.project(chatId || ""), {
          ...previous,
          files: previous.files.map((f) =>
            f.id === fileId ? { ...f, content } : f
          ),
        });
      }

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(QA_KEYS.project(chatId || ""), context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QA_KEYS.project(chatId || "") });
    },
  });

  // Computed values
  const totalSteps = data?.testCases?.reduce((sum, tc) => sum + tc.steps.length, 0) ?? 0;
  const testCaseCount = data?.testCases?.length ?? 0;

  return {
    // Data
    project: data ?? null,
    testCases: data?.testCases ?? [],
    files: data?.files ?? [],
    // Computed
    totalSteps,
    testCaseCount,
    // State
    isLoading,
    error,
    // Actions
    refetch,
    updateStepStatus: updateStatusMutation.mutateAsync,
    exportProject: exportMutation.mutateAsync,
    isExporting: exportMutation.isPending,
    updateFile: updateFileMutation.mutateAsync,
    isUpdatingFile: updateFileMutation.isPending,
  };
}
