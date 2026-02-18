/**
 * In-Memory Review Queue
 *
 * Holds extracted research results pending human approval before DB insertion.
 */

import type { ReviewPayload, ExtractedRecord } from './types.js';

export class ReviewQueue {
  private items = new Map<string, ReviewPayload>();

  add(payload: ReviewPayload): void {
    this.items.set(payload.taskId, payload);
  }

  get(taskId: string): ReviewPayload | undefined {
    return this.items.get(taskId);
  }

  list(): ReviewPayload[] {
    return Array.from(this.items.values());
  }

  listPending(): ReviewPayload[] {
    return this.list().filter(p => !p.reviewAction);
  }

  approve(taskId: string, notes?: string): ReviewPayload | undefined {
    const item = this.items.get(taskId);
    if (!item) return undefined;

    item.reviewAction = 'approved';
    item.reviewedAt = new Date();
    item.reviewNotes = notes;
    return item;
  }

  reject(taskId: string, notes?: string): ReviewPayload | undefined {
    const item = this.items.get(taskId);
    if (!item) return undefined;

    item.reviewAction = 'rejected';
    item.reviewedAt = new Date();
    item.reviewNotes = notes;
    return item;
  }

  updateRecords(taskId: string, records: ExtractedRecord[]): ReviewPayload | undefined {
    const item = this.items.get(taskId);
    if (!item) return undefined;

    item.records = records;
    return item;
  }

  remove(taskId: string): boolean {
    return this.items.delete(taskId);
  }
}
