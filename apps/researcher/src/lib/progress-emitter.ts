/**
 * Progress Emitter
 *
 * Broadcasts real-time progress events per research task using Node.js EventEmitter.
 * The SSE endpoint subscribes to events for a specific taskId.
 */

import { EventEmitter } from 'node:events';

export interface ProgressEvent {
  taskId: string;
  agent: 'planner' | 'web_researcher' | 'browser' | 'extractor' | 'validator';
  step: 'start' | 'progress' | 'complete' | 'error';
  message: string;
  timestamp: string;
  data?: Record<string, unknown>;
}

class TaskProgressEmitter extends EventEmitter {
  emitProgress(taskId: string, event: ProgressEvent): void {
    this.emit(`task:${taskId}`, event);
  }

  /** Subscribe to progress events for a task. Returns an unsubscribe function. */
  onProgress(taskId: string, listener: (event: ProgressEvent) => void): () => void {
    this.on(`task:${taskId}`, listener);
    return () => {
      this.off(`task:${taskId}`, listener);
    };
  }

  /** Emit the SSE "complete" signal for a task (indicates workflow finished). */
  emitComplete(taskId: string): void {
    this.emit(`task:${taskId}:complete`);
  }

  onComplete(taskId: string, listener: () => void): () => void {
    this.on(`task:${taskId}:complete`, listener);
    return () => {
      this.off(`task:${taskId}:complete`, listener);
    };
  }
}

export const progressEmitter = new TaskProgressEmitter();
