/**
 * Research Error Classification
 *
 * Tags errors with origin (service + agent) and category so that
 * plain-string errors stored in research_tasks.errors[] are immediately
 * actionable in logs and test output.
 */

export type ErrorOrigin =
  | 'llm:planner'
  | 'llm:researcher'
  | 'llm:extractor'
  | 'llm:validator'
  | 'tavily'
  | 'google-fallback'
  | 'browser:playwright'
  | 'fec-api'
  | 'workflow';

export type ErrorCategory =
  | 'rate_limit'
  | 'timeout'
  | 'parse_error'
  | 'auth'
  | 'network'
  | 'unknown';

const RATE_LIMIT_PATTERNS = [/\b429\b/, /rate.?limit/i, /too many requests/i, /quota/i];
const TIMEOUT_PATTERNS = [/timeout/i, /timed?\s*out/i, /aborterror/i, /etimedout/i, /esockettimedout/i];
const PARSE_PATTERNS = [/json/i, /parse/i, /unexpected token/i, /syntax.?error/i];
const AUTH_PATTERNS = [/\b401\b/, /\b403\b/, /unauthorized/i, /forbidden/i];
const NETWORK_PATTERNS = [/econnrefused/i, /enotfound/i, /fetch failed/i, /network/i, /econnreset/i];

function categorise(message: string, statusCode?: number): ErrorCategory {
  if (statusCode === 429 || RATE_LIMIT_PATTERNS.some(p => p.test(message))) return 'rate_limit';
  if (statusCode === 401 || statusCode === 403 || AUTH_PATTERNS.some(p => p.test(message))) return 'auth';
  if (TIMEOUT_PATTERNS.some(p => p.test(message))) return 'timeout';
  if (NETWORK_PATTERNS.some(p => p.test(message))) return 'network';
  if (PARSE_PATTERNS.some(p => p.test(message))) return 'parse_error';
  return 'unknown';
}

function extractStatusCode(error: unknown): number | undefined {
  if (error && typeof error === 'object') {
    const e = error as Record<string, unknown>;
    if (typeof e['status'] === 'number') return e['status'];
    if (typeof e['statusCode'] === 'number') return e['statusCode'];
    if (typeof e['response'] === 'object' && e['response'] !== null) {
      const resp = e['response'] as Record<string, unknown>;
      if (typeof resp['status'] === 'number') return resp['status'];
    }
  }
  return undefined;
}

function getMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return String(error);
}

const CATEGORY_LABELS: Record<ErrorCategory, string> = {
  rate_limit: 'Rate limited',
  timeout: 'Timeout',
  parse_error: 'Parse error',
  auth: 'Auth error',
  network: 'Network error',
  unknown: 'Error',
};

/**
 * Classify an error and return a tagged string suitable for storage in
 * research_tasks.errors[].
 *
 * Format: `[origin] Category: message`
 */
export function classifyError(origin: ErrorOrigin, error: unknown): string {
  const message = getMessage(error);
  const statusCode = extractStatusCode(error);
  const category = categorise(message, statusCode);
  const label = CATEGORY_LABELS[category];
  const statusStr = statusCode ? ` (${statusCode})` : '';
  return `[${origin}] ${label}${statusStr}: ${message}`;
}
