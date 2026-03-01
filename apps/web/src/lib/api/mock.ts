/**
 * Mock API Adapter
 *
 * In-memory task store with simulated SSE progress events.
 * Runs entirely in the browser — no backend needed.
 */

import type {
  ApiAdapter,
  ResearchTask,
  ResearchTaskInput,
  TaskListItem,
  ProgressEvent,
  AgentName,
  TaskStatus,
} from "./types";

// --- Simulated progress messages per agent ---

const AGENT_MESSAGES: Record<AgentName, string[]> = {
  planner: [
    "Analyzing research query...",
    "Identifying target entity type and domains...",
    "Building step-by-step research plan...",
    "Research plan ready — 4 steps identified",
  ],
  web_researcher: [
    "Searching for official data sources...",
    "Querying campaign finance databases...",
    "Found 3 potential sources with high credibility",
    "Ranking sources by relevance...",
    "Source list finalized",
  ],
  browser: [
    "Navigating to state elections portal...",
    "Filling search form with entity name...",
    "Waiting for results page to load...",
    "Capturing page content (page 1 of 2)...",
    "Navigating to page 2...",
    "Capturing page content (page 2 of 2)...",
    "All pages captured successfully",
  ],
  extractor: [
    "Parsing HTML content from 2 pages...",
    "Identifying tabular data structures...",
    "Extracting contribution records...",
    "Mapped 8 records to civitas schema",
    "Extraction complete — 8 records found",
  ],
  validator: [
    "Validating record completeness...",
    "Cross-referencing amounts and dates...",
    "Checking source credibility scores...",
    "2 records flagged for low confidence",
    "Validation complete — ready for review",
  ],
};

const AGENT_TIMING: Record<AgentName, number> = {
  planner: 800,
  web_researcher: 1200,
  browser: 1500,
  extractor: 1000,
  validator: 700,
};

const AGENT_ORDER: AgentName[] = [
  "planner",
  "web_researcher",
  "browser",
  "extractor",
  "validator",
];

// --- In-memory store ---

const store = new Map<string, ResearchTask>();

// Seed some initial data
const SEED_TASKS: ResearchTask[] = [
  {
    id: "mock-001",
    input: {
      query: "Get campaign contributions for Miguel Angel Gabela",
      entity: { type: "person", name: "Miguel Angel Gabela" },
      domains: ["contributions"],
      region: { state: "FL", city: "Doral" },
    },
    status: "awaiting_review",
    plan: {
      entityType: "person",
      entityName: "Miguel Angel Gabela",
      domains: ["contributions"],
      region: { state: "FL", city: "Doral" },
      steps: [
        { id: "s1", action: "web_search", description: "Search FL campaign finance databases", status: "done" },
        { id: "s2", action: "browse_url", description: "Navigate DOS portal", status: "done" },
        { id: "s3", action: "extract_data", description: "Extract contribution records", status: "done" },
        { id: "s4", action: "validate", description: "Validate extracted data", status: "done" },
      ],
      reasoning: "Florida DOS is the primary source for campaign finance data in FL.",
    },
    results: [
      { id: "r1", domain: "contributions", data: { contributor: "John Smith", amount: 500, date: "2024-06-15" }, sourceUrl: "https://dos.myflorida.com", confidence: 0.95, issues: [] },
      { id: "r2", domain: "contributions", data: { contributor: "Jane Doe Corp", amount: 1000, date: "2024-07-01" }, sourceUrl: "https://dos.myflorida.com", confidence: 0.88, issues: ["Organization name may need verification"] },
      { id: "r3", domain: "contributions", data: { contributor: "Community PAC", amount: 2500, date: "2024-07-20" }, sourceUrl: "https://dos.myflorida.com", confidence: 0.92, issues: [] },
    ],
    errors: [],
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    updatedAt: new Date(Date.now() - 1800000).toISOString(),
  },
  {
    id: "mock-002",
    input: {
      query: "Find city contracts for Doral, FL over $50,000",
      entity: undefined,
      domains: ["contracts"],
      region: { state: "FL", city: "Doral" },
    },
    status: "failed",
    plan: null,
    results: [],
    errors: ["Timeout while navigating city procurement portal"],
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    updatedAt: new Date(Date.now() - 7000000).toISOString(),
  },
  {
    id: "mock-003",
    input: {
      query: "Campaign contributions for Christi Fraga 2024",
      entity: { type: "person", name: "Christi Fraga" },
      domains: ["contributions", "elections"],
      region: { state: "FL", city: "Doral" },
    },
    status: "published",
    plan: {
      entityType: "person",
      entityName: "Christi Fraga",
      domains: ["contributions", "elections"],
      region: { state: "FL", city: "Doral" },
      steps: [
        { id: "s1", action: "web_search", description: "Search FL campaign finance", status: "done" },
        { id: "s2", action: "browse_url", description: "Browse DOS portal", status: "done" },
        { id: "s3", action: "extract_data", description: "Extract records", status: "done" },
        { id: "s4", action: "validate", description: "Validate data", status: "done" },
      ],
      reasoning: "Standard FL campaign finance lookup.",
    },
    results: [
      { id: "r4", domain: "contributions", data: { contributor: "Doral Business Alliance", amount: 5000, date: "2024-03-10" }, sourceUrl: "https://dos.myflorida.com", confidence: 0.97, issues: [] },
      { id: "r5", domain: "contributions", data: { contributor: "Maria Rodriguez", amount: 250, date: "2024-04-15" }, sourceUrl: "https://dos.myflorida.com", confidence: 0.94, issues: [] },
    ],
    errors: [],
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 82800000).toISOString(),
  },
];

SEED_TASKS.forEach((t) => store.set(t.id, t));

// --- Helper ---

let idCounter = 100;
function nextId(): string {
  return `mock-${String(++idCounter).padStart(3, "0")}`;
}

function taskToListItem(t: ResearchTask): TaskListItem {
  return {
    id: t.id,
    query: t.input.query,
    status: t.status,
    resultCount: t.results.length,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

// --- Simulated progress stream ---

function simulateProgress(
  taskId: string,
  onEvent: (event: ProgressEvent) => void,
  onComplete?: () => void,
): () => void {
  let cancelled = false;
  const timeouts: ReturnType<typeof setTimeout>[] = [];

  const statusSequence: TaskStatus[] = [
    "planning",
    "researching",
    "browsing",
    "extracting",
    "validating",
  ];

  let totalDelay = 0;

  AGENT_ORDER.forEach((agent, agentIdx) => {
    const messages = AGENT_MESSAGES[agent];
    const perMessageDelay = AGENT_TIMING[agent];

    // "start" event
    totalDelay += 300;
    const startDelay = totalDelay;
    timeouts.push(
      setTimeout(() => {
        if (cancelled) return;
        // Update task status
        const task = store.get(taskId);
        if (task) task.status = statusSequence[agentIdx] ?? "validating";

        onEvent({
          taskId,
          agent,
          step: "start",
          message: `${agent} starting...`,
          timestamp: new Date().toISOString(),
        });
      }, startDelay),
    );

    // Progress messages
    messages.forEach((msg, msgIdx) => {
      totalDelay += perMessageDelay;
      const msgDelay = totalDelay;
      timeouts.push(
        setTimeout(() => {
          if (cancelled) return;
          onEvent({
            taskId,
            agent,
            step: msgIdx === messages.length - 1 ? "complete" : "progress",
            message: msg,
            timestamp: new Date().toISOString(),
          });
        }, msgDelay),
      );
    });
  });

  // Final: mark task as awaiting_review
  totalDelay += 500;
  timeouts.push(
    setTimeout(() => {
      if (cancelled) return;
      const task = store.get(taskId);
      if (task) {
        task.status = "awaiting_review";
        task.results = [
          { id: "r-new-1", domain: "contributions", data: { contributor: "Mock Contributor A", amount: 750, date: "2024-08-01" }, sourceUrl: "https://example.gov", confidence: 0.91, issues: [] },
          { id: "r-new-2", domain: "contributions", data: { contributor: "Mock Contributor B", amount: 1500, date: "2024-08-15" }, sourceUrl: "https://example.gov", confidence: 0.85, issues: ["Needs manual verification"] },
          { id: "r-new-3", domain: "contributions", data: { contributor: "Mock PAC", amount: 3000, date: "2024-09-01" }, sourceUrl: "https://example.gov", confidence: 0.93, issues: [] },
        ];
        task.updatedAt = new Date().toISOString();
      }
      onComplete?.();
    }, totalDelay),
  );

  return () => {
    cancelled = true;
    timeouts.forEach(clearTimeout);
  };
}

// --- Mock Adapter ---

export const mockAdapter: ApiAdapter = {
  async listTasks(): Promise<TaskListItem[]> {
    await delay(200);
    return Array.from(store.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(taskToListItem);
  },

  async getTask(id: string): Promise<ResearchTask> {
    await delay(150);
    const task = store.get(id);
    if (!task) throw new Error(`Task ${id} not found`);
    return { ...task };
  },

  async createTask(input: ResearchTaskInput): Promise<{ taskId: string }> {
    await delay(300);
    const id = nextId();
    const task: ResearchTask = {
      id,
      input,
      status: "pending",
      plan: null,
      results: [],
      errors: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    store.set(id, task);
    return { taskId: id };
  },

  async approveTask(id: string, notes?: string): Promise<void> {
    await delay(200);
    const task = store.get(id);
    if (!task) throw new Error(`Task ${id} not found`);
    task.status = "published";
    task.updatedAt = new Date().toISOString();
  },

  async rejectTask(id: string, notes?: string): Promise<void> {
    await delay(200);
    const task = store.get(id);
    if (!task) throw new Error(`Task ${id} not found`);
    task.status = "declined";
    task.updatedAt = new Date().toISOString();
  },

  async deleteTask(id: string): Promise<void> {
    await delay(200);
    if (!store.has(id)) throw new Error(`Task ${id} not found`);
    store.delete(id);
  },

  streamProgress(
    taskId: string,
    onEvent: (event: ProgressEvent) => void,
    onError?: (error: Error) => void,
    onComplete?: () => void,
  ): () => void {
    return simulateProgress(taskId, onEvent, onComplete);
  },
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
