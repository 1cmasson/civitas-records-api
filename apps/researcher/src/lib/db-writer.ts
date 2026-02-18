/**
 * Database Writer
 *
 * Takes approved ReviewPayload and inserts records into PostgreSQL
 * via @civitas/db. Handles entity matching and provenance tracking.
 */

import type { ReviewPayload, ExtractedRecord } from './types.js';

export interface WriteResult {
  taskId: string;
  insertedCount: number;
  skippedCount: number;
  errors: string[];
}

export async function writeApprovedRecords(payload: ReviewPayload): Promise<WriteResult> {
  const result: WriteResult = {
    taskId: payload.taskId,
    insertedCount: 0,
    skippedCount: 0,
    errors: [],
  };

  for (const record of payload.records) {
    try {
      await insertRecord(record, payload);
      result.insertedCount++;
    } catch (error) {
      result.errors.push(`Failed to insert record ${record.id}: ${String(error)}`);
      result.skippedCount++;
    }
  }

  return result;
}

async function insertRecord(record: ExtractedRecord, payload: ReviewPayload): Promise<void> {
  // TODO: Implement actual DB insertion using @civitas/db
  // This will map extracted records to the appropriate Drizzle schema tables:
  //
  // For 'contributions' domain:
  //   1. Find or create Person entity for the donor
  //   2. Find or create Organization entity if donor is an org
  //   3. Find or create the recipient Candidate/Committee
  //   4. Insert into contributions table with all foreign keys
  //
  // For 'contracts' domain:
  //   1. Find or create Organization entity for the contractor
  //   2. Insert into contracts table
  //
  // For 'budgets' domain:
  //   1. Insert into budget_line_items table
  //
  // Each insert should:
  //   - Create an extracted_record entry for provenance
  //   - Link to the source document/URL
  //   - Set confidence scores from the validation step

  // Placeholder: log the operation
  console.log(`[db-writer] Would insert ${record.domain} record ${record.id} from ${record.sourceUrl}`);
}
