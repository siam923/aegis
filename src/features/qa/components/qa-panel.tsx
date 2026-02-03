"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Play,
  Download,
  FolderOpen,
  ListChecks,
  AlertCircle,
  PanelLeft,
  PanelLeftClose,
  Terminal,
  CheckCircle2,
  XCircle,
  Clock,
  X,
  Loader2,
  Wand2,
} from "lucide-react";
import { TestCasesList } from "./test-cases-list";
import { FileTree } from "./file-tree";
import type { QAProject } from "@/lib/tools/qa";
import type { PlaywrightRunResult } from "@/lib/tools/browser/test-runner.handler";

interface QAPanelProps {
  project: QAProject | null;
  isLoading?: boolean;
  isRunning?: boolean;
  currentStepId?: string | null;
  runningTestCaseId?: string | null;
  connectionError?: string | null;
  chatCollapsed?: boolean;
  onToggleChat?: () => void;
  onRunAll?: () => void;
  onRunTestCase?: (testCaseId: string) => void;
  onExport?: () => void;
  onHealStep?: (stepId: string) => void;
  onRunPlaywright?: () => void;
  isPlaywrightRunning?: boolean;
  playwrightResults?: PlaywrightRunResult | null;
  playwrightError?: string | null;
  onClearPlaywrightResults?: () => void;
  /** Auto-heal: ask AI to fix a failed test */
  onAutoHeal?: (testCaseName: string, error: string) => void;
  /** Save file content from the code editor */
  onSaveFile?: (fileId: string, content: string) => Promise<void>;
  isSavingFile?: boolean;
}

export function QAPanel({
  project,
  isLoading,
  isRunning = false,
  currentStepId,
  runningTestCaseId,
  connectionError,
  chatCollapsed = false,
  onToggleChat,
  onRunAll,
  onRunTestCase,
  onExport,
  onHealStep,
  onRunPlaywright,
  isPlaywrightRunning = false,
  playwrightResults,
  playwrightError,
  onClearPlaywrightResults,
  onAutoHeal,
  onSaveFile,
  isSavingFile,
}: QAPanelProps) {
  const [activeTab, setActiveTab] = useState<"steps" | "files" | "results">("steps");

  const testCases = project?.testCases || [];
  const files = project?.files || [];
  const totalSteps = testCases.reduce((sum, tc) => sum + tc.steps.length, 0);
  const hasTestCases = testCases.length > 0;
  const hasFiles = files.length > 0;
  const hasResults = !!playwrightResults || !!playwrightError;

  // Auto-switch to results tab when results arrive
  const showResultsTab = hasResults || isPlaywrightRunning;

  return (
    <div className="flex flex-col h-full bg-card">
      {/* Unified header: Actions + Tabs */}
      <div className="h-11 px-3 flex items-center justify-between border-b shrink-0">
        {/* Left: Toggle chat + Run + Playwright Run + Export */}
        <div className="flex items-center gap-2">
          <button
            onClick={onToggleChat}
            className="size-7 rounded-md hover:bg-accent flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            title={chatCollapsed ? "Show chat" : "Hide chat"}
          >
            {chatCollapsed ? <PanelLeft size={16} /> : <PanelLeftClose size={16} />}
          </button>
          <Button
            size="sm"
            onClick={onRunAll}
            disabled={isRunning || isPlaywrightRunning || !hasTestCases}
            className="gap-1.5 h-7 text-xs"
          >
            <Play className="size-3" />
            {isRunning ? "Running..." : "Run All"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onRunPlaywright?.();
              setActiveTab("results");
            }}
            disabled={isPlaywrightRunning || isRunning || (!hasTestCases && !hasFiles)}
            className="gap-1.5 h-7 text-xs"
            title="Run tests with Playwright CLI (npx playwright test)"
          >
            <Terminal className="size-3" />
            {isPlaywrightRunning ? "Running..." : "Playwright"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onExport}
            disabled={!hasTestCases && !hasFiles}
            className="h-7 w-7 p-0"
            title="Export project as zip"
          >
            <Download className="size-3.5" />
          </Button>
        </div>

        {/* Right: Tabs */}
        <div className="flex gap-1">
          <button
            className={cn(
              "h-7 px-2.5 rounded-md text-xs flex items-center gap-1.5 transition-colors",
              activeTab === "steps"
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
            )}
            onClick={() => setActiveTab("steps")}
          >
            <ListChecks className="size-3.5" />
            Tests
            {testCases.length > 0 && (
              <span className="text-[10px] text-muted-foreground">
                {testCases.length}/{totalSteps}
              </span>
            )}
          </button>
          <button
            className={cn(
              "h-7 px-2.5 rounded-md text-xs flex items-center gap-1.5 transition-colors",
              activeTab === "files"
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
            )}
            onClick={() => setActiveTab("files")}
          >
            <FolderOpen className="size-3.5" />
            Files
            {files.length > 0 && (
              <span className="text-[10px] text-muted-foreground">{files.length}</span>
            )}
          </button>
          {showResultsTab && (
            <button
              className={cn(
                "h-7 px-2.5 rounded-md text-xs flex items-center gap-1.5 transition-colors",
                activeTab === "results"
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              )}
              onClick={() => setActiveTab("results")}
            >
              <Terminal className="size-3.5" />
              Results
              {playwrightResults?.summary && (
                <span
                  className={cn(
                    "text-[10px]",
                    playwrightResults.success
                      ? "text-green-500"
                      : "text-destructive"
                  )}
                >
                  {playwrightResults.summary.passed}/{playwrightResults.summary.total}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Connection error banner */}
      {connectionError && (
        <div className="px-3 py-2 bg-destructive/10 border-b border-destructive/20 flex items-center gap-2">
          <AlertCircle className="size-4 text-destructive shrink-0" />
          <span className="text-xs text-destructive">{connectionError}</span>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 min-h-0">
        {isLoading ? (
          <div className="p-4 text-center text-muted-foreground text-sm">
            Loading...
          </div>
        ) : activeTab === "steps" ? (
          hasTestCases ? (
            <ScrollArea className="h-full">
              <TestCasesList
                testCases={testCases}
                currentStepId={currentStepId}
                runningTestCaseId={runningTestCaseId}
                onRunTestCase={onRunTestCase}
                onHealStep={onHealStep}
              />
            </ScrollArea>
          ) : (
            <EmptyState />
          )
        ) : activeTab === "files" ? (
          <FileTree files={files} onSaveFile={onSaveFile} isSavingFile={isSavingFile} />
        ) : activeTab === "results" ? (
          <PlaywrightResultsView
            isRunning={isPlaywrightRunning}
            results={playwrightResults}
            error={playwrightError}
            onClear={onClearPlaywrightResults}
            onAutoHeal={onAutoHeal}
          />
        ) : null}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full p-6 text-center">
      <div className="size-12 rounded-full bg-muted flex items-center justify-center mb-3">
        <ListChecks className="size-6 text-muted-foreground" />
      </div>
      <p className="text-sm text-muted-foreground mb-1">No test cases yet</p>
      <p className="text-xs text-muted-foreground/70">
        Ask AI to &quot;test the login flow&quot; or similar
      </p>
    </div>
  );
}

// ── Playwright Results View ───────────────────────────────────────────

interface PlaywrightResultsViewProps {
  isRunning: boolean;
  results: PlaywrightRunResult | null | undefined;
  error: string | null | undefined;
  onClear?: () => void;
  onAutoHeal?: (testCaseName: string, error: string) => void;
}

function PlaywrightResultsView({
  isRunning,
  results,
  error,
  onClear,
  onAutoHeal,
}: PlaywrightResultsViewProps) {
  if (isRunning) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center gap-3">
        <Loader2 className="size-8 text-muted-foreground animate-spin" />
        <div>
          <p className="text-sm text-foreground mb-1">Running Playwright tests...</p>
          <p className="text-xs text-muted-foreground">
            Installing dependencies and executing test suite
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-destructive flex items-center gap-1.5">
            <XCircle className="size-4" />
            Execution Error
          </h3>
          {onClear && (
            <button onClick={onClear} className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
        <p className="text-xs text-destructive bg-destructive/10 rounded-md p-3 font-mono">
          {error}
        </p>
      </div>
    );
  }

  if (!results) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center">
        <Terminal className="size-8 text-muted-foreground mb-3" />
        <p className="text-sm text-muted-foreground">No test results yet</p>
        <p className="text-xs text-muted-foreground/70 mt-1">
          Click &quot;Playwright&quot; to run tests with the CLI
        </p>
      </div>
    );
  }

  // Install failure
  if (results.phase === "install") {
    return (
      <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-destructive flex items-center gap-1.5">
            <XCircle className="size-4" />
            Dependency Installation Failed
          </h3>
          {onClear && (
            <button onClick={onClear} className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
        <pre className="text-xs text-muted-foreground bg-muted rounded-md p-3 overflow-auto max-h-96 font-mono whitespace-pre-wrap">
          {results.error || results.stderr || "Unknown install error"}
        </pre>
      </div>
    );
  }

  // Test results
  const { summary, testResults } = results;

  return (
    <ScrollArea className="h-full">
      <div className="p-4 space-y-4">
        {/* Header with summary */}
        <div className="flex items-center justify-between">
          <h3
            className={cn(
              "text-sm font-medium flex items-center gap-1.5",
              results.success ? "text-green-500" : "text-destructive"
            )}
          >
            {results.success ? (
              <CheckCircle2 className="size-4" />
            ) : (
              <XCircle className="size-4" />
            )}
            {results.success ? "All Tests Passed" : "Tests Failed"}
          </h3>
          {onClear && (
            <button onClick={onClear} className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Summary stats */}
        {summary && (
          <div className="flex gap-4 text-xs">
            <span className="text-green-500 flex items-center gap-1">
              <CheckCircle2 className="size-3" />
              {summary.passed} passed
            </span>
            {summary.failed > 0 && (
              <span className="text-destructive flex items-center gap-1">
                <XCircle className="size-3" />
                {summary.failed} failed
              </span>
            )}
            {summary.skipped > 0 && (
              <span className="text-muted-foreground flex items-center gap-1">
                {summary.skipped} skipped
              </span>
            )}
            <span className="text-muted-foreground flex items-center gap-1">
              <Clock className="size-3" />
              {formatDuration(summary.duration)}
            </span>
          </div>
        )}

        {/* Individual test results */}
        {testResults && testResults.length > 0 && (
          <div className="space-y-1">
            {testResults.map((test, i) => (
              <TestResultRow key={i} test={test} onAutoHeal={onAutoHeal} />
            ))}
          </div>
        )}

        {/* Auto-heal all failures button */}
        {!results.success && onAutoHeal && testResults && testResults.some((t) => t.status === "failed" || t.status === "timedOut") && (
          <Button
            size="sm"
            variant="outline"
            className="w-full gap-1.5 text-xs"
            onClick={() => {
              const failures = testResults
                .filter((t) => t.status === "failed" || t.status === "timedOut")
                .map((t) => `${t.title}: ${t.error || "Unknown error"}`)
                .join("\n\n");
              const firstFailure = testResults.find((t) => t.status === "failed" || t.status === "timedOut");
              if (firstFailure) {
                onAutoHeal(firstFailure.title, failures);
              }
            }}
          >
            <Wand2 className="size-3" />
            Ask AI to Fix All Failures
          </Button>
        )}

        {/* Raw stderr if no parsed results */}
        {!testResults?.length && results.stderr && (
          <pre className="text-xs text-muted-foreground bg-muted rounded-md p-3 overflow-auto max-h-96 font-mono whitespace-pre-wrap">
            {results.stderr}
          </pre>
        )}
      </div>
    </ScrollArea>
  );
}

function TestResultRow({
  test,
  onAutoHeal,
}: {
  test: { title: string; status: string; duration: number; error?: string };
  onAutoHeal?: (testCaseName: string, error: string) => void;
}) {
  const isPassed = test.status === "passed";
  const isFailed = test.status === "failed" || test.status === "timedOut";

  return (
    <div
      className={cn(
        "rounded-md border px-3 py-2",
        isPassed && "border-green-500/20 bg-green-500/5",
        isFailed && "border-destructive/20 bg-destructive/5",
        !isPassed && !isFailed && "border-border"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isPassed ? (
            <CheckCircle2 className="size-3.5 text-green-500 shrink-0" />
          ) : isFailed ? (
            <XCircle className="size-3.5 text-destructive shrink-0" />
          ) : (
            <div className="size-3.5 rounded-full border border-muted-foreground shrink-0" />
          )}
          <span className="text-xs truncate">{test.title}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isFailed && onAutoHeal && (
            <button
              onClick={() => onAutoHeal(test.title, test.error || "Test failed")}
              className="text-[10px] text-primary hover:text-primary/80 flex items-center gap-0.5 transition-colors"
              title="Ask AI to fix this test"
            >
              <Wand2 className="size-3" />
              Fix
            </button>
          )}
          <span className="text-[10px] text-muted-foreground">
            {formatDuration(test.duration)}
          </span>
        </div>
      </div>
      {test.error && (
        <pre className="mt-2 text-[11px] text-destructive bg-destructive/10 rounded p-2 overflow-auto max-h-32 font-mono whitespace-pre-wrap">
          {test.error}
        </pre>
      )}
    </div>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
