"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown, ChevronRight, Play, Wand2, FlaskConical } from "lucide-react";
import { ActionIcon } from "./action-icon";
import { StatusBadge } from "./status-badge";
import type { QATestCase, QAStep } from "@/lib/tools/qa";

interface TestCasesListProps {
  testCases: QATestCase[];
  currentStepId?: string | null;
  runningTestCaseId?: string | null;
  onRunTestCase?: (testCaseId: string) => void;
  onHealStep?: (stepId: string) => void;
}

export function TestCasesList({
  testCases,
  currentStepId,
  runningTestCaseId,
  onRunTestCase,
  onHealStep,
}: TestCasesListProps) {
  // Track which test cases are expanded
  const [expandedTestCases, setExpandedTestCases] = useState<Set<string>>(
    () => new Set(testCases.map((tc) => tc.testCaseId))
  );

  const toggleTestCase = (testCaseId: string) => {
    setExpandedTestCases((prev) => {
      const next = new Set(prev);
      if (next.has(testCaseId)) {
        next.delete(testCaseId);
      } else {
        next.add(testCaseId);
      }
      return next;
    });
  };

  if (testCases.length === 0) {
    return null;
  }

  return (
    <div className="p-2 space-y-2">
      {testCases.map((testCase, tcIndex) => {
        const isExpanded = expandedTestCases.has(testCase.testCaseId);
        const isRunning = runningTestCaseId === testCase.testCaseId;

        return (
          <div
            key={testCase.testCaseId}
            className="border rounded-lg overflow-hidden"
          >
            {/* Test case header */}
            <div
              className={cn(
                "flex items-center gap-2 p-2 bg-muted/30 hover:bg-muted/50 transition-colors cursor-pointer",
                isRunning && "bg-accent/50"
              )}
              onClick={() => toggleTestCase(testCase.testCaseId)}
            >
              {/* Expand/collapse icon */}
              <span className="text-muted-foreground">
                {isExpanded ? (
                  <ChevronDown className="size-4" />
                ) : (
                  <ChevronRight className="size-4" />
                )}
              </span>

              {/* Test case icon */}
              <FlaskConical className="size-4 text-muted-foreground" />

              {/* Test case number and name */}
              <span className="text-xs text-muted-foreground w-5">
                {tcIndex + 1}.
              </span>
              <span className="flex-1 text-sm font-medium truncate">
                {testCase.name}
              </span>

              {/* Step count */}
              <span className="text-xs text-muted-foreground">
                {testCase.steps.length} steps
              </span>

              {/* Status badge */}
              <StatusBadge status={testCase.status} />

              {/* Run button */}
              {onRunTestCase && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 w-6 p-0"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRunTestCase(testCase.testCaseId);
                  }}
                  disabled={isRunning}
                  title="Run this test case"
                >
                  <Play className="size-3" />
                </Button>
              )}
            </div>

            {/* Steps list (collapsible) */}
            {isExpanded && testCase.steps.length > 0 && (
              <div className="border-t">
                <StepsList
                  steps={testCase.steps}
                  currentStepId={currentStepId}
                  onHealStep={onHealStep}
                />
              </div>
            )}

            {/* Empty state for test case with no steps */}
            {isExpanded && testCase.steps.length === 0 && (
              <div className="p-3 text-xs text-muted-foreground text-center border-t">
                No steps recorded yet
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Individual steps within a test case */
interface StepsListProps {
  steps: QAStep[];
  currentStepId?: string | null;
  onHealStep?: (stepId: string) => void;
}

function StepsList({ steps, currentStepId, onHealStep }: StepsListProps) {
  return (
    <div className="p-1 space-y-0.5">
      {steps.map((step, index) => (
        <Collapsible key={step.id} className="group">
          <CollapsibleTrigger
            className={cn(
              "w-full flex items-center gap-2 p-2 rounded text-sm hover:bg-muted/50 transition-colors",
              currentStepId === step.id && "bg-accent"
            )}
          >
            <span className="text-muted-foreground text-xs w-5 shrink-0 pl-2">
              {index + 1}
            </span>
            <ActionIcon action={step.metadata.qaStep.action} />
            <span className="flex-1 truncate text-left text-xs">
              {step.title}
            </span>
            <StatusBadge status={step.metadata.qaStep.status} size="sm" />
            <ChevronDown className="size-3.5 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
          </CollapsibleTrigger>

          <CollapsibleContent className="pl-9 pr-2 pb-2 space-y-2">
            {/* Generated code */}
            <pre className="text-xs bg-muted/50 p-2 rounded overflow-x-auto">
              {step.content}
            </pre>

            {/* Parameters if any */}
            {step.metadata.qaStep.params &&
              Object.keys(step.metadata.qaStep.params).length > 0 && (
                <div className="text-xs text-muted-foreground">
                  <span className="font-medium">Params: </span>
                  {JSON.stringify(step.metadata.qaStep.params)}
                </div>
              )}

            {/* Heal button for failed steps */}
            {step.metadata.qaStep.status === "failed" && onHealStep && (
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  onHealStep(step.id);
                }}
                className="h-6 text-xs"
              >
                <Wand2 className="size-3 mr-1" />
                Heal
              </Button>
            )}

            {/* Error message for failed steps */}
            {step.metadata.qaStep.status === "failed" &&
              step.metadata.qaStep.errorMessage && (
                <p className="text-xs text-red-500">
                  {step.metadata.qaStep.errorMessage}
                </p>
              )}
          </CollapsibleContent>
        </Collapsible>
      ))}
    </div>
  );
}
