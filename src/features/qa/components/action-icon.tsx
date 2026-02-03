"use client";

import { cn } from "@/lib/utils";
import {
  Globe,
  MousePointer,
  Type,
  Keyboard,
  CheckSquare,
  ArrowDown,
} from "lucide-react";
import type { QAStepAction } from "@/lib/tools/qa";

interface ActionIconProps {
  action: QAStepAction;
  className?: string;
}

const actionConfig: Record<QAStepAction, {
  icon: React.ElementType;
  color: string;
}> = {
  navigate: { icon: Globe, color: "text-blue-500" },
  click: { icon: MousePointer, color: "text-amber-500" },
  fill: { icon: Type, color: "text-purple-500" },
  press: { icon: Keyboard, color: "text-orange-500" },
  expect: { icon: CheckSquare, color: "text-green-500" },
  scroll: { icon: ArrowDown, color: "text-cyan-500" },
};

export function ActionIcon({ action, className }: ActionIconProps) {
  const config = actionConfig[action] || { icon: Globe, color: "text-muted-foreground" };
  const Icon = config.icon;

  return <Icon className={cn("size-4", config.color, className)} />;
}
