/**
 * Live API Client
 *
 * Real HTTP client that connects to the researcher API.
 * Used when NEXT_PUBLIC_API_MODE=live.
 */

import type {
  ApiAdapter,
  ResearchTask,
  ResearchTaskInput,
  TaskListItem,
  ProgressEvent,
} from "./types";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3002";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      (body as { error?: { message?: string } })?.error?.message ||
        `API error: ${res.status}`,
    );
  }
  return res.json() as Promise<T>;
}

export const liveAdapter: ApiAdapter = {
  async listTasks(): Promise<TaskListItem[]> {
    return request<TaskListItem[]>("/research/tasks");
  },

  async getTask(id: string): Promise<ResearchTask> {
    return request<ResearchTask>(`/research/tasks/${id}`);
  },

  async createTask(input: ResearchTaskInput): Promise<{ taskId: string }> {
    return request<{ taskId: string }>("/research/tasks", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async approveTask(id: string, notes?: string): Promise<void> {
    await request(`/research/tasks/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ notes }),
    });
  },

  async rejectTask(id: string, notes?: string): Promise<void> {
    await request(`/research/tasks/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ notes }),
    });
  },

  async deleteTask(id: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/research/tasks/${id}`, {
      method: "DELETE",
    });
    if (!res.ok && res.status !== 204) {
      throw new Error(`API error: ${res.status}`);
    }
  },

  streamProgress(
    taskId: string,
    onEvent: (event: ProgressEvent) => void,
    onError?: (error: Error) => void,
    onComplete?: () => void,
  ): () => void {
    const url = `${BASE_URL}/research/tasks/${taskId}/stream`;
    const source = new EventSource(url);

    source.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data) as ProgressEvent;
        onEvent(event);
      } catch (err) {
        onError?.(new Error("Failed to parse SSE event"));
      }
    };

    source.addEventListener("complete", () => {
      onComplete?.();
      source.close();
    });

    source.onerror = () => {
      onError?.(new Error("SSE connection error"));
      source.close();
    };

    return () => source.close();
  },
};
