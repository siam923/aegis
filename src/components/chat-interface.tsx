"use client";

/**
 * Chat Interface Component
 *
 * Main chat UI with resizable panels for chat and QA test panel.
 * Uses AI SDK v6 client-side tool execution pattern:
 * - Tools are defined on server WITHOUT execute functions
 * - Client receives tool calls via onToolCall
 * - Client executes tools on local agent and provides results via addToolOutput
 * - sendAutomaticallyWhen triggers auto-resubmit when all tools complete
 *
 * Client-side tools use two transports:
 * - Browser tools: MCP JSON-RPC to local agent
 * - Runner tools: REST POST to local agent /run-tests
 *
 * Screenshots are uploaded to S3 storage instead of storing base64 in database.
 *
 * Following Vercel AI SDK v6 best practices:
 * - No effects for tool detection - use onFinish callback instead
 * - Tool states checked inline during render
 * - sendAutomaticallyWhen for automatic resubmission
 *
 * @see https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage
 */

import { useState, useCallback, useEffect, useRef } from "react";
import { useChat, type UIMessage } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai";
import { generateUUID } from "@/lib/utils";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable";
import { ChatPanel } from "@/features/chat/components/chat-panel";
import { QAPanel, useQAProject, useTestRunner } from "@/features/qa";
import { usePlaywrightRunner } from "@/features/qa/hooks/use-playwright-runner";
import { useSearchParams } from "next/navigation";
import {
  useBrowserMcp,
  handleBrowserToolCall,
  handleTestRunnerToolCall,
  mapPlaywrightResults,
} from "@/lib/tools/browser";
import type { PlaywrightRunResult } from "@/lib/tools/browser/test-runner.handler";
import { FilesApi } from "@/api/storage/files-api";

/**
 * Check if messages contain completed QA tool calls
 * QA tools: qa_scaffold_project, qa_create_test_case, qa_record_step, etc.
 */
function hasCompletedQATools(messages: UIMessage[]): boolean {
  for (const msg of messages) {
    if (msg.role !== "assistant") continue;
    for (const part of msg.parts) {
      if (
        part.type.startsWith("tool-qa_") &&
        "state" in part &&
        (part as { state: string }).state === "output-available"
      ) {
        return true;
      }
    }
  }
  return false;
}

interface ChatInterfaceProps {
  id?: string;
  initialMessages?: UIMessage[];
  /** Auth token from server for API calls */
  accessToken?: string;
}

export function ChatInterface({
  id,
  initialMessages = [],
  accessToken,
}: ChatInterfaceProps) {
  const searchParams = useSearchParams();
  const query = searchParams.get("query");
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [input, setInput] = useState("");
  const hasAppendedQueryRef = useRef(false);

  // MCP client for local agent
  const { callTool, error: mcpError } = useBrowserMcp();

  // QA project data with refetch for real-time updates
  const {
    project,
    testCases,
    isLoading: isProjectLoading,
    updateStepStatus,
    exportProject,
    refetch: refetchProject,
    updateFile,
    isUpdatingFile,
  } = useQAProject(id, accessToken);

  // Test runner for executing test cases via local MCP agent (step-by-step replay)
  // IMPORTANT: Pass callTool to share the MCP session with AI tool calls
  const {
    runAll,
    runTestCase,
    currentStepId,
    runningTestCaseId,
    isRunning,
    connectionError,
  } = useTestRunner(testCases, {
    callTool,
    mcpError,
    onStepStart: (stepId) => {
      updateStepStatus({ stepId, status: "running" });
    },
    onStepComplete: (stepId, status, errorMessage) => {
      updateStepStatus({ stepId, status, errorMessage });
    },
  });

  /**
   * Sync QA test case/step statuses after a Playwright run completes.
   * Maps Playwright results back to QA test cases using sanitized name matching,
   * then updates each step's status via the backend API.
   */
  const syncStatusesAfterRun = useCallback(
    (results: PlaywrightRunResult) => {
      if (!testCases.length) return;

      const { mappedTestCases } = mapPlaywrightResults(results, testCases);

      for (const mapped of mappedTestCases) {
        // Find the QA test case to get its steps
        const tc = testCases.find((t) => t.testCaseId === mapped.testCaseId);
        if (!tc) continue;

        // Update all steps in this test case to the mapped status
        for (const step of tc.steps) {
          updateStepStatus({
            stepId: step.id,
            status: mapped.stepStatus,
            errorMessage: mapped.error,
          });
        }
      }
    },
    [testCases, updateStepStatus]
  );

  // Playwright CLI runner for running tests via npx playwright test
  const {
    runTests: runPlaywrightTests,
    clearResults: clearPlaywrightResults,
    isRunning: isPlaywrightRunning,
    results: playwrightResults,
    error: playwrightError,
  } = usePlaywrightRunner(project, { onRunComplete: syncStatusesAfterRun });

  /**
   * Upload screenshot to S3 storage
   * Used by browser tool handler to convert base64 to URL
   */
  const uploadScreenshot = useCallback(
    async (base64Data: string): Promise<string | null> => {
      if (!accessToken || !id) {
        console.warn("[Screenshot] No auth token or chat ID for upload");
        return null;
      }

      return FilesApi.uploadBase64Image({
        base64Data,
        chatId: id,
        token: accessToken,
        parentType: "message",
      });
    },
    [accessToken, id]
  );

  // Initialize chat with AI SDK v6 client-side tool execution
  const { messages, status, stop, sendMessage, addToolOutput } =
    useChat({
      id,
      messages: initialMessages,
      generateId: generateUUID,
      transport: new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest(request) {
          const lastMessage = request.messages.at(-1);
          // Tool completion: last message is assistant (has tool outputs to send back)
          const isToolCompletionFlow = lastMessage?.role !== "user";

          return {
            body: {
              id: id || request.id,
              // New user message: send only the last message (singular)
              // Tool completion: send all messages with tool outputs (plural)
              ...(isToolCompletionFlow
                ? { messages: request.messages }
                : { message: lastMessage }),
            },
          };
        },
      }),

      // Auto-resubmit when all client-side tools have results
      sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,

      // Handle client-side tool execution (browser tools + runner tools)
      // Screenshots are uploaded to S3 and returned as URLs
      onToolCall: async ({ toolCall }) => {
        if (toolCall.dynamic) return;

        const toolCallParam = {
          toolName: toolCall.toolName,
          toolCallId: toolCall.toolCallId,
          input: toolCall.input,
        };

        // Try runner tools first (REST to /run-tests)
        const handledByRunner = await handleTestRunnerToolCall(
          toolCallParam,
          addToolOutput,
          { project, onRunComplete: syncStatusesAfterRun }
        );
        if (handledByRunner) return;

        // Fall back to browser tools (MCP)
        await handleBrowserToolCall(
          toolCallParam,
          callTool,
          addToolOutput,
          { uploadScreenshot }
        );
      },

      // Refetch QA project when assistant message completes with QA tools
      // This replaces the inefficient useEffect that scanned all messages on every render
      onFinish: ({ messages: finishedMessages }) => {
        if (hasCompletedQATools(finishedMessages)) {
          refetchProject();
        }
      },
    });

  /**
   * Auto-heal: Send a message to the AI asking it to fix a failed test.
   * The AI will use qa_read_file → analyze error → qa_write_file → run_playwright_tests.
   */
  const handleAutoHeal = useCallback(
    (testCaseName: string, error: string) => {
      const prompt =
        `The test "${testCaseName}" failed with the following error:\n\n` +
        `\`\`\`\n${error}\n\`\`\`\n\n` +
        `Please fix this test failure:\n` +
        `1. Read the spec file using qa_read_file\n` +
        `2. Analyze the error and determine the fix\n` +
        `3. Update the file using qa_write_file\n` +
        `4. Run the tests again with run_playwright_tests to verify the fix`;

      sendMessage({ role: "user", parts: [{ type: "text", text: prompt }] });
    },
    [sendMessage]
  );

  // Auto-send query from URL params (following Vercel SDK pattern)
  // useRef guard prevents React StrictMode double-firing from sending the message twice
  useEffect(() => {
    if (query && !hasAppendedQueryRef.current) {
      hasAppendedQueryRef.current = true;
      sendMessage({
        role: "user",
        parts: [{ type: "text", text: query }],
      });
      window.history.replaceState({}, "", `/chat/${id}`);
    }
  }, [query, id, sendMessage]);

  const isLoading = status === "streaming" || status === "submitted";

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!input.trim() || isLoading) return;

      const text = input;
      setInput("");
      await sendMessage({ role: "user", parts: [{ type: "text", text }] });
    },
    [input, isLoading, sendMessage]
  );

  return (
    <div className="h-screen w-screen bg-background overflow-hidden relative">
      <ResizablePanelGroup direction="horizontal" className="h-full">
        {!chatCollapsed && (
          <>
            <ResizablePanel defaultSize={32} minSize={24} maxSize={45}>
              <ChatPanel
                messages={messages}
                input={input}
                setInput={setInput}
                handleSubmit={handleSubmit}
                isLoading={isLoading}
                status={status}
                stop={stop}
              />
            </ResizablePanel>
            <ResizableHandle className="w-px bg-border hover:bg-ring hover:w-1 transition-all duration-150" />
          </>
        )}
        <ResizablePanel defaultSize={chatCollapsed ? 100 : 65} minSize={40}>
          <QAPanel
            project={project}
            isLoading={isProjectLoading}
            isRunning={isRunning}
            currentStepId={currentStepId}
            runningTestCaseId={runningTestCaseId}
            connectionError={connectionError}
            chatCollapsed={chatCollapsed}
            onToggleChat={() => setChatCollapsed(!chatCollapsed)}
            onRunAll={runAll}
            onRunTestCase={runTestCase}
            onExport={exportProject}
            onRunPlaywright={() => runPlaywrightTests()}
            isPlaywrightRunning={isPlaywrightRunning}
            playwrightResults={playwrightResults}
            playwrightError={playwrightError}
            onClearPlaywrightResults={clearPlaywrightResults}
            onAutoHeal={handleAutoHeal}
            onSaveFile={(fileId, content) => updateFile({ fileId, content })}
            isSavingFile={isUpdatingFile}
          />
        </ResizablePanel>
      </ResizablePanelGroup>

      {/* MCP connection status indicator */}
      {mcpError && (
        <div className="fixed bottom-4 right-4 z-50 px-3 py-2 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
          Browser MCP not connected: {mcpError}
        </div>
      )}
    </div>
  );
}
