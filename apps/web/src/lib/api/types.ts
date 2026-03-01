/**
 * API Types — Frontend-Local Contract
 *
 * These types mirror the researcher REST API shape but are owned entirely
 * by the frontend. No imports from @civitas/db or @civitas/types.
 */

// --- Task Status ---

export type TaskStatus =
  | "pending"
  | "planning"
  | "researching"
  | "browsing"
  | "extracting"
  | "validating"
  | "awaiting_review"
  | "approved"
  | "published"
  | "rejected"
  | "declined"
  | "drafted"
  | "failed";

export const ACTIVE_STATUSES: TaskStatus[] = [
  "pending",
  "planning",
  "researching",
  "browsing",
  "extracting",
  "validating",
];

export const TERMINAL_STATUSES: TaskStatus[] = [
  "awaiting_review",
  "approved",
  "published",
  "rejected",
  "declined",
  "failed",
];

// --- Research Task Input ---

export type EntityType = "person" | "organization" | "committee";
export type Domain =
  | "contributions"
  | "contracts"
  | "budgets"
  | "elections"
  | "employment"
  | "meetings";

export interface ResearchTaskInput {
  query: string;
  entity?: {
    type: EntityType;
    name: string;
  };
  domains: Domain[];
  region?: {
    state?: string;
    county?: string;
    city?: string;
  };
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

// --- Research Task ---

export interface ResearchTask {
  id: string;
  input: ResearchTaskInput;
  status: TaskStatus;
  plan: ResearchPlan | null;
  results: ExtractedRecord[];
  errors: string[];
  createdAt: string;
  updatedAt: string;
}

// --- Task List Item (lightweight) ---

export interface TaskListItem {
  id: string;
  query: string;
  status: TaskStatus;
  resultCount: number;
  createdAt: string;
  updatedAt: string;
}

// --- Research Plan ---

export interface ResearchPlanStep {
  id: string;
  action: string;
  description: string;
  status: "pending" | "in_progress" | "done" | "failed";
}

export interface ResearchPlan {
  entityType: string;
  entityName: string;
  domains: string[];
  region: { state?: string; county?: string; city?: string };
  steps: ResearchPlanStep[];
  reasoning: string;
}

// --- Progress Events (SSE) ---

export type AgentName =
  | "planner"
  | "web_researcher"
  | "browser"
  | "extractor"
  | "validator";

export const AGENT_PIPELINE: AgentName[] = [
  "planner",
  "web_researcher",
  "browser",
  "extractor",
  "validator",
];

export const AGENT_LABELS: Record<AgentName, string> = {
  planner: "Planner",
  web_researcher: "Web Researcher",
  browser: "Browser",
  extractor: "Extractor",
  validator: "Validator",
};

export interface ProgressEvent {
  taskId: string;
  agent: AgentName;
  step: "start" | "progress" | "complete" | "error";
  message: string;
  timestamp: string;
  data?: Record<string, unknown>;
}

// --- API Adapter Interface ---

export interface ApiAdapter {
  listTasks(): Promise<TaskListItem[]>;
  getTask(id: string): Promise<ResearchTask>;
  createTask(input: ResearchTaskInput): Promise<{ taskId: string }>;
  approveTask(id: string, notes?: string): Promise<void>;
  rejectTask(id: string, notes?: string): Promise<void>;
  deleteTask(id: string): Promise<void>;
  streamProgress(
    taskId: string,
    onEvent: (event: ProgressEvent) => void,
    onError?: (error: Error) => void,
    onComplete?: () => void,
  ): () => void; // returns unsubscribe function
}
