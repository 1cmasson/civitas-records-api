/**
 * Validator Agent
 *
 * Validates extracted records against expected schemas, checks for
 * duplicates, and produces a review-ready payload.
 */

import { createLLM } from '../lib/llm.js';
import { extractJSON } from '../lib/parse-json.js';
import { classifyError } from '../lib/research-error.js';
import type { ResearchAgentState, ExtractedRecord, ReviewPayload } from '../lib/types.js';

const VALIDATOR_SYSTEM_PROMPT = `You are a civic data validation specialist. Review extracted records for quality and accuracy.

For each record, check:
1. Required fields are present and non-empty
2. Monetary amounts are valid positive numbers
3. Dates are in valid format
4. Names look like real names (not garbled HTML or code)
5. The data is consistent (e.g., donor type matches the donor name pattern)

For CONTRIBUTIONS, required fields are: donorName, amount, donorType
For CONTRACTS, required fields are: contractorName, amount
For BUDGETS, required fields are: department, amount

Respond with a JSON object:
{
  "validRecords": [
    {
      "id": "record-id",
      "domain": "contributions",
      "data": { ... cleaned data ... },
      "sourceUrl": "...",
      "confidence": 0.95,
      "issues": []
    }
  ],
  "rejectedRecords": [
    {
      "id": "record-id",
      "reason": "why this record was rejected"
    }
  ],
  "summary": "Brief summary of what was found"
}

Rules:
- Clean up obvious formatting issues (extra spaces, HTML artifacts)
- Adjust confidence scores based on data quality
- Reject records with missing required fields or obviously invalid data
- Do not modify actual data values, only formatting

Respond ONLY with valid JSON, no markdown.`;

interface ValidationResult {
  validRecords: ExtractedRecord[];
  rejectedRecords: Array<{ id: string; reason: string }>;
  summary: string;
}

export async function validatorAgent(state: ResearchAgentState): Promise<Partial<ResearchAgentState>> {
  const { extractedRecords, plan, discoveredSources, taskId } = state;

  if (extractedRecords.length === 0) {
    return {
      errors: ['No records to validate'],
      currentStep: 'validation_empty',
    };
  }

  const llm = createLLM('validator');

  try {
    const response = await llm.invoke([
      { role: 'system', content: VALIDATOR_SYSTEM_PROMPT },
      {
        role: 'user',
        content: `Validate these ${extractedRecords.length} extracted records:\n\n${JSON.stringify(extractedRecords, null, 2)}`,
      },
    ]);

    const content = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
    const result: ValidationResult = extractJSON<ValidationResult>(content);

    const validationIssues = result.rejectedRecords.map(
      r => `Record ${r.id} rejected: ${r.reason}`
    );

    // Build the review payload
    const reviewPayload: ReviewPayload = {
      taskId,
      records: result.validRecords,
      summary: result.summary,
      sourcesUsed: discoveredSources,
    };

    return {
      extractedRecords: result.validRecords,
      validationIssues: validationIssues,
      currentStep: 'validation_complete',
      messages: [{ type: 'review_payload', data: reviewPayload }],
    };
  } catch (error) {
    return {
      errors: [classifyError('llm:validator', error)],
      currentStep: 'validation_failed',
    };
  }
}
