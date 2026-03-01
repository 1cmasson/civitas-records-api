/**
 * Extractor Agent
 *
 * Takes raw content from browser results and extracts structured data
 * matching the civitas-records schema.
 */

import { createLLM } from '../lib/llm.js';
import { extractJSON } from '../lib/parse-json.js';
import { classifyError } from '../lib/research-error.js';
import { progressEmitter } from '../lib/progress-emitter.js';
import type { ResearchAgentState, ExtractedRecord } from '../lib/types.js';
import { randomUUID } from 'node:crypto';

const EXTRACTOR_SYSTEM_PROMPT = `You are a data extraction specialist for civic records. Given raw content from a webpage,
extract structured records matching the requested data domain.

For CONTRIBUTIONS, extract records with these fields:
- donorName: Full name of the donor
- donorAddress: Address if available
- donorEmployer: Employer if available
- donorOccupation: Occupation if available
- donorType: "individual", "organization", "committee", "self", or "anonymous"
- recipientName: Name of the candidate or committee receiving the contribution
- amount: Dollar amount (number)
- contributionDate: Date in ISO format (YYYY-MM-DD)
- contributionType: "monetary", "in_kind", "loan", or "refund"

For CONTRACTS, extract:
- contractorName: Name of the contractor/vendor
- contractTitle: Title or description of the contract
- amount: Dollar amount
- startDate: Contract start date
- endDate: Contract end date
- department: City/county department

For BUDGETS, extract:
- department: Department name
- category: Budget category
- amount: Dollar amount
- fiscalYear: Fiscal year
- budgetType: "operating" or "capital"

Respond with a JSON array of extracted records:
[
  {
    "domain": "contributions",
    "data": { ... fields above ... },
    "confidence": 0.95,
    "issues": []
  }
]

Rules:
- Only extract data that is clearly present in the content
- Set confidence lower if data is ambiguous or partially visible
- Note any issues (missing fields, unclear values) in the issues array
- Do not fabricate or guess data values

Respond ONLY with a valid JSON array, no markdown.`;

export async function extractorAgent(state: ResearchAgentState): Promise<Partial<ResearchAgentState>> {
  const { browserResults, plan } = state;

  if (!plan || browserResults.length === 0) {
    return {
      errors: ['No browser results available for extraction'],
      currentStep: 'extraction_failed',
    };
  }

  const allRecords: ExtractedRecord[] = [];
  const extractionErrors: string[] = [];

  for (const result of browserResults) {
    if (result.error || result.content.length < 50) continue;

    progressEmitter.emitProgress(state.taskId, {
      taskId: state.taskId,
      agent: 'extractor',
      step: 'progress',
      message: `Extracting data from: ${result.url}`,
      timestamp: new Date().toISOString(),
    });

    // Try structured extraction first for JSON/API data
    if (result.contentType === 'json') {
      const structuredRecords = extractFromStructuredJSON(result, plan);
      if (structuredRecords.length > 0) {
        allRecords.push(...structuredRecords);
        continue;
      }
    }

    // Fall back to LLM extraction for HTML content
    const llm = createLLM('extractor');
    const contentChunks = chunkContent(result.content, 8000);

    for (const chunk of contentChunks) {
      try {
        const response = await llm.invoke([
          { role: 'system', content: EXTRACTOR_SYSTEM_PROMPT },
          {
            role: 'user',
            content: `Extract ${plan.domains.join(', ')} data for "${plan.entityName}" from this content:\n\nSource URL: ${result.url}\n\n${chunk}`,
          },
        ]);

        const content = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);

        const rawRecords = extractJSON<Array<{
          domain: string;
          data: Record<string, unknown>;
          confidence: number;
          issues: string[];
        }>>(content);

        const records: ExtractedRecord[] = rawRecords.map(r => ({
          id: randomUUID(),
          domain: r.domain,
          data: r.data,
          sourceUrl: result.url,
          confidence: r.confidence,
          issues: r.issues ?? [],
        }));

        allRecords.push(...records);
      } catch (error) {
        extractionErrors.push(classifyError('llm:extractor', error));
      }
    }
  }

  return {
    extractedRecords: allRecords,
    currentStep: allRecords.length > 0 ? 'extraction_complete' : 'extraction_empty',
    ...(extractionErrors.length > 0 ? { errors: extractionErrors } : {}),
  };
}

function chunkContent(content: string, maxChunkSize: number): string[] {
  if (content.length <= maxChunkSize) return [content];

  const chunks: string[] = [];
  let start = 0;

  while (start < content.length) {
    let end = start + maxChunkSize;

    // Try to break at a newline
    if (end < content.length) {
      const lastNewline = content.lastIndexOf('\n', end);
      if (lastNewline > start) {
        end = lastNewline;
      }
    }

    chunks.push(content.slice(start, end));
    start = end;
  }

  return chunks;
}

interface FECContribution {
  contributor_name?: string;
  contributor_street_1?: string;
  contributor_street_2?: string;
  contributor_city?: string;
  contributor_state?: string;
  contributor_zip?: string;
  contributor_employer?: string;
  contributor_occupation?: string;
  entity_type?: string;
  committee_name?: string;
  contribution_receipt_amount?: number;
  contribution_receipt_date?: string;
  receipt_type_full?: string;
  memo_text?: string;
  memo_code?: string;
}

function extractFromStructuredJSON(result: { url: string; content: string }, plan: { domains: string[]; entityName: string }): ExtractedRecord[] {
  try {
    const data = JSON.parse(result.content);
    const records: ExtractedRecord[] = [];

    // Handle FEC API format
    if (data.contributions && Array.isArray(data.contributions)) {
      for (const contrib of data.contributions as FECContribution[]) {
        // Map FEC entity_type to our donorType
        const entityTypeMap: Record<string, string> = {
          'IND': 'individual',
          'COM': 'committee',
          'ORG': 'organization',
          'PAC': 'committee',
          'CCM': 'committee',
          'PTY': 'committee',
        };

        const address = [
          contrib.contributor_street_1,
          contrib.contributor_street_2,
          contrib.contributor_city,
          contrib.contributor_state,
          contrib.contributor_zip,
        ].filter(Boolean).join(', ');

        // Skip memo/conduit entries to avoid duplicates (memo_code "X" = memo entry)
        if (contrib.memo_code === 'X') continue;

        records.push({
          id: randomUUID(),
          domain: 'contributions',
          data: {
            donorName: contrib.contributor_name ?? 'Unknown',
            donorAddress: address || null,
            donorEmployer: contrib.contributor_employer ?? null,
            donorOccupation: contrib.contributor_occupation ?? null,
            donorType: entityTypeMap[contrib.entity_type ?? ''] ?? 'individual',
            recipientName: data.candidate?.name ?? contrib.committee_name ?? plan.entityName,
            amount: contrib.contribution_receipt_amount ?? 0,
            contributionDate: contrib.contribution_receipt_date ?? null,
            contributionType: 'monetary',
          },
          sourceUrl: result.url,
          confidence: 0.95,
          issues: [],
        });
      }
    }

    return records;
  } catch {
    return [];
  }
}
