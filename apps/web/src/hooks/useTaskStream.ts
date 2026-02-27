"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { ProgressEvent, AgentName } from "@/lib/api/types";
import { api, ACTIVE_STATUSES, type TaskStatus } from "@/lib/api";

interface UseTaskStreamOptions {
  taskId: string;
  /** Only start streaming if task is in an active status */
  status: TaskStatus;
  enabled?: boolean;
}

interface UseTaskStreamReturn {
  events: ProgressEvent[];
  currentAgent: AgentName | null;
  isStreaming: boolean;
  isComplete: boolean;
  error: Error | null;
}

export function useTaskStream({
  taskId,
  status,
  enabled = true,
}: UseTaskStreamOptions): UseTaskStreamReturn {
  const [events, setEvents] = useState<ProgressEvent[]>([]);
  const [currentAgent, setCurrentAgent] = useState<AgentName | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  const shouldStream = enabled && ACTIVE_STATUSES.includes(status);

  useEffect(() => {
    if (!shouldStream) {
      setIsStreaming(false);
      return;
    }

    setIsStreaming(true);
    setIsComplete(false);
    setError(null);

    const unsub = api.streamProgress(
      taskId,
      (event) => {
        setEvents((prev) => [...prev, event]);
        if (event.step === "start") {
          setCurrentAgent(event.agent);
        }
      },
      (err) => {
        setError(err);
        setIsStreaming(false);
      },
      () => {
        setIsComplete(true);
        setIsStreaming(false);
      },
    );

    unsubRef.current = unsub;

    return () => {
      unsub();
      unsubRef.current = null;
    };
  }, [taskId, shouldStream]);

  return { events, currentAgent, isStreaming, isComplete, error };
}
