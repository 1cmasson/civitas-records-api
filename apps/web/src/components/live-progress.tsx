"use client";

import { cn } from "@/lib/utils";
import type { ProgressEvent, AgentName } from "@/lib/api/types";
import { AGENT_PIPELINE, AGENT_LABELS } from "@/lib/api/types";
import { CheckCircle2, Circle, Loader2, AlertCircle } from "lucide-react";

interface LiveProgressProps {
  events: ProgressEvent[];
  currentAgent: AgentName | null;
  isStreaming: boolean;
  isComplete: boolean;
}

type StepStatus = "pending" | "active" | "complete" | "error";

function getAgentStatus(
  agent: AgentName,
  events: ProgressEvent[],
  currentAgent: AgentName | null,
  isComplete: boolean,
): StepStatus {
  const agentEvents = events.filter((e) => e.agent === agent);
  if (agentEvents.some((e) => e.step === "error")) return "error";
  if (agentEvents.some((e) => e.step === "complete")) return "complete";
  if (agent === currentAgent) return "active";
  if (agentEvents.length > 0) return "active";
  // If stream is done, mark remaining as complete
  if (isComplete) return "complete";
  return "pending";
}

function StepIcon({ status }: { status: StepStatus }) {
  switch (status) {
    case "complete":
      return <CheckCircle2 className="h-5 w-5 text-success" />;
    case "active":
      return <Loader2 className="h-5 w-5 text-primary animate-spin" />;
    case "error":
      return <AlertCircle className="h-5 w-5 text-destructive" />;
    default:
      return <Circle className="h-5 w-5 text-muted-foreground" />;
  }
}

export function LiveProgress({
  events,
  currentAgent,
  isStreaming,
  isComplete,
}: LiveProgressProps) {
  return (
    <div className="space-y-6">
      {/* Pipeline stepper */}
      <div className="space-y-0">
        {AGENT_PIPELINE.map((agent, idx) => {
          const status = getAgentStatus(agent, events, currentAgent, isComplete);
          const agentEvents = events.filter(
            (e) => e.agent === agent && e.step !== "start",
          );
          const isLast = idx === AGENT_PIPELINE.length - 1;

          return (
            <div key={agent} className="flex gap-3">
              {/* Vertical line + icon */}
              <div className="flex flex-col items-center">
                <StepIcon status={status} />
                {!isLast && (
                  <div
                    className={cn(
                      "w-px flex-1 min-h-[24px]",
                      status === "complete" || status === "active"
                        ? "bg-primary/40"
                        : "bg-border",
                    )}
                  />
                )}
              </div>

              {/* Content */}
              <div className={cn("pb-4 flex-1", isLast && "pb-0")}>
                <p
                  className={cn(
                    "text-sm font-medium",
                    status === "active" && "text-primary",
                    status === "pending" && "text-muted-foreground",
                  )}
                >
                  {AGENT_LABELS[agent]}
                </p>

                {agentEvents.length > 0 && (
                  <div className="mt-1.5 space-y-1">
                    {agentEvents.map((evt, i) => (
                      <p
                        key={i}
                        className={cn(
                          "text-xs",
                          evt.step === "error"
                            ? "text-destructive"
                            : "text-muted-foreground",
                        )}
                      >
                        {evt.message}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Status line */}
      {isStreaming && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Processing...
        </div>
      )}
      {isComplete && (
        <div className="flex items-center gap-2 text-xs text-success">
          <CheckCircle2 className="h-3 w-3" />
          Workflow complete — ready for review
        </div>
      )}
    </div>
  );
}
