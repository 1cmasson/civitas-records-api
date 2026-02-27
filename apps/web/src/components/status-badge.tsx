"use client";

import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/lib/api/types";
import { Badge } from "@/components/ui/badge";

const STATUS_CONFIG: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" }
> = {
  pending: { label: "Pending", variant: "secondary" },
  planning: { label: "Planning", variant: "default" },
  researching: { label: "Researching", variant: "default" },
  browsing: { label: "Browsing", variant: "default" },
  extracting: { label: "Extracting", variant: "default" },
  validating: { label: "Validating", variant: "default" },
  awaiting_review: { label: "Awaiting Review", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  published: { label: "Published", variant: "success" },
  rejected: { label: "Rejected", variant: "destructive" },
  declined: { label: "Declined", variant: "destructive" },
  drafted: { label: "Draft", variant: "outline" },
  failed: { label: "Failed", variant: "destructive" },
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  const config = STATUS_CONFIG[status] ?? { label: status, variant: "outline" as const };
  const isActive = ["planning", "researching", "browsing", "extracting", "validating"].includes(status);

  return (
    <Badge variant={config.variant} className={cn(isActive && "animate-pulse")}>
      {isActive && (
        <span className="mr-1.5 h-2 w-2 rounded-full bg-current inline-block" />
      )}
      {config.label}
    </Badge>
  );
}
