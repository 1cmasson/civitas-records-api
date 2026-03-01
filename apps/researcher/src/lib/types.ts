/**
 * Research Task and Agent State Types
 */

import { z } from 'zod';

// --- Research Task Input ---

export const ResearchTaskInputSchema = z.object({
  query: z.string().describe('Natural language research query'),
  entity: z.object({
    type: z.enum(['person', 'organization', 'committee']),
    name: z.string(),
  }).optional(),
  domains: z.array(
    z.enum(['contributions', 'contracts', 'budgets', 'elections', 'employment', 'meetings'])
  ).default(['contributions']),
  region: z.object({
    state: z.string().optional(),
    county: z.string().optional(),
    city: z.string().optional(),
  }).optional(),
  output: z.object({
    format: z.string().default('civitas'),
    reviewRequired: z.boolean().default(true),
  }).default({}),
});

export type ResearchTaskInput = z.infer<typeof ResearchTaskInputSchema>;

// --- Research Task Status ---

export type ResearchTaskStatus =
  | 'pending'
  | 'planning'
  | 'researching'
  | 'browsing'
  | 'extracting'
  | 'validating'
  | 'awaiting_review'
  | 'approved'
  | 'rejected'
  | 'drafted'       // alias for awaiting_review (DB-persisted status)
  | 'published'     // alias for approved (DB-persisted status)
  | 'declined'      // alias for rejected (DB-persisted status)
  | 'failed';

// --- Research Task ---

export interface ResearchTask {
  id: string;
  input: ResearchTaskInput;
  status: ResearchTaskStatus;
  plan: ResearchPlan | null;
  results: ExtractedRecord[];
  errors: string[];
  createdAt: Date;
  updatedAt: Date;
}

// --- Research Plan (output of Planner Agent) ---

export interface ResearchPlanStep {
  id: string;
  action: 'web_search' | 'browse_url' | 'extract_data' | 'validate';
  description: string;
  params: Record<string, unknown>;
  status: 'pending' | 'in_progress' | 'done' | 'failed';
}

export interface ResearchPlan {
  entityType: string;
  entityName: string;
  domains: string[];
  region: { state?: string; county?: string; city?: string };
  steps: ResearchPlanStep[];
  reasoning: string;
}

// --- Discovered Source ---

export interface DiscoveredSource {
  url: string;
  title: string;
  description: string;
  credibility: 'high' | 'medium' | 'low';
  sourceType: 'government' | 'official' | 'news' | 'other';
  relevance: number;
}

// --- Browser Result ---

export interface BrowserResult {
  url: string;
  content: string;
  contentType: 'html' | 'text' | 'json' | 'csv' | 'pdf_text';
  screenshots?: string[];
  error?: string;
}

// --- Extracted Record ---

export interface ExtractedRecord {
  id: string;
  domain: string;
  data: Record<string, unknown>;
  sourceUrl: string;
  confidence: number;
  issues: string[];
}

// --- Review Payload ---

export interface ReviewPayload {
  taskId: string;
  records: ExtractedRecord[];
  summary: string;
  sourcesUsed: DiscoveredSource[];
  reviewedAt?: Date;
  reviewAction?: 'approved' | 'rejected' | 'edited';
  reviewNotes?: string;
}

// --- LangGraph Agent State ---

export interface ResearchAgentState {
  input: ResearchTaskInput;
  taskId: string;
  plan: ResearchPlan | null;
  discoveredSources: DiscoveredSource[];
  browserResults: BrowserResult[];
  extractedRecords: ExtractedRecord[];
  validationIssues: string[];
  currentStep: string;
  errors: string[];
  messages: unknown[];
}
