"use client";

import { cn } from "@/lib/utils";
import { CheckCircle2, Circle, Loader2, XCircle, CircleDot } from "lucide-react";
import type { QAStepStatus, QATestCaseStatus } from "@/lib/tools/qa";

/** Combined status type for both steps and test cases */
type StatusType = QAStepStatus | QATestCaseStatus;

interface StatusBadgeProps {
  status: StatusType;
  className?: string;
  /** Size variant: 'sm' for compact, 'default' for normal */
  size?: "sm" | "default";
  /** Whether to show the label text */
  showLabel?: boolean;
}

const statusConfig: Record<StatusType, {
  icon: React.ElementType;
  label: string;
  color: string;
  iconExtra?: string;
}> = {
  pending: {
    icon: Circle,
    label: "Pending",
    color: "text-muted-foreground",
  },
  running: {
    icon: Loader2,
    label: "Running",
    color: "text-blue-500",
    iconExtra: "animate-spin",
  },
  passed: {
    icon: CheckCircle2,
    label: "Passed",
    color: "text-green-500",
  },
  failed: {
    icon: XCircle,
    label: "Failed",
    color: "text-red-500",
  },
  partial: {
    icon: CircleDot,
    label: "Partial",
    color: "text-yellow-500",
  },
};

export function StatusBadge({
  status,
  className,
  size = "default",
  showLabel = true,
}: StatusBadgeProps) {
  const config = statusConfig[status];
  const Icon = config.icon;

  const iconSize = size === "sm" ? "size-3" : "size-3.5";
  const textSize = size === "sm" ? "text-[10px]" : "text-xs";

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Icon className={cn(iconSize, config.color, config.iconExtra)} />
      {showLabel && (
        <span className={cn(textSize, config.color)}>{config.label}</span>
      )}
    </div>
  );
}
