"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/status-badge";
import { LiveProgress } from "@/components/live-progress";
import { useTaskStream } from "@/hooks/useTaskStream";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { api, type ResearchTask, ACTIVE_STATUSES } from "@/lib/api";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  RefreshCw,
  MapPin,
  User,
  Loader2,
} from "lucide-react";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function TaskDetailPage() {
  const params = useParams();
  const router = useRouter();
  const taskId = params.id as string;

  const [task, setTask] = useState<ResearchTask | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTask = useCallback(async () => {
    try {
      const data = await api.getTask(taskId);
      setTask(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load task");
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    loadTask();
  }, [loadTask]);

  // SSE stream for live progress
  const {
    events,
    currentAgent,
    isStreaming,
    isComplete: streamComplete,
  } = useTaskStream({
    taskId,
    status: task?.status ?? "pending",
    enabled: !!task && ACTIVE_STATUSES.includes(task.status),
  });

  // Reload task when stream completes
  useEffect(() => {
    if (streamComplete) {
      const timer = setTimeout(loadTask, 500);
      return () => clearTimeout(timer);
    }
  }, [streamComplete, loadTask]);

  const handleApprove = async () => {
    setActionLoading(true);
    try {
      await api.approveTask(taskId);
      await loadTask();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to approve");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    setActionLoading(true);
    try {
      await api.rejectTask(taskId);
      await loadTask();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reject");
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppShell>
    );
  }

  if (error || !task) {
    return (
      <AppShell>
        <div className="space-y-4">
          <Button variant="ghost" size="sm" onClick={() => router.push("/")}>
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-destructive">{error || "Task not found"}</p>
            </CardContent>
          </Card>
        </div>
      </AppShell>
    );
  }

  const isActive = ACTIVE_STATUSES.includes(task.status);
  const canReview =
    task.status === "awaiting_review" || task.status === "drafted";

  return (
    <AppShell>
      <div className="space-y-6 max-w-3xl">
        {/* Back button */}
        <Button variant="ghost" size="sm" onClick={() => router.push("/")}>
          <ArrowLeft className="h-4 w-4" /> Back to tasks
        </Button>

        {/* Task header */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <CardTitle className="text-xl">{task.input.query}</CardTitle>
                <CardDescription className="font-mono text-xs">
                  {task.id}
                </CardDescription>
              </div>
              <StatusBadge status={task.status} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3 text-sm">
              {task.input.entity && (
                <div className="flex items-center gap-1 text-muted-foreground">
                  <User className="h-3.5 w-3.5" />
                  <span>
                    {task.input.entity.name} ({task.input.entity.type})
                  </span>
                </div>
              )}
              {task.input.region && (
                <div className="flex items-center gap-1 text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>
                    {[task.input.region.city, task.input.region.county, task.input.region.state]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </div>
              )}
              <div className="flex gap-1.5">
                {task.input.domains.map((d) => (
                  <Badge key={d} variant="secondary" className="text-xs">
                    {d}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="mt-3 text-xs text-muted-foreground">
              Created {formatDate(task.createdAt)} · Updated{" "}
              {formatDate(task.updatedAt)}
            </div>
          </CardContent>
        </Card>

        {/* Live progress (shown when active or when we have events) */}
        {(isActive || events.length > 0) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Workflow Progress</CardTitle>
            </CardHeader>
            <CardContent>
              <LiveProgress
                events={events}
                currentAgent={currentAgent}
                isStreaming={isStreaming}
                isComplete={streamComplete}
              />
            </CardContent>
          </Card>
        )}

        {/* Results */}
        {task.results.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Results ({task.results.length} records)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {task.results.map((record) => (
                  <div
                    key={record.id}
                    className="rounded-md border border-border p-3 text-sm"
                  >
                    <div className="flex items-start justify-between mb-1">
                      <Badge variant="secondary" className="text-xs">
                        {record.domain}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {Math.round(record.confidence * 100)}% confidence
                      </span>
                    </div>
                    <pre className="text-xs text-muted-foreground mt-2 overflow-x-auto">
                      {JSON.stringify(record.data, null, 2)}
                    </pre>
                    {record.issues.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {record.issues.map((issue, i) => (
                          <p key={i} className="text-xs text-warning">
                            ⚠ {issue}
                          </p>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground mt-1 truncate">
                      Source: {record.sourceUrl}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Errors */}
        {task.errors.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base text-destructive">Errors</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1">
                {task.errors.map((err, i) => (
                  <li key={i} className="text-sm text-destructive">
                    {err}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Review actions */}
        {canReview && (
          <Card>
            <CardContent className="py-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Review the results above and approve or reject this task.
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleReject}
                    disabled={actionLoading}
                  >
                    {actionLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <XCircle className="h-4 w-4" />
                    )}
                    Reject
                  </Button>
                  <Button
                    variant="success"
                    size="sm"
                    onClick={handleApprove}
                    disabled={actionLoading}
                  >
                    {actionLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Approve
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
