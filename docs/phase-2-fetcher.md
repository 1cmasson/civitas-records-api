# Phase 2: Fetcher Service

## Overview

This phase implements the Fetcher Service (`apps/fetcher`), which is responsible for crawling data sources, extracting content from various formats, and sending extracted records to the Storage service for persistence. It uses BullMQ for job queue management, supports both HTTP and headless browser crawling, and includes extractors for HTML tables, PDFs, CSVs, and JSON.

**Estimated effort:** 6-8 hours  
**Prerequisites:** Phase 0 (Foundation) and Phase 1 (Storage) must be complete

---

## Prerequisites Checklist

Before starting this phase, verify:

- [ ] Docker containers are running (`docker compose ps` shows healthy)
- [ ] Database migrations have been applied (`pnpm db:migrate`)
- [ ] Storage service builds and runs (`pnpm --filter @civitas/storage dev`)
- [ ] Storage API is accessible (`curl http://localhost:3001/health`)
- [ ] Redis is accessible on port 6379
- [ ] All Phase 0 and Phase 1 packages build successfully (`pnpm build`)

---

## Scope

### In Scope
- Fetcher service application structure
- Base crawler class with retry logic and rate limiting
- HTTP crawler for standard web pages
- Browser crawler (Playwright) for JavaScript-rendered content
- Extractors: HTML tables, PDF text, CSV/Excel, JSON
- BullMQ job queue integration using `@civitas/queue`
- Crawl job worker for fetching content
- Parse job worker for extracting data
- Job scheduling and retry logic
- HTTP client for Storage service API
- Per-source configurable rate limiting
- Unit tests for crawlers and extractors
- Integration tests with mocked HTTP responses

### Out of Scope
- Source configuration UI (Phase 3)
- Platform-specific crawlers like CivicPlus, Granicus (Phase 3)
- Auto-discovery of sources (Phase 3)
- Entity resolution (Phase 4)
- Anomaly detection (Phase 5)
- Production monitoring and alerting (Phase 6)

---

## Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| HTTP Client | undici | Fast, modern HTTP requests |
| Browser Automation | Playwright | Headless browser for JS-rendered pages |
| PDF Parsing | pdf-parse | Extract text from PDF documents |
| CSV Parsing | papaparse | Parse CSV and Excel-exported files |
| HTML Parsing | cheerio | Fast HTML DOM traversal |
| Job Queue | BullMQ (from @civitas/queue) | Job scheduling, retries, concurrency |
| Logging | Pino (from @civitas/utils) | Structured logging |
| Validation | Zod | Config and data validation |

---

## Project Structure

After completing this phase:

```
apps/fetcher/
├── Dockerfile
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── src/
    ├── index.ts                    # Service entry point
    ├── config.ts                   # Fetcher-specific configuration
    ├── crawlers/                   # Crawling strategies
    │   ├── index.ts
    │   ├── base.crawler.ts         # Abstract base crawler
    │   ├── http.crawler.ts         # HTTP-based crawler (undici)
    │   └── browser.crawler.ts      # Playwright-based crawler
    ├── extractors/                 # Data extraction
    │   ├── index.ts
    │   ├── base.extractor.ts       # Abstract base extractor
    │   ├── html.extractor.ts       # Generic HTML content extraction
    │   ├── table.extractor.ts      # HTML table extraction
    │   ├── pdf.extractor.ts        # PDF text extraction
    │   ├── csv.extractor.ts        # CSV/Excel parsing
    │   └── json.extractor.ts       # JSON transformation
    ├── workers/                    # Job processors
    │   ├── index.ts
    │   ├── crawl.worker.ts         # Fetches content from sources
    │   └── parse.worker.ts         # Extracts data from documents
    ├── rate-limiter/               # Per-domain rate limiting
    │   ├── index.ts
    │   └── limiter.ts
    ├── clients/                    # External service clients
    │   ├── index.ts
    │   └── storage.client.ts       # HTTP client for Storage API
    ├── scheduler/                  # Job scheduling
    │   ├── index.ts
    │   └── crawl-scheduler.ts
    ├── utils/                      # Fetcher-specific utilities
    │   ├── index.ts
    │   ├── content-hash.ts
    │   ├── url-utils.ts
    │   └── mime-types.ts
    └── __tests__/
        ├── crawlers/
        │   ├── http.crawler.test.ts
        │   └── browser.crawler.test.ts
        ├── extractors/
        │   ├── table.extractor.test.ts
        │   ├── pdf.extractor.test.ts
        │   └── csv.extractor.test.ts
        ├── workers/
        │   └── crawl.worker.test.ts
        └── integration/
            └── fetch-flow.test.ts
```

---

## Implementation Steps

### Step 1: Create Fetcher App Package

Create `apps/fetcher/package.json`:

```json
{
  "name": "@civitas/fetcher",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "scripts": {
    "build": "tsc",
    "dev": "tsx watch src/index.ts",
    "start": "node dist/index.js",
    "clean": "rm -rf dist",
    "lint": "eslint src/",
    "test": "vitest run",
    "test:unit": "vitest run --dir src/__tests__/crawlers src/__tests__/extractors",
    "test:integration": "vitest run --dir src/__tests__/integration",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@civitas/config": "workspace:*",
    "@civitas/queue": "workspace:*",
    "@civitas/types": "workspace:*",
    "@civitas/utils": "workspace:*",
    "bullmq": "^5.1.0",
    "cheerio": "^1.0.0-rc.12",
    "papaparse": "^5.4.0",
    "pdf-parse": "^1.1.1",
    "playwright": "^1.41.0",
    "undici": "^6.6.0",
    "zod": "^3.22.0"
  },
  "devDependencies": {
    "@types/node": "^20.10.0",
    "@types/papaparse": "^5.3.0",
    "tsx": "^4.7.0",
    "typescript": "^5.3.0",
    "vitest": "^1.0.0"
  }
}
```

Create `apps/fetcher/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "**/*.test.ts"]
}
```

Create `apps/fetcher/vitest.config.ts`:

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 30000, // Browser tests may need longer
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
    },
  },
});
```

Create `apps/fetcher/src/config.ts`:

```typescript
import { z } from 'zod';
import { env } from '@civitas/config';

const fetcherConfigSchema = z.object({
  // Storage service connection
  storageServiceUrl: z.string().url().default('http://localhost:3001'),
  
  // Rate limiting defaults
  defaultRequestsPerMinute: z.number().positive().default(30),
  defaultConcurrency: z.number().positive().default(3),
  
  // Crawler settings
  requestTimeoutMs: z.number().positive().default(30000),
  maxRetries: z.number().nonnegative().default(3),
  retryDelayMs: z.number().nonnegative().default(1000),
  
  // Browser settings
  browserHeadless: z.boolean().default(true),
  browserTimeout: z.number().positive().default(60000),
  
  // Content limits
  maxContentSizeBytes: z.number().positive().default(50 * 1024 * 1024), // 50MB
  maxPdfPages: z.number().positive().default(500),
  
  // Worker settings
  crawlWorkerConcurrency: z.number().positive().default(5),
  parseWorkerConcurrency: z.number().positive().default(10),
});

export type FetcherConfig = z.infer<typeof fetcherConfigSchema>;

export const fetcherConfig: FetcherConfig = fetcherConfigSchema.parse({
  storageServiceUrl: process.env.STORAGE_SERVICE_URL,
  defaultRequestsPerMinute: process.env.DEFAULT_REQUESTS_PER_MINUTE 
    ? parseInt(process.env.DEFAULT_REQUESTS_PER_MINUTE) 
    : undefined,
  defaultConcurrency: process.env.DEFAULT_CONCURRENCY
    ? parseInt(process.env.DEFAULT_CONCURRENCY)
    : undefined,
  requestTimeoutMs: process.env.REQUEST_TIMEOUT_MS
    ? parseInt(process.env.REQUEST_TIMEOUT_MS)
    : undefined,
  maxRetries: process.env.MAX_RETRIES
    ? parseInt(process.env.MAX_RETRIES)
    : undefined,
  retryDelayMs: process.env.RETRY_DELAY_MS
    ? parseInt(process.env.RETRY_DELAY_MS)
    : undefined,
  browserHeadless: process.env.BROWSER_HEADLESS !== 'false',
  browserTimeout: process.env.BROWSER_TIMEOUT
    ? parseInt(process.env.BROWSER_TIMEOUT)
    : undefined,
  maxContentSizeBytes: process.env.MAX_CONTENT_SIZE_BYTES
    ? parseInt(process.env.MAX_CONTENT_SIZE_BYTES)
    : undefined,
  maxPdfPages: process.env.MAX_PDF_PAGES
    ? parseInt(process.env.MAX_PDF_PAGES)
    : undefined,
  crawlWorkerConcurrency: process.env.CRAWL_WORKER_CONCURRENCY
    ? parseInt(process.env.CRAWL_WORKER_CONCURRENCY)
    : undefined,
  parseWorkerConcurrency: process.env.PARSE_WORKER_CONCURRENCY
    ? parseInt(process.env.PARSE_WORKER_CONCURRENCY)
    : undefined,
});
```

**Acceptance criteria:**
- [ ] `pnpm install` at root succeeds with new package
- [ ] `pnpm --filter @civitas/fetcher build` succeeds (after adding source files)
- [ ] TypeScript compiles without errors

---

### Step 2: Utility Modules

Create `apps/fetcher/src/utils/index.ts`:

```typescript
export * from './content-hash.js';
export * from './url-utils.js';
export * from './mime-types.js';
```

Create `apps/fetcher/src/utils/content-hash.ts`:

```typescript
import { createHash } from 'crypto';

/**
 * Generate SHA-256 hash of content for deduplication and change detection.
 */
export function contentHash(content: Buffer | string): string {
  const hash = createHash('sha256');
  hash.update(content);
  return hash.digest('hex');
}

/**
 * Generate SHA-256 hash of a URL for indexing.
 * Normalizes URL before hashing.
 */
export function urlHash(url: string): string {
  const normalized = normalizeUrl(url);
  return contentHash(normalized);
}

/**
 * Normalize a URL for consistent hashing.
 * - Lowercases protocol and hostname
 * - Removes default ports
 * - Sorts query parameters
 * - Removes trailing slashes (except for root)
 * - Removes fragments
 */
function normalizeUrl(url: string): string {
  const parsed = new URL(url);
  
  // Remove default ports
  if (
    (parsed.protocol === 'http:' && parsed.port === '80') ||
    (parsed.protocol === 'https:' && parsed.port === '443')
  ) {
    parsed.port = '';
  }
  
  // Sort query parameters
  const params = new URLSearchParams(parsed.searchParams);
  const sortedParams = new URLSearchParams([...params.entries()].sort());
  parsed.search = sortedParams.toString();
  
  // Remove fragment
  parsed.hash = '';
  
  // Get URL and remove trailing slash (unless root path)
  let normalized = parsed.toString();
  if (normalized.endsWith('/') && parsed.pathname !== '/') {
    normalized = normalized.slice(0, -1);
  }
  
  return normalized;
}

/**
 * Check if content has changed by comparing hashes.
 */
export function hasContentChanged(
  newContent: Buffer | string,
  previousHash: string | null
): boolean {
  if (!previousHash) return true;
  const newHash = contentHash(newContent);
  return newHash !== previousHash;
}
```

Create `apps/fetcher/src/utils/url-utils.ts`:

```typescript
/**
 * Resolve a potentially relative URL against a base URL.
 */
export function resolveUrl(url: string, baseUrl: string): string {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  
  const base = new URL(baseUrl);
  
  if (url.startsWith('//')) {
    return `${base.protocol}${url}`;
  }
  
  if (url.startsWith('/')) {
    return `${base.origin}${url}`;
  }
  
  // Relative URL - resolve against base path
  return new URL(url, baseUrl).toString();
}

/**
 * Extract the domain from a URL for rate limiting purposes.
 */
export function extractDomain(url: string): string {
  const parsed = new URL(url);
  return parsed.hostname.toLowerCase();
}

/**
 * Check if a URL matches a pattern (supports wildcards).
 */
export function urlMatchesPattern(url: string, pattern: string): boolean {
  // Convert glob pattern to regex
  const regexPattern = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&') // Escape special chars except *
    .replace(/\*/g, '.*');
  
  const regex = new RegExp(`^${regexPattern}$`, 'i');
  return regex.test(url);
}

/**
 * Check if a URL is allowed to be crawled (basic validation).
 */
export function isValidCrawlUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    
    // Only allow http and https
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return false;
    }
    
    // Block localhost in production (but allow for testing)
    const isProduction = process.env.NODE_ENV === 'production';
    if (isProduction && ['localhost', '127.0.0.1'].includes(parsed.hostname)) {
      return false;
    }
    
    return true;
  } catch {
    return false;
  }
}

/**
 * Extract file extension from URL.
 */
export function getUrlExtension(url: string): string | null {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname;
    const lastDot = pathname.lastIndexOf('.');
    
    if (lastDot === -1 || lastDot === pathname.length - 1) {
      return null;
    }
    
    return pathname.slice(lastDot + 1).toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Build a URL with query parameters.
 */
export function buildUrl(
  baseUrl: string,
  params: Record<string, string | number | boolean | undefined>
): string {
  const url = new URL(baseUrl);
  
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }
  
  return url.toString();
}
```

Create `apps/fetcher/src/utils/mime-types.ts`:

```typescript
/**
 * Content type to extractor mapping.
 */
export type ContentCategory = 'html' | 'pdf' | 'csv' | 'json' | 'xml' | 'text' | 'binary' | 'unknown';

const MIME_TYPE_MAP: Record<string, ContentCategory> = {
  // HTML
  'text/html': 'html',
  'application/xhtml+xml': 'html',
  
  // PDF
  'application/pdf': 'pdf',
  
  // CSV/Excel
  'text/csv': 'csv',
  'application/csv': 'csv',
  'text/comma-separated-values': 'csv',
  'application/vnd.ms-excel': 'csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'csv',
  
  // JSON
  'application/json': 'json',
  'text/json': 'json',
  
  // XML
  'application/xml': 'xml',
  'text/xml': 'xml',
  
  // Plain text
  'text/plain': 'text',
  
  // Binary
  'application/octet-stream': 'binary',
};

const EXTENSION_MAP: Record<string, ContentCategory> = {
  'html': 'html',
  'htm': 'html',
  'xhtml': 'html',
  'pdf': 'pdf',
  'csv': 'csv',
  'xls': 'csv',
  'xlsx': 'csv',
  'json': 'json',
  'xml': 'xml',
  'txt': 'text',
};

/**
 * Determine content category from MIME type.
 */
export function getContentCategory(mimeType: string | null): ContentCategory {
  if (!mimeType) return 'unknown';
  
  // Handle charset suffixes (e.g., "text/html; charset=utf-8")
  const baseMimeType = mimeType.split(';')[0].trim().toLowerCase();
  
  return MIME_TYPE_MAP[baseMimeType] ?? 'unknown';
}

/**
 * Determine content category from file extension.
 */
export function getCategoryFromExtension(extension: string | null): ContentCategory {
  if (!extension) return 'unknown';
  return EXTENSION_MAP[extension.toLowerCase()] ?? 'unknown';
}

/**
 * Determine content category using both MIME type and URL.
 * MIME type takes precedence, but falls back to extension.
 */
export function detectContentCategory(
  mimeType: string | null,
  url: string
): ContentCategory {
  // First try MIME type
  const fromMime = getContentCategory(mimeType);
  if (fromMime !== 'unknown') {
    return fromMime;
  }
  
  // Fall back to extension
  const extension = getUrlExtension(url);
  return getCategoryFromExtension(extension);
}

/**
 * Get file extension from URL.
 */
function getUrlExtension(url: string): string | null {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname;
    const lastDot = pathname.lastIndexOf('.');
    
    if (lastDot === -1 || lastDot === pathname.length - 1) {
      return null;
    }
    
    return pathname.slice(lastDot + 1).toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Check if content type is extractable text.
 */
export function isExtractableContent(category: ContentCategory): boolean {
  return ['html', 'pdf', 'csv', 'json', 'xml', 'text'].includes(category);
}
```

**Acceptance criteria:**
- [ ] `contentHash` produces consistent SHA-256 hashes
- [ ] `urlHash` normalizes URLs before hashing
- [ ] `resolveUrl` correctly handles relative, absolute, and protocol-relative URLs
- [ ] `extractDomain` returns lowercase hostname
- [ ] `detectContentCategory` correctly identifies content types

---

### Step 3: Rate Limiter

The rate limiter ensures we don't overwhelm government websites. It supports per-source configuration with global defaults.

Create `apps/fetcher/src/rate-limiter/index.ts`:

```typescript
export * from './limiter.js';
```

Create `apps/fetcher/src/rate-limiter/limiter.ts`:

```typescript
import { createLogger } from '@civitas/utils';
import { extractDomain } from '../utils/url-utils.js';
import { fetcherConfig } from '../config.js';

const logger = createLogger('rate-limiter');

export interface RateLimitConfig {
  requestsPerMinute: number;
  burstSize?: number; // Max concurrent requests
}

interface DomainState {
  tokens: number;
  lastRefill: number;
  queue: Array<{
    resolve: () => void;
    reject: (error: Error) => void;
  }>;
  processing: number;
}

/**
 * Token bucket rate limiter with per-domain tracking.
 * Supports configurable rates per source/domain.
 */
export class RateLimiter {
  private domainConfigs: Map<string, RateLimitConfig> = new Map();
  private domainStates: Map<string, DomainState> = new Map();
  private defaultConfig: RateLimitConfig;
  private refillInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.defaultConfig = {
      requestsPerMinute: fetcherConfig.defaultRequestsPerMinute,
      burstSize: fetcherConfig.defaultConcurrency,
    };
    
    // Refill tokens every second
    this.startRefillTimer();
  }

  /**
   * Configure rate limit for a specific domain.
   */
  setDomainConfig(domain: string, config: RateLimitConfig): void {
    this.domainConfigs.set(domain.toLowerCase(), config);
    logger.debug({ domain, config }, 'Set domain rate limit config');
  }

  /**
   * Configure rate limit for a source (extracts domain from base URL).
   */
  setSourceConfig(baseUrl: string, config: RateLimitConfig): void {
    const domain = extractDomain(baseUrl);
    this.setDomainConfig(domain, config);
  }

  /**
   * Wait for permission to make a request to the given URL.
   * Returns a promise that resolves when it's safe to proceed.
   */
  async acquire(url: string): Promise<void> {
    const domain = extractDomain(url);
    const config = this.getConfig(domain);
    const state = this.getOrCreateState(domain, config);
    
    // Check if we can proceed immediately
    if (state.tokens > 0 && state.processing < (config.burstSize ?? 3)) {
      state.tokens--;
      state.processing++;
      logger.trace({ domain, tokens: state.tokens }, 'Acquired rate limit token');
      return;
    }
    
    // Queue the request
    logger.debug({ domain, queueSize: state.queue.length }, 'Queuing request for rate limit');
    
    return new Promise((resolve, reject) => {
      state.queue.push({ resolve, reject });
    });
  }

  /**
   * Release a slot after completing a request.
   */
  release(url: string): void {
    const domain = extractDomain(url);
    const state = this.domainStates.get(domain);
    
    if (state) {
      state.processing--;
      this.processQueue(domain);
    }
  }

  /**
   * Execute a function with rate limiting.
   */
  async withRateLimit<T>(url: string, fn: () => Promise<T>): Promise<T> {
    await this.acquire(url);
    try {
      return await fn();
    } finally {
      this.release(url);
    }
  }

  /**
   * Get current stats for a domain.
   */
  getStats(url: string): { tokens: number; queued: number; processing: number } {
    const domain = extractDomain(url);
    const state = this.domainStates.get(domain);
    
    if (!state) {
      const config = this.getConfig(domain);
      return { 
        tokens: config.requestsPerMinute / 60, 
        queued: 0, 
        processing: 0 
      };
    }
    
    return {
      tokens: state.tokens,
      queued: state.queue.length,
      processing: state.processing,
    };
  }

  /**
   * Clear rate limit state for a domain (for testing).
   */
  reset(domain?: string): void {
    if (domain) {
      this.domainStates.delete(domain.toLowerCase());
    } else {
      this.domainStates.clear();
    }
  }

  /**
   * Stop the rate limiter (cleanup).
   */
  stop(): void {
    if (this.refillInterval) {
      clearInterval(this.refillInterval);
      this.refillInterval = null;
    }
    
    // Reject all queued requests
    for (const state of this.domainStates.values()) {
      for (const queued of state.queue) {
        queued.reject(new Error('Rate limiter stopped'));
      }
    }
    this.domainStates.clear();
  }

  private getConfig(domain: string): RateLimitConfig {
    return this.domainConfigs.get(domain.toLowerCase()) ?? this.defaultConfig;
  }

  private getOrCreateState(domain: string, config: RateLimitConfig): DomainState {
    let state = this.domainStates.get(domain);
    
    if (!state) {
      // Initialize with tokens for one second's worth of requests
      const tokensPerSecond = config.requestsPerMinute / 60;
      state = {
        tokens: tokensPerSecond,
        lastRefill: Date.now(),
        queue: [],
        processing: 0,
      };
      this.domainStates.set(domain, state);
    }
    
    return state;
  }

  private startRefillTimer(): void {
    // Refill tokens every second
    this.refillInterval = setInterval(() => {
      this.refillAllDomains();
    }, 1000);
    
    // Don't keep the process alive just for this timer
    this.refillInterval.unref();
  }

  private refillAllDomains(): void {
    for (const [domain, state] of this.domainStates.entries()) {
      const config = this.getConfig(domain);
      const tokensPerSecond = config.requestsPerMinute / 60;
      const maxTokens = Math.max(tokensPerSecond * 2, 1); // Allow some burst
      
      // Add tokens up to max
      state.tokens = Math.min(state.tokens + tokensPerSecond, maxTokens);
      state.lastRefill = Date.now();
      
      // Process queued requests
      this.processQueue(domain);
    }
  }

  private processQueue(domain: string): void {
    const state = this.domainStates.get(domain);
    if (!state) return;
    
    const config = this.getConfig(domain);
    const burstSize = config.burstSize ?? 3;
    
    while (
      state.queue.length > 0 && 
      state.tokens > 0 && 
      state.processing < burstSize
    ) {
      const next = state.queue.shift();
      if (next) {
        state.tokens--;
        state.processing++;
        next.resolve();
      }
    }
  }
}

// Singleton instance
let rateLimiterInstance: RateLimiter | null = null;

export function getRateLimiter(): RateLimiter {
  if (!rateLimiterInstance) {
    rateLimiterInstance = new RateLimiter();
  }
  return rateLimiterInstance;
}

export function resetRateLimiter(): void {
  if (rateLimiterInstance) {
    rateLimiterInstance.stop();
    rateLimiterInstance = null;
  }
}
```

**Acceptance criteria:**
- [ ] Rate limiter respects requests-per-minute configuration
- [ ] Per-domain configurations override defaults
- [ ] Queued requests are processed in order when tokens available
- [ ] `withRateLimit` properly acquires and releases
- [ ] `stop()` cleans up resources and rejects queued requests

---

### Step 4: Base Crawler and HTTP Crawler

Create `apps/fetcher/src/crawlers/index.ts`:

```typescript
export * from './base.crawler.js';
export * from './http.crawler.js';
export * from './browser.crawler.js';
```

Create `apps/fetcher/src/crawlers/base.crawler.ts`:

```typescript
import { createLogger } from '@civitas/utils';
import { fetcherConfig } from '../config.js';
import { contentHash, urlHash } from '../utils/content-hash.js';
import { getRateLimiter } from '../rate-limiter/limiter.js';

const logger = createLogger('base-crawler');

/**
 * Result of fetching a single URL.
 */
export interface FetchResult {
  url: string;
  urlHash: string;
  contentHash: string;
  content: Buffer;
  contentType: string | null;
  statusCode: number;
  headers: Record<string, string>;
  fetchedAt: Date;
  durationMs: number;
  bytesDownloaded: number;
}

/**
 * Result of a crawl operation (may include multiple pages).
 */
export interface CrawlResult {
  success: boolean;
  sourceId: string;
  startedAt: Date;
  completedAt: Date;
  durationMs: number;
  
  // What was fetched
  urlsCrawled: string[];
  pagesCrawled: number;
  bytesDownloaded: number;
  
  // Results
  documents: FetchResult[];
  
  // Errors
  errors: CrawlError[];
}

export interface CrawlError {
  url: string;
  errorType: string;
  message: string;
  statusCode?: number;
  retryable: boolean;
}

/**
 * Options for a crawl operation.
 */
export interface CrawlOptions {
  sourceId: string;
  baseUrl: string;
  
  // Rate limiting (optional - uses defaults if not provided)
  rateLimit?: {
    requestsPerMinute: number;
    burstSize?: number;
  };
  
  // Retry behavior
  maxRetries?: number;
  retryDelayMs?: number;
  
  // Timeouts
  timeoutMs?: number;
  
  // Content limits
  maxContentSizeBytes?: number;
  
  // What to crawl
  urls?: string[]; // Specific URLs to fetch
  
  // Extraction configuration (passed to extractors)
  extractionConfig?: Record<string, unknown>;
}

/**
 * Abstract base class for crawlers.
 * Handles rate limiting, retries, and common error handling.
 */
export abstract class BaseCrawler {
  protected config: CrawlOptions;
  protected rateLimiter = getRateLimiter();
  protected logger = logger;

  constructor(config: CrawlOptions) {
    this.config = {
      maxRetries: fetcherConfig.maxRetries,
      retryDelayMs: fetcherConfig.retryDelayMs,
      timeoutMs: fetcherConfig.requestTimeoutMs,
      maxContentSizeBytes: fetcherConfig.maxContentSizeBytes,
      ...config,
    };

    // Configure rate limiter for this source
    if (config.rateLimit) {
      this.rateLimiter.setSourceConfig(config.baseUrl, config.rateLimit);
    }
  }

  /**
   * Main crawl method - must be implemented by subclasses.
   */
  abstract crawl(): Promise<CrawlResult>;

  /**
   * Fetch a single URL with rate limiting and retries.
   */
  protected async fetchWithRetry(url: string): Promise<FetchResult> {
    let lastError: Error | null = null;
    const maxRetries = this.config.maxRetries ?? 3;
    const retryDelay = this.config.retryDelayMs ?? 1000;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        // Wait for rate limit
        await this.rateLimiter.acquire(url);
        
        try {
          const result = await this.doFetch(url);
          return result;
        } finally {
          this.rateLimiter.release(url);
        }
      } catch (error) {
        lastError = error as Error;
        
        if (!this.isRetryableError(error as Error)) {
          throw error;
        }
        
        if (attempt < maxRetries) {
          const delay = retryDelay * Math.pow(2, attempt); // Exponential backoff
          this.logger.warn(
            { url, attempt, delay, error: (error as Error).message },
            'Retrying failed request'
          );
          await this.sleep(delay);
        }
      }
    }

    throw lastError ?? new Error('Failed to fetch URL');
  }

  /**
   * Perform the actual fetch - must be implemented by subclasses.
   */
  protected abstract doFetch(url: string): Promise<FetchResult>;

  /**
   * Check if an error is retryable.
   */
  protected isRetryableError(error: Error): boolean {
    const message = error.message.toLowerCase();
    
    // Network errors are retryable
    if (
      message.includes('econnreset') ||
      message.includes('econnrefused') ||
      message.includes('etimedout') ||
      message.includes('socket hang up') ||
      message.includes('network')
    ) {
      return true;
    }
    
    // Check for HTTP status codes in error
    const statusMatch = message.match(/status[:\s]+(\d{3})/i);
    if (statusMatch) {
      const status = parseInt(statusMatch[1], 10);
      // 5xx errors and 429 (rate limit) are retryable
      return status >= 500 || status === 429;
    }
    
    return false;
  }

  /**
   * Build a CrawlResult from fetch results.
   */
  protected buildResult(
    startedAt: Date,
    documents: FetchResult[],
    errors: CrawlError[]
  ): CrawlResult {
    const completedAt = new Date();
    
    return {
      success: errors.length === 0,
      sourceId: this.config.sourceId,
      startedAt,
      completedAt,
      durationMs: completedAt.getTime() - startedAt.getTime(),
      urlsCrawled: documents.map(d => d.url),
      pagesCrawled: documents.length,
      bytesDownloaded: documents.reduce((sum, d) => sum + d.bytesDownloaded, 0),
      documents,
      errors,
    };
  }

  /**
   * Create a CrawlError from an exception.
   */
  protected createError(url: string, error: Error): CrawlError {
    const message = error.message;
    let errorType = 'UNKNOWN';
    let statusCode: number | undefined;
    let retryable = false;

    if (message.includes('timeout')) {
      errorType = 'TIMEOUT';
      retryable = true;
    } else if (message.includes('ECONNREFUSED')) {
      errorType = 'CONNECTION_REFUSED';
      retryable = true;
    } else if (message.includes('ENOTFOUND')) {
      errorType = 'DNS_ERROR';
      retryable = false;
    } else {
      const statusMatch = message.match(/status[:\s]+(\d{3})/i);
      if (statusMatch) {
        statusCode = parseInt(statusMatch[1], 10);
        errorType = `HTTP_${statusCode}`;
        retryable = statusCode >= 500 || statusCode === 429;
      }
    }

    return {
      url,
      errorType,
      message,
      statusCode,
      retryable,
    };
  }

  protected sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
```

Create `apps/fetcher/src/crawlers/http.crawler.ts`:

```typescript
import { request } from 'undici';
import { createLogger } from '@civitas/utils';
import { 
  BaseCrawler, 
  CrawlOptions, 
  CrawlResult, 
  FetchResult 
} from './base.crawler.js';
import { contentHash, urlHash } from '../utils/content-hash.js';
import { resolveUrl, isValidCrawlUrl } from '../utils/url-utils.js';

const logger = createLogger('http-crawler');

/**
 * HTTP-based crawler using undici.
 * Best for static HTML pages and direct file downloads.
 */
export class HttpCrawler extends BaseCrawler {
  constructor(config: CrawlOptions) {
    super(config);
    this.logger = logger;
  }

  async crawl(): Promise<CrawlResult> {
    const startedAt = new Date();
    const documents: FetchResult[] = [];
    const errors: CrawlError[] = [];

    // Determine URLs to crawl
    const urls = this.config.urls ?? [this.config.baseUrl];

    for (const url of urls) {
      // Validate URL
      if (!isValidCrawlUrl(url)) {
        errors.push({
          url,
          errorType: 'INVALID_URL',
          message: `Invalid or disallowed URL: ${url}`,
          retryable: false,
        });
        continue;
      }

      try {
        const result = await this.fetchWithRetry(url);
        documents.push(result);
        
        this.logger.info(
          { 
            url, 
            statusCode: result.statusCode, 
            bytes: result.bytesDownloaded,
            durationMs: result.durationMs,
          },
          'Fetched URL'
        );
      } catch (error) {
        const crawlError = this.createError(url, error as Error);
        errors.push(crawlError);
        
        this.logger.error(
          { url, error: (error as Error).message },
          'Failed to fetch URL'
        );
      }
    }

    return this.buildResult(startedAt, documents, errors);
  }

  protected async doFetch(url: string): Promise<FetchResult> {
    const startTime = Date.now();

    const response = await request(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'CivitasRecords/1.0 (Public Records Crawler; +https://civitasrecords.org)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
      maxRedirections: 5,
      bodyTimeout: this.config.timeoutMs,
      headersTimeout: this.config.timeoutMs,
    });

    // Check for error status codes
    if (response.statusCode >= 400) {
      throw new Error(`HTTP error: status ${response.statusCode}`);
    }

    // Read the body
    const chunks: Buffer[] = [];
    let totalSize = 0;
    const maxSize = this.config.maxContentSizeBytes ?? 50 * 1024 * 1024;

    for await (const chunk of response.body) {
      totalSize += chunk.length;
      
      if (totalSize > maxSize) {
        throw new Error(`Content exceeds maximum size of ${maxSize} bytes`);
      }
      
      chunks.push(chunk);
    }

    const content = Buffer.concat(chunks);
    const durationMs = Date.now() - startTime;

    // Extract headers as simple object
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(response.headers)) {
      if (typeof value === 'string') {
        headers[key.toLowerCase()] = value;
      } else if (Array.isArray(value)) {
        headers[key.toLowerCase()] = value.join(', ');
      }
    }

    return {
      url,
      urlHash: urlHash(url),
      contentHash: contentHash(content),
      content,
      contentType: headers['content-type'] ?? null,
      statusCode: response.statusCode,
      headers,
      fetchedAt: new Date(),
      durationMs,
      bytesDownloaded: content.length,
    };
  }
}

// Import CrawlError type for use in class
import type { CrawlError } from './base.crawler.js';
```

**Acceptance criteria:**
- [ ] `HttpCrawler` fetches URLs with proper User-Agent header
- [ ] Rate limiting is respected via `fetchWithRetry`
- [ ] Retries work with exponential backoff for transient errors
- [ ] Content size limits are enforced
- [ ] Redirects are followed (up to max)
- [ ] Proper error classification (retryable vs non-retryable)
- [ ] Content hash and URL hash are computed correctly

---

### Step 5: Browser Crawler (Playwright)

The browser crawler handles JavaScript-rendered pages that require a full browser environment.

Create `apps/fetcher/src/crawlers/browser.crawler.ts`:

```typescript
import { chromium, Browser, Page, BrowserContext } from 'playwright';
import { createLogger } from '@civitas/utils';
import { 
  BaseCrawler, 
  CrawlOptions, 
  CrawlResult, 
  FetchResult,
  CrawlError,
} from './base.crawler.js';
import { contentHash, urlHash } from '../utils/content-hash.js';
import { isValidCrawlUrl } from '../utils/url-utils.js';
import { fetcherConfig } from '../config.js';

const logger = createLogger('browser-crawler');

export interface BrowserCrawlOptions extends CrawlOptions {
  // Wait for specific element before considering page loaded
  waitForSelector?: string;
  
  // Wait for network to be idle
  waitForNetworkIdle?: boolean;
  
  // Additional wait time after page load (ms)
  additionalWaitMs?: number;
  
  // Whether to capture screenshots (for debugging)
  captureScreenshot?: boolean;
  
  // Custom viewport
  viewport?: { width: number; height: number };
  
  // Execute custom JavaScript before extracting content
  preExtractScript?: string;
}

/**
 * Browser-based crawler using Playwright.
 * Best for JavaScript-heavy pages that require rendering.
 */
export class BrowserCrawler extends BaseCrawler {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  protected override config: BrowserCrawlOptions;

  constructor(config: BrowserCrawlOptions) {
    super(config);
    this.config = {
      waitForNetworkIdle: true,
      viewport: { width: 1280, height: 800 },
      ...config,
    };
    this.logger = logger;
  }

  async crawl(): Promise<CrawlResult> {
    const startedAt = new Date();
    const documents: FetchResult[] = [];
    const errors: CrawlError[] = [];

    try {
      await this.initBrowser();

      // Determine URLs to crawl
      const urls = this.config.urls ?? [this.config.baseUrl];

      for (const url of urls) {
        // Validate URL
        if (!isValidCrawlUrl(url)) {
          errors.push({
            url,
            errorType: 'INVALID_URL',
            message: `Invalid or disallowed URL: ${url}`,
            retryable: false,
          });
          continue;
        }

        try {
          const result = await this.fetchWithRetry(url);
          documents.push(result);
          
          this.logger.info(
            { 
              url, 
              bytes: result.bytesDownloaded,
              durationMs: result.durationMs,
            },
            'Fetched URL with browser'
          );
        } catch (error) {
          const crawlError = this.createError(url, error as Error);
          errors.push(crawlError);
          
          this.logger.error(
            { url, error: (error as Error).message },
            'Failed to fetch URL with browser'
          );
        }
      }
    } finally {
      await this.closeBrowser();
    }

    return this.buildResult(startedAt, documents, errors);
  }

  protected async doFetch(url: string): Promise<FetchResult> {
    const startTime = Date.now();
    
    if (!this.context) {
      throw new Error('Browser not initialized');
    }

    const page = await this.context.newPage();
    
    try {
      // Navigate to the page
      const response = await page.goto(url, {
        timeout: this.config.timeoutMs ?? fetcherConfig.browserTimeout,
        waitUntil: this.config.waitForNetworkIdle ? 'networkidle' : 'domcontentloaded',
      });

      if (!response) {
        throw new Error('No response received');
      }

      // Check status
      const status = response.status();
      if (status >= 400) {
        throw new Error(`HTTP error: status ${status}`);
      }

      // Wait for specific selector if configured
      if (this.config.waitForSelector) {
        await page.waitForSelector(this.config.waitForSelector, {
          timeout: 30000,
        }).catch(() => {
          this.logger.warn(
            { url, selector: this.config.waitForSelector },
            'Selector not found, continuing anyway'
          );
        });
      }

      // Additional wait if configured
      if (this.config.additionalWaitMs) {
        await page.waitForTimeout(this.config.additionalWaitMs);
      }

      // Execute pre-extract script if provided
      if (this.config.preExtractScript) {
        await page.evaluate(this.config.preExtractScript);
      }

      // Get the rendered HTML
      const html = await page.content();
      const content = Buffer.from(html, 'utf-8');

      // Extract headers from response
      const responseHeaders = response.headers();
      const headers: Record<string, string> = {};
      for (const [key, value] of Object.entries(responseHeaders)) {
        headers[key.toLowerCase()] = value;
      }

      const durationMs = Date.now() - startTime;

      return {
        url: page.url(), // May differ from original if redirected
        urlHash: urlHash(url),
        contentHash: contentHash(content),
        content,
        contentType: headers['content-type'] ?? 'text/html',
        statusCode: status,
        headers,
        fetchedAt: new Date(),
        durationMs,
        bytesDownloaded: content.length,
      };
    } finally {
      await page.close();
    }
  }

  private async initBrowser(): Promise<void> {
    if (this.browser) return;

    this.logger.debug('Launching browser');
    
    this.browser = await chromium.launch({
      headless: fetcherConfig.browserHeadless,
    });

    this.context = await this.browser.newContext({
      viewport: this.config.viewport,
      userAgent: 'CivitasRecords/1.0 (Public Records Crawler; +https://civitasrecords.org)',
      locale: 'en-US',
      timezoneId: 'America/New_York',
    });

    // Block unnecessary resources to speed up crawling
    await this.context.route('**/*', (route) => {
      const resourceType = route.request().resourceType();
      
      // Block images, fonts, and media for faster loading
      if (['image', 'font', 'media'].includes(resourceType)) {
        return route.abort();
      }
      
      return route.continue();
    });
  }

  private async closeBrowser(): Promise<void> {
    if (this.context) {
      await this.context.close();
      this.context = null;
    }
    
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
    
    this.logger.debug('Browser closed');
  }

  /**
   * Interact with the page (for form submission, clicking, etc.)
   * This is useful for crawlers that need to navigate multi-step processes.
   */
  async interactAndFetch(
    url: string,
    interactions: PageInteraction[]
  ): Promise<FetchResult> {
    const startTime = Date.now();
    
    await this.initBrowser();
    
    if (!this.context) {
      throw new Error('Browser not initialized');
    }

    const page = await this.context.newPage();
    
    try {
      // Navigate to starting page
      await page.goto(url, {
        timeout: this.config.timeoutMs ?? fetcherConfig.browserTimeout,
        waitUntil: 'networkidle',
      });

      // Execute interactions
      for (const interaction of interactions) {
        await this.executeInteraction(page, interaction);
      }

      // Get final page content
      const html = await page.content();
      const content = Buffer.from(html, 'utf-8');
      const durationMs = Date.now() - startTime;

      return {
        url: page.url(),
        urlHash: urlHash(page.url()),
        contentHash: contentHash(content),
        content,
        contentType: 'text/html',
        statusCode: 200,
        headers: {},
        fetchedAt: new Date(),
        durationMs,
        bytesDownloaded: content.length,
      };
    } finally {
      await page.close();
    }
  }

  private async executeInteraction(
    page: Page, 
    interaction: PageInteraction
  ): Promise<void> {
    switch (interaction.type) {
      case 'click':
        await page.click(interaction.selector);
        break;
        
      case 'fill':
        await page.fill(interaction.selector, interaction.value ?? '');
        break;
        
      case 'select':
        await page.selectOption(interaction.selector, interaction.value ?? '');
        break;
        
      case 'wait':
        if (interaction.selector) {
          await page.waitForSelector(interaction.selector, {
            timeout: interaction.timeout ?? 30000,
          });
        } else if (interaction.timeout) {
          await page.waitForTimeout(interaction.timeout);
        }
        break;
        
      case 'waitForNavigation':
        await page.waitForNavigation({
          timeout: interaction.timeout ?? 30000,
        });
        break;
    }
  }
}

export interface PageInteraction {
  type: 'click' | 'fill' | 'select' | 'wait' | 'waitForNavigation';
  selector?: string;
  value?: string;
  timeout?: number;
}
```

**Acceptance criteria:**
- [ ] `BrowserCrawler` launches Playwright Chromium in headless mode
- [ ] Rate limiting works with browser requests
- [ ] `waitForSelector` waits for specific elements
- [ ] `waitForNetworkIdle` ensures JavaScript finishes loading
- [ ] Resource blocking speeds up crawling (blocks images/fonts)
- [ ] `interactAndFetch` supports form filling and clicking
- [ ] Browser is properly closed after crawl completes
- [ ] Content is extracted as rendered HTML (post-JavaScript)

---

### Step 6: Extractors

Extractors parse fetched content into structured records.

Create `apps/fetcher/src/extractors/index.ts`:

```typescript
export * from './base.extractor.js';
export * from './html.extractor.js';
export * from './table.extractor.js';
export * from './pdf.extractor.js';
export * from './csv.extractor.js';
export * from './json.extractor.js';
```

Create `apps/fetcher/src/extractors/base.extractor.ts`:

```typescript
import { createLogger } from '@civitas/utils';

const logger = createLogger('base-extractor');

/**
 * Extracted record before normalization.
 */
export interface ExtractedRecord {
  /** Unique ID for this extracted record */
  id: string;
  
  /** Type of record (contribution, contract, etc.) */
  recordType: string;
  
  /** The extracted data fields */
  data: Record<string, unknown>;
  
  /** How the data was extracted */
  extractionMethod: string;
  
  /** Where in the document this was found */
  location?: {
    page?: number;
    row?: number;
    selector?: string;
    range?: string;
  };
  
  /** Confidence score 0-1 */
  confidence: number;
  
  /** Raw text that was parsed (for debugging) */
  rawText?: string;
}

/**
 * Result of extraction operation.
 */
export interface ExtractionResult {
  success: boolean;
  records: ExtractedRecord[];
  errors: ExtractionError[];
  
  /** Full text extracted from document (for search indexing) */
  extractedText?: string;
  
  /** Metadata about the document */
  metadata?: Record<string, unknown>;
}

export interface ExtractionError {
  message: string;
  location?: string;
  recoverable: boolean;
}

/**
 * Field extraction configuration.
 */
export interface FieldConfig {
  /** Field name in output */
  name: string;
  
  /** CSS selector (for HTML) or column index (for tables) */
  selector?: string;
  column?: number | string;
  
  /** Data type for parsing */
  type: 'text' | 'currency' | 'date' | 'integer' | 'number' | 'url' | 'boolean';
  
  /** Date format if type is date */
  dateFormat?: string;
  
  /** Attribute to extract (for HTML) */
  attribute?: string;
  
  /** Whether field is required */
  required?: boolean;
  
  /** Default value if not found */
  defaultValue?: unknown;
  
  /** Regex pattern to validate/extract */
  pattern?: string;
  
  /** Transform function name */
  transform?: string;
}

/**
 * Abstract base class for extractors.
 */
export abstract class BaseExtractor {
  protected logger = logger;

  /**
   * Extract records from content.
   */
  abstract extract(
    content: Buffer | string,
    config: Record<string, unknown>
  ): Promise<ExtractionResult>;

  /**
   * Parse a value according to field configuration.
   */
  protected parseValue(value: string | null, config: FieldConfig): unknown {
    if (value === null || value === undefined) {
      return config.defaultValue ?? null;
    }

    const trimmed = value.trim();
    if (trimmed === '') {
      return config.defaultValue ?? null;
    }

    switch (config.type) {
      case 'text':
        return trimmed;

      case 'currency':
        return this.parseCurrency(trimmed);

      case 'date':
        return this.parseDate(trimmed, config.dateFormat);

      case 'integer':
        return this.parseInteger(trimmed);

      case 'number':
        return this.parseNumber(trimmed);

      case 'url':
        return trimmed;

      case 'boolean':
        return this.parseBoolean(trimmed);

      default:
        return trimmed;
    }
  }

  protected parseCurrency(value: string): number | null {
    // Remove currency symbols, commas, spaces
    const cleaned = value.replace(/[$,\s]/g, '');
    
    // Handle parentheses for negative numbers
    const isNegative = cleaned.startsWith('(') && cleaned.endsWith(')');
    const normalized = isNegative 
      ? `-${cleaned.slice(1, -1)}`
      : cleaned;
    
    const num = parseFloat(normalized);
    return isNaN(num) ? null : num;
  }

  protected parseDate(value: string, format?: string): string | null {
    // Common date patterns
    const patterns = [
      // MM/DD/YYYY
      { regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, parse: (m: RegExpMatchArray) => 
        `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` },
      // YYYY-MM-DD
      { regex: /^(\d{4})-(\d{2})-(\d{2})$/, parse: (m: RegExpMatchArray) => 
        `${m[1]}-${m[2]}-${m[3]}` },
      // Month DD, YYYY
      { regex: /^(\w+)\s+(\d{1,2}),?\s+(\d{4})$/, parse: (m: RegExpMatchArray) => {
        const month = this.monthToNumber(m[1]);
        return month ? `${m[3]}-${month}-${m[2].padStart(2, '0')}` : null;
      }},
      // DD-Mon-YYYY
      { regex: /^(\d{1,2})-(\w{3})-(\d{4})$/, parse: (m: RegExpMatchArray) => {
        const month = this.monthToNumber(m[2]);
        return month ? `${m[3]}-${month}-${m[1].padStart(2, '0')}` : null;
      }},
    ];

    for (const { regex, parse } of patterns) {
      const match = value.match(regex);
      if (match) {
        const result = parse(match);
        if (result) return result;
      }
    }

    // Try native Date parsing as fallback
    const date = new Date(value);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0];
    }

    this.logger.warn({ value, format }, 'Could not parse date');
    return null;
  }

  private monthToNumber(month: string): string | null {
    const months: Record<string, string> = {
      'jan': '01', 'january': '01',
      'feb': '02', 'february': '02',
      'mar': '03', 'march': '03',
      'apr': '04', 'april': '04',
      'may': '05',
      'jun': '06', 'june': '06',
      'jul': '07', 'july': '07',
      'aug': '08', 'august': '08',
      'sep': '09', 'september': '09',
      'oct': '10', 'october': '10',
      'nov': '11', 'november': '11',
      'dec': '12', 'december': '12',
    };
    return months[month.toLowerCase()] ?? null;
  }

  protected parseInteger(value: string): number | null {
    const cleaned = value.replace(/[,\s]/g, '');
    const num = parseInt(cleaned, 10);
    return isNaN(num) ? null : num;
  }

  protected parseNumber(value: string): number | null {
    const cleaned = value.replace(/[,\s]/g, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? null : num;
  }

  protected parseBoolean(value: string): boolean {
    const truthy = ['yes', 'true', '1', 'y', 'x', 'checked'];
    return truthy.includes(value.toLowerCase());
  }

  protected generateId(): string {
    return crypto.randomUUID();
  }
}
```

Create `apps/fetcher/src/extractors/html.extractor.ts`:

```typescript
import * as cheerio from 'cheerio';
import { createLogger } from '@civitas/utils';
import { 
  BaseExtractor, 
  ExtractionResult, 
  ExtractedRecord,
  FieldConfig,
} from './base.extractor.js';

const logger = createLogger('html-extractor');

export interface HtmlExtractionConfig {
  /** Record type for extracted data */
  recordType: string;
  
  /** Selector for the container holding records */
  containerSelector?: string;
  
  /** Selector for individual record items */
  itemSelector: string;
  
  /** Field configurations */
  fields: FieldConfig[];
  
  /** Base URL for resolving relative links */
  baseUrl?: string;
}

/**
 * Extracts structured data from HTML using CSS selectors.
 */
export class HtmlExtractor extends BaseExtractor {
  constructor() {
    super();
    this.logger = logger;
  }

  async extract(
    content: Buffer | string,
    config: HtmlExtractionConfig
  ): Promise<ExtractionResult> {
    const records: ExtractedRecord[] = [];
    const errors: ExtractionError[] = [];

    const html = typeof content === 'string' ? content : content.toString('utf-8');
    const $ = cheerio.load(html);

    // Get container element
    const container = config.containerSelector 
      ? $(config.containerSelector).first()
      : $.root();

    if (config.containerSelector && container.length === 0) {
      return {
        success: false,
        records: [],
        errors: [{
          message: `Container not found: ${config.containerSelector}`,
          recoverable: false,
        }],
      };
    }

    // Find all items
    const items = container.find(config.itemSelector);
    
    this.logger.debug({ itemCount: items.length }, 'Found items to extract');

    items.each((index, element) => {
      try {
        const $item = $(element);
        const data: Record<string, unknown> = {};
        let hasRequiredFields = true;

        for (const field of config.fields) {
          const value = this.extractField($, $item, field, config.baseUrl);
          data[field.name] = value;

          if (field.required && (value === null || value === undefined)) {
            hasRequiredFields = false;
            errors.push({
              message: `Required field '${field.name}' not found`,
              location: `item[${index}]`,
              recoverable: true,
            });
          }
        }

        if (hasRequiredFields || Object.keys(data).some(k => data[k] !== null)) {
          records.push({
            id: this.generateId(),
            recordType: config.recordType,
            data,
            extractionMethod: 'css_selector',
            location: { row: index, selector: config.itemSelector },
            confidence: 1.0,
          });
        }
      } catch (error) {
        errors.push({
          message: `Error extracting item ${index}: ${(error as Error).message}`,
          location: `item[${index}]`,
          recoverable: true,
        });
      }
    });

    // Extract full text for search indexing
    const extractedText = $('body').text().replace(/\s+/g, ' ').trim();

    return {
      success: errors.filter(e => !e.recoverable).length === 0,
      records,
      errors,
      extractedText,
    };
  }

  private extractField(
    $: cheerio.CheerioAPI,
    $item: cheerio.Cheerio<any>,
    field: FieldConfig,
    baseUrl?: string
  ): unknown {
    if (!field.selector) {
      return field.defaultValue ?? null;
    }

    const $field = $item.find(field.selector);
    
    if ($field.length === 0) {
      return field.defaultValue ?? null;
    }

    let value: string | null;

    if (field.attribute) {
      value = $field.attr(field.attribute) ?? null;
    } else {
      value = $field.text();
    }

    // Resolve relative URLs if this is a URL field
    if (field.type === 'url' && value && baseUrl) {
      try {
        value = new URL(value, baseUrl).toString();
      } catch {
        // Keep original value if URL resolution fails
      }
    }

    return this.parseValue(value, field);
  }
}

// Re-export error type
import type { ExtractionError } from './base.extractor.js';
```

Create `apps/fetcher/src/extractors/table.extractor.ts`:

```typescript
import * as cheerio from 'cheerio';
import { createLogger } from '@civitas/utils';
import { 
  BaseExtractor, 
  ExtractionResult, 
  ExtractedRecord,
  FieldConfig,
} from './base.extractor.js';

const logger = createLogger('table-extractor');

export interface TableExtractionConfig {
  /** Record type for extracted data */
  recordType: string;
  
  /** Selector for the table element */
  tableSelector: string;
  
  /** Row selector (defaults to 'tbody tr') */
  rowSelector?: string;
  
  /** Header row index (0-based, -1 if no header) */
  headerRow?: number;
  
  /** Skip first N data rows */
  skipRows?: number;
  
  /** Field configurations - can use column index or header name */
  fields: TableFieldConfig[];
  
  /** Base URL for resolving relative links */
  baseUrl?: string;
}

export interface TableFieldConfig extends FieldConfig {
  /** Column index (0-based) */
  column?: number;
  
  /** Header text to match */
  headerText?: string;
}

/**
 * Extracts data from HTML tables.
 */
export class TableExtractor extends BaseExtractor {
  constructor() {
    super();
    this.logger = logger;
  }

  async extract(
    content: Buffer | string,
    config: TableExtractionConfig
  ): Promise<ExtractionResult> {
    const records: ExtractedRecord[] = [];
    const errors: ExtractionError[] = [];

    const html = typeof content === 'string' ? content : content.toString('utf-8');
    const $ = cheerio.load(html);

    const $table = $(config.tableSelector).first();
    
    if ($table.length === 0) {
      return {
        success: false,
        records: [],
        errors: [{
          message: `Table not found: ${config.tableSelector}`,
          recoverable: false,
        }],
      };
    }

    // Get all rows
    const rowSelector = config.rowSelector ?? 'tbody tr, tr';
    const $rows = $table.find(rowSelector);
    
    // Build column index mapping from headers if needed
    const headerRow = config.headerRow ?? 0;
    const columnMap = this.buildColumnMap($, $rows, headerRow, config.fields);

    // Determine start row
    const skipRows = config.skipRows ?? 0;
    const startRow = headerRow >= 0 ? headerRow + 1 + skipRows : skipRows;

    this.logger.debug(
      { totalRows: $rows.length, startRow, columnMap },
      'Extracting table'
    );

    $rows.each((rowIndex, row) => {
      // Skip header and initial rows
      if (rowIndex < startRow) return;

      const $row = $(row);
      const $cells = $row.find('td, th');

      // Skip empty rows
      if ($cells.length === 0) return;

      try {
        const data: Record<string, unknown> = {};
        let hasData = false;

        for (const field of config.fields) {
          const columnIndex = this.getColumnIndex(field, columnMap);
          
          if (columnIndex === null || columnIndex >= $cells.length) {
            data[field.name] = field.defaultValue ?? null;
            continue;
          }

          const $cell = $cells.eq(columnIndex);
          let value: string | null;

          if (field.attribute) {
            value = $cell.find('a, [href], [src]').attr(field.attribute) ?? null;
            if (!value) {
              value = $cell.attr(field.attribute) ?? null;
            }
          } else {
            value = $cell.text();
          }

          // Resolve relative URLs
          if (field.type === 'url' && value && config.baseUrl) {
            try {
              value = new URL(value, config.baseUrl).toString();
            } catch {
              // Keep original
            }
          }

          const parsed = this.parseValue(value, field);
          data[field.name] = parsed;
          
          if (parsed !== null && parsed !== undefined) {
            hasData = true;
          }
        }

        if (hasData) {
          records.push({
            id: this.generateId(),
            recordType: config.recordType,
            data,
            extractionMethod: 'table_row',
            location: { row: rowIndex },
            confidence: 1.0,
          });
        }
      } catch (error) {
        errors.push({
          message: `Error extracting row ${rowIndex}: ${(error as Error).message}`,
          location: `row[${rowIndex}]`,
          recoverable: true,
        });
      }
    });

    return {
      success: errors.filter(e => !e.recoverable).length === 0,
      records,
      errors,
    };
  }

  private buildColumnMap(
    $: cheerio.CheerioAPI,
    $rows: cheerio.Cheerio<any>,
    headerRow: number,
    fields: TableFieldConfig[]
  ): Map<string, number> {
    const map = new Map<string, number>();

    if (headerRow < 0 || headerRow >= $rows.length) {
      return map;
    }

    const $headerRow = $rows.eq(headerRow);
    const $headers = $headerRow.find('th, td');

    $headers.each((index, cell) => {
      const text = $(cell).text().trim().toLowerCase();
      map.set(text, index);
    });

    // Also map header text from field configs
    for (const field of fields) {
      if (field.headerText) {
        const normalized = field.headerText.toLowerCase();
        // Look for partial matches too
        for (const [header, index] of map.entries()) {
          if (header.includes(normalized) || normalized.includes(header)) {
            map.set(field.headerText.toLowerCase(), index);
            break;
          }
        }
      }
    }

    return map;
  }

  private getColumnIndex(
    field: TableFieldConfig,
    columnMap: Map<string, number>
  ): number | null {
    // Direct column index takes precedence
    if (field.column !== undefined) {
      return typeof field.column === 'number' ? field.column : parseInt(field.column, 10);
    }

    // Look up by header text
    if (field.headerText) {
      const index = columnMap.get(field.headerText.toLowerCase());
      if (index !== undefined) return index;
    }

    return null;
  }
}

import type { ExtractionError } from './base.extractor.js';
```

Create `apps/fetcher/src/extractors/pdf.extractor.ts`:

```typescript
import pdf from 'pdf-parse';
import { createLogger } from '@civitas/utils';
import { 
  BaseExtractor, 
  ExtractionResult, 
  ExtractedRecord,
  FieldConfig,
} from './base.extractor.js';
import { fetcherConfig } from '../config.js';

const logger = createLogger('pdf-extractor');

export interface PdfExtractionConfig {
  /** Record type for extracted data */
  recordType: string;
  
  /** Maximum pages to process */
  maxPages?: number;
  
  /** Specific pages to extract (1-indexed) */
  pages?: number[];
  
  /** Regex patterns to extract named fields */
  patterns?: PdfPattern[];
  
  /** Table extraction patterns */
  tablePatterns?: PdfTablePattern[];
}

export interface PdfPattern {
  /** Field name */
  name: string;
  
  /** Regex pattern with capture group */
  pattern: string;
  
  /** Regex flags */
  flags?: string;
  
  /** Data type */
  type: FieldConfig['type'];
  
  /** Whether multiple matches should be captured */
  multiple?: boolean;
}

export interface PdfTablePattern {
  /** Identifier for this table */
  name: string;
  
  /** Pattern to identify table start */
  startPattern: string;
  
  /** Pattern to identify table end (or empty for end of page) */
  endPattern?: string;
  
  /** Pattern for table rows */
  rowPattern: string;
  
  /** Field definitions for captured groups */
  fields: FieldConfig[];
}

/**
 * Extracts text and structured data from PDF documents.
 */
export class PdfExtractor extends BaseExtractor {
  constructor() {
    super();
    this.logger = logger;
  }

  async extract(
    content: Buffer | string,
    config: PdfExtractionConfig
  ): Promise<ExtractionResult> {
    const records: ExtractedRecord[] = [];
    const errors: ExtractionError[] = [];

    const buffer = typeof content === 'string' 
      ? Buffer.from(content, 'base64') 
      : content;

    try {
      const maxPages = config.maxPages ?? fetcherConfig.maxPdfPages;
      
      const data = await pdf(buffer, {
        max: maxPages,
      });

      this.logger.debug(
        { pages: data.numpages, chars: data.text.length },
        'Parsed PDF'
      );

      const fullText = data.text;

      // Extract fields using patterns
      if (config.patterns) {
        const patternRecord = this.extractPatterns(fullText, config.patterns);
        if (Object.keys(patternRecord.data).length > 0) {
          records.push(patternRecord);
        }
      }

      // Extract tables using patterns
      if (config.tablePatterns) {
        for (const tablePattern of config.tablePatterns) {
          const tableRecords = this.extractTable(fullText, tablePattern, config.recordType);
          records.push(...tableRecords);
        }
      }

      // If no patterns specified, just return the text
      if (!config.patterns && !config.tablePatterns) {
        records.push({
          id: this.generateId(),
          recordType: config.recordType,
          data: { text: fullText },
          extractionMethod: 'pdf_text',
          confidence: 1.0,
        });
      }

      return {
        success: true,
        records,
        errors,
        extractedText: fullText,
        metadata: {
          pages: data.numpages,
          info: data.info,
        },
      };
    } catch (error) {
      this.logger.error({ error: (error as Error).message }, 'Failed to parse PDF');
      
      return {
        success: false,
        records: [],
        errors: [{
          message: `PDF parsing failed: ${(error as Error).message}`,
          recoverable: false,
        }],
      };
    }
  }

  private extractPatterns(
    text: string,
    patterns: PdfPattern[]
  ): ExtractedRecord {
    const data: Record<string, unknown> = {};

    for (const pattern of patterns) {
      const regex = new RegExp(pattern.pattern, pattern.flags ?? 'i');
      
      if (pattern.multiple) {
        const globalRegex = new RegExp(pattern.pattern, (pattern.flags ?? '') + 'g');
        const matches: unknown[] = [];
        let match;
        
        while ((match = globalRegex.exec(text)) !== null) {
          if (match[1]) {
            const value = this.parseValue(match[1], { 
              name: pattern.name, 
              type: pattern.type 
            });
            if (value !== null) {
              matches.push(value);
            }
          }
        }
        
        data[pattern.name] = matches;
      } else {
        const match = text.match(regex);
        if (match && match[1]) {
          data[pattern.name] = this.parseValue(match[1], { 
            name: pattern.name, 
            type: pattern.type 
          });
        }
      }
    }

    return {
      id: this.generateId(),
      recordType: 'pdf_extracted',
      data,
      extractionMethod: 'pdf_pattern',
      confidence: 0.8,
    };
  }

  private extractTable(
    text: string,
    pattern: PdfTablePattern,
    recordType: string
  ): ExtractedRecord[] {
    const records: ExtractedRecord[] = [];
    
    // Find table region
    const startRegex = new RegExp(pattern.startPattern, 'i');
    const startMatch = text.match(startRegex);
    
    if (!startMatch) {
      return records;
    }

    const startIndex = startMatch.index! + startMatch[0].length;
    let endIndex = text.length;
    
    if (pattern.endPattern) {
      const endRegex = new RegExp(pattern.endPattern, 'i');
      const endMatch = text.slice(startIndex).match(endRegex);
      if (endMatch) {
        endIndex = startIndex + endMatch.index!;
      }
    }

    const tableText = text.slice(startIndex, endIndex);
    
    // Extract rows
    const rowRegex = new RegExp(pattern.rowPattern, 'gm');
    let match;
    let rowIndex = 0;

    while ((match = rowRegex.exec(tableText)) !== null) {
      const data: Record<string, unknown> = {};
      
      for (let i = 0; i < pattern.fields.length; i++) {
        const field = pattern.fields[i];
        const value = match[i + 1] ?? null;
        data[field.name] = this.parseValue(value, field);
      }

      records.push({
        id: this.generateId(),
        recordType,
        data,
        extractionMethod: 'pdf_table',
        location: { row: rowIndex },
        confidence: 0.7,
      });
      
      rowIndex++;
    }

    return records;
  }
}

import type { ExtractionError } from './base.extractor.js';
```

Create `apps/fetcher/src/extractors/csv.extractor.ts`:

```typescript
import Papa from 'papaparse';
import { createLogger } from '@civitas/utils';
import { 
  BaseExtractor, 
  ExtractionResult, 
  ExtractedRecord,
  FieldConfig,
} from './base.extractor.js';

const logger = createLogger('csv-extractor');

export interface CsvExtractionConfig {
  /** Record type for extracted data */
  recordType: string;
  
  /** Whether CSV has header row */
  hasHeader?: boolean;
  
  /** Field delimiter (default: auto-detect) */
  delimiter?: string;
  
  /** Skip first N rows (after header) */
  skipRows?: number;
  
  /** Field configurations */
  fields: CsvFieldConfig[];
  
  /** Encoding (default: utf-8) */
  encoding?: string;
}

export interface CsvFieldConfig extends FieldConfig {
  /** Column index (0-based) */
  column?: number;
  
  /** Header name to match */
  header?: string;
}

/**
 * Extracts data from CSV files.
 */
export class CsvExtractor extends BaseExtractor {
  constructor() {
    super();
    this.logger = logger;
  }

  async extract(
    content: Buffer | string,
    config: CsvExtractionConfig
  ): Promise<ExtractionResult> {
    const records: ExtractedRecord[] = [];
    const errors: ExtractionError[] = [];

    const text = typeof content === 'string' 
      ? content 
      : content.toString(config.encoding ?? 'utf-8');

    try {
      const parseResult = Papa.parse<string[]>(text, {
        delimiter: config.delimiter,
        header: false, // We'll handle headers ourselves
        skipEmptyLines: true,
      });

      if (parseResult.errors.length > 0) {
        for (const error of parseResult.errors) {
          errors.push({
            message: `CSV parse error: ${error.message}`,
            location: `row ${error.row}`,
            recoverable: true,
          });
        }
      }

      const rows = parseResult.data;
      
      if (rows.length === 0) {
        return {
          success: false,
          records: [],
          errors: [{ message: 'Empty CSV file', recoverable: false }],
        };
      }

      // Build column mapping from header
      const columnMap = new Map<string, number>();
      let dataStartRow = 0;

      if (config.hasHeader !== false) {
        const headerRow = rows[0];
        headerRow.forEach((header, index) => {
          columnMap.set(header.trim().toLowerCase(), index);
        });
        dataStartRow = 1;
      }

      // Skip additional rows if configured
      dataStartRow += config.skipRows ?? 0;

      this.logger.debug(
        { totalRows: rows.length, dataStartRow, columns: columnMap.size },
        'Parsing CSV'
      );

      // Extract data rows
      for (let i = dataStartRow; i < rows.length; i++) {
        const row = rows[i];
        
        try {
          const data: Record<string, unknown> = {};
          let hasData = false;

          for (const field of config.fields) {
            const columnIndex = this.getColumnIndex(field, columnMap);
            
            if (columnIndex === null || columnIndex >= row.length) {
              data[field.name] = field.defaultValue ?? null;
              continue;
            }

            const value = row[columnIndex];
            const parsed = this.parseValue(value, field);
            data[field.name] = parsed;

            if (parsed !== null && parsed !== undefined && parsed !== '') {
              hasData = true;
            }
          }

          if (hasData) {
            records.push({
              id: this.generateId(),
              recordType: config.recordType,
              data,
              extractionMethod: 'csv_row',
              location: { row: i },
              confidence: 1.0,
            });
          }
        } catch (error) {
          errors.push({
            message: `Error parsing row ${i}: ${(error as Error).message}`,
            location: `row[${i}]`,
            recoverable: true,
          });
        }
      }

      return {
        success: errors.filter(e => !e.recoverable).length === 0,
        records,
        errors,
      };
    } catch (error) {
      return {
        success: false,
        records: [],
        errors: [{
          message: `CSV parsing failed: ${(error as Error).message}`,
          recoverable: false,
        }],
      };
    }
  }

  private getColumnIndex(
    field: CsvFieldConfig,
    columnMap: Map<string, number>
  ): number | null {
    // Direct column index takes precedence
    if (field.column !== undefined) {
      return typeof field.column === 'number' ? field.column : parseInt(field.column, 10);
    }

    // Look up by header name
    if (field.header) {
      const index = columnMap.get(field.header.toLowerCase());
      if (index !== undefined) return index;
      
      // Try partial match
      for (const [header, idx] of columnMap.entries()) {
        if (header.includes(field.header.toLowerCase())) {
          return idx;
        }
      }
    }

    return null;
  }
}

import type { ExtractionError } from './base.extractor.js';
```

Create `apps/fetcher/src/extractors/json.extractor.ts`:

```typescript
import { createLogger } from '@civitas/utils';
import { 
  BaseExtractor, 
  ExtractionResult, 
  ExtractedRecord,
  FieldConfig,
} from './base.extractor.js';

const logger = createLogger('json-extractor');

export interface JsonExtractionConfig {
  /** Record type for extracted data */
  recordType: string;
  
  /** JSONPath to array of records (e.g., "$.data.results") */
  recordsPath?: string;
  
  /** Field mappings */
  fields: JsonFieldConfig[];
}

export interface JsonFieldConfig extends FieldConfig {
  /** Path to field value (e.g., "donor.name" or "amounts[0]") */
  path: string;
}

/**
 * Extracts data from JSON responses.
 */
export class JsonExtractor extends BaseExtractor {
  constructor() {
    super();
    this.logger = logger;
  }

  async extract(
    content: Buffer | string,
    config: JsonExtractionConfig
  ): Promise<ExtractionResult> {
    const records: ExtractedRecord[] = [];
    const errors: ExtractionError[] = [];

    const text = typeof content === 'string' ? content : content.toString('utf-8');

    try {
      const json = JSON.parse(text);
      
      // Get the array of records
      let items: unknown[];
      
      if (config.recordsPath) {
        const value = this.getValueByPath(json, config.recordsPath);
        if (!Array.isArray(value)) {
          return {
            success: false,
            records: [],
            errors: [{
              message: `Records path '${config.recordsPath}' did not return an array`,
              recoverable: false,
            }],
          };
        }
        items = value;
      } else if (Array.isArray(json)) {
        items = json;
      } else {
        // Single object - wrap in array
        items = [json];
      }

      this.logger.debug({ itemCount: items.length }, 'Extracting JSON records');

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        
        try {
          const data: Record<string, unknown> = {};
          let hasData = false;

          for (const field of config.fields) {
            const rawValue = this.getValueByPath(item, field.path);
            const stringValue = rawValue !== null && rawValue !== undefined 
              ? String(rawValue) 
              : null;
            
            const parsed = this.parseValue(stringValue, field);
            data[field.name] = parsed;

            if (parsed !== null && parsed !== undefined) {
              hasData = true;
            }
          }

          if (hasData) {
            records.push({
              id: this.generateId(),
              recordType: config.recordType,
              data,
              extractionMethod: 'json_path',
              location: { row: i },
              confidence: 1.0,
              rawText: JSON.stringify(item),
            });
          }
        } catch (error) {
          errors.push({
            message: `Error extracting item ${i}: ${(error as Error).message}`,
            location: `item[${i}]`,
            recoverable: true,
          });
        }
      }

      return {
        success: errors.filter(e => !e.recoverable).length === 0,
        records,
        errors,
        metadata: {
          totalItems: items.length,
        },
      };
    } catch (error) {
      return {
        success: false,
        records: [],
        errors: [{
          message: `JSON parsing failed: ${(error as Error).message}`,
          recoverable: false,
        }],
      };
    }
  }

  /**
   * Get a value from an object using a dot-notation path.
   * Supports array indexing: "items[0].name"
   */
  private getValueByPath(obj: unknown, path: string): unknown {
    const parts = this.parsePath(path);
    let current = obj;

    for (const part of parts) {
      if (current === null || current === undefined) {
        return null;
      }

      if (typeof part === 'number') {
        if (!Array.isArray(current)) {
          return null;
        }
        current = current[part];
      } else {
        if (typeof current !== 'object') {
          return null;
        }
        current = (current as Record<string, unknown>)[part];
      }
    }

    return current;
  }

  /**
   * Parse a path string into parts.
   * "data.items[0].name" -> ["data", "items", 0, "name"]
   */
  private parsePath(path: string): (string | number)[] {
    const parts: (string | number)[] = [];
    
    // Remove leading $. if present (JSONPath-like)
    const normalized = path.replace(/^\$\.?/, '');
    
    // Split by dots and brackets
    const regex = /([^.\[\]]+)|\[(\d+)\]/g;
    let match;
    
    while ((match = regex.exec(normalized)) !== null) {
      if (match[1] !== undefined) {
        parts.push(match[1]);
      } else if (match[2] !== undefined) {
        parts.push(parseInt(match[2], 10));
      }
    }
    
    return parts;
  }
}

import type { ExtractionError } from './base.extractor.js';
```

**Acceptance criteria:**
- [ ] `HtmlExtractor` extracts data using CSS selectors
- [ ] `TableExtractor` handles HTML tables with headers
- [ ] `PdfExtractor` extracts text and pattern-matched data from PDFs
- [ ] `CsvExtractor` parses CSV with header mapping
- [ ] `JsonExtractor` extracts data using path expressions
- [ ] All extractors properly parse dates, currencies, and numbers
- [ ] Errors are collected but don't prevent other records from extracting
- [ ] Extraction confidence is set appropriately (1.0 for exact, lower for patterns)

---

### Step 7: BullMQ Workers

Workers process jobs from the queue. We have two main workers: one for crawling and one for parsing.

Create `apps/fetcher/src/workers/index.ts`:

```typescript
export * from './crawl.worker.js';
export * from './parse.worker.js';
```

Create `apps/fetcher/src/workers/crawl.worker.ts`:

```typescript
import { Worker, Job } from 'bullmq';
import { createLogger } from '@civitas/utils';
import { getRedisConnection, QUEUE_NAMES } from '@civitas/queue';
import { HttpCrawler } from '../crawlers/http.crawler.js';
import { BrowserCrawler, BrowserCrawlOptions } from '../crawlers/browser.crawler.js';
import { CrawlResult } from '../crawlers/base.crawler.js';
import { StorageClient } from '../clients/storage.client.js';
import { fetcherConfig } from '../config.js';

const logger = createLogger('crawl-worker');

/**
 * Job data for a crawl job.
 */
export interface CrawlJobData {
  /** Source ID from database */
  sourceId: string;
  
  /** Crawl job ID from database */
  crawlJobId: string;
  
  /** Base URL to crawl */
  baseUrl: string;
  
  /** Specific URLs to fetch (if not provided, uses baseUrl) */
  urls?: string[];
  
  /** Crawl method: 'http' or 'browser' */
  method: 'http' | 'browser';
  
  /** Rate limit configuration */
  rateLimit?: {
    requestsPerMinute: number;
    burstSize?: number;
  };
  
  /** Browser-specific options */
  browserOptions?: {
    waitForSelector?: string;
    waitForNetworkIdle?: boolean;
    additionalWaitMs?: number;
  };
  
  /** Extraction configuration to pass to parse worker */
  extractionConfig?: Record<string, unknown>;
}

/**
 * Job result returned after processing.
 */
export interface CrawlJobResult {
  success: boolean;
  crawlJobId: string;
  sourceId: string;
  documentsFound: number;
  documentIds: string[];
  errors: string[];
  durationMs: number;
}

let storageClient: StorageClient | null = null;

function getStorageClient(): StorageClient {
  if (!storageClient) {
    storageClient = new StorageClient(fetcherConfig.storageServiceUrl);
  }
  return storageClient;
}

/**
 * Process a crawl job.
 */
async function processCrawlJob(job: Job<CrawlJobData>): Promise<CrawlJobResult> {
  const { sourceId, crawlJobId, baseUrl, method } = job.data;
  
  logger.info({ jobId: job.id, sourceId, baseUrl, method }, 'Processing crawl job');
  
  const startTime = Date.now();
  const documentIds: string[] = [];
  const errors: string[] = [];
  
  try {
    // Update job status in storage
    await getStorageClient().updateCrawlJob(crawlJobId, {
      status: 'running',
      startedAt: new Date().toISOString(),
    });

    // Create appropriate crawler
    let crawler: HttpCrawler | BrowserCrawler;
    
    if (method === 'browser') {
      const browserOptions: BrowserCrawlOptions = {
        sourceId,
        baseUrl,
        urls: job.data.urls,
        rateLimit: job.data.rateLimit,
        ...job.data.browserOptions,
      };
      crawler = new BrowserCrawler(browserOptions);
    } else {
      crawler = new HttpCrawler({
        sourceId,
        baseUrl,
        urls: job.data.urls,
        rateLimit: job.data.rateLimit,
      });
    }

    // Execute crawl
    const result: CrawlResult = await crawler.crawl();

    // Store fetched documents and queue for parsing
    for (const doc of result.documents) {
      try {
        // Store raw document
        const stored = await getStorageClient().storeRawDocument({
          sourceId,
          crawlJobId,
          url: doc.url,
          urlHash: doc.urlHash,
          contentType: doc.contentType,
          contentHash: doc.contentHash,
          rawContent: doc.content.toString('base64'),
          contentSizeBytes: doc.bytesDownloaded,
          fetchedAt: doc.fetchedAt.toISOString(),
        });

        documentIds.push(stored.id);
        
        // Queue for parsing
        await queueParseJob({
          documentId: stored.id,
          sourceId,
          crawlJobId,
          contentType: doc.contentType,
          extractionConfig: job.data.extractionConfig,
        });

        logger.debug({ documentId: stored.id, url: doc.url }, 'Stored document');
      } catch (error) {
        const message = `Failed to store document ${doc.url}: ${(error as Error).message}`;
        errors.push(message);
        logger.error({ url: doc.url, error: (error as Error).message }, 'Failed to store document');
      }
    }

    // Record crawl errors
    for (const crawlError of result.errors) {
      errors.push(`${crawlError.url}: ${crawlError.message}`);
    }

    // Update crawl job status
    await getStorageClient().updateCrawlJob(crawlJobId, {
      status: result.success && errors.length === 0 ? 'completed' : 'completed_with_errors',
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startTime,
      pagesCrawled: result.pagesCrawled,
      documentsFound: result.documents.length,
      documentsNew: documentIds.length,
      bytesDownloaded: result.bytesDownloaded,
      errorMessage: errors.length > 0 ? errors.join('; ') : undefined,
    });

    logger.info(
      { 
        jobId: job.id, 
        documentsFound: result.documents.length, 
        errors: errors.length,
        durationMs: Date.now() - startTime,
      },
      'Crawl job completed'
    );

    return {
      success: result.success,
      crawlJobId,
      sourceId,
      documentsFound: result.documents.length,
      documentIds,
      errors,
      durationMs: Date.now() - startTime,
    };
  } catch (error) {
    const message = (error as Error).message;
    
    logger.error({ jobId: job.id, error: message }, 'Crawl job failed');

    // Update crawl job status
    await getStorageClient().updateCrawlJob(crawlJobId, {
      status: 'failed',
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startTime,
      errorType: 'CRAWL_ERROR',
      errorMessage: message,
    });

    throw error;
  }
}

/**
 * Queue a document for parsing.
 */
async function queueParseJob(data: {
  documentId: string;
  sourceId: string;
  crawlJobId: string;
  contentType: string | null;
  extractionConfig?: Record<string, unknown>;
}): Promise<void> {
  const { getQueue } = await import('@civitas/queue');
  const parseQueue = getQueue(QUEUE_NAMES.PARSE);
  
  await parseQueue.add('parse', data, {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
  });
}

/**
 * Create and start the crawl worker.
 */
export function createCrawlWorker(): Worker<CrawlJobData, CrawlJobResult> {
  const connection = getRedisConnection();
  
  const worker = new Worker<CrawlJobData, CrawlJobResult>(
    QUEUE_NAMES.CRAWL,
    processCrawlJob,
    {
      connection,
      concurrency: fetcherConfig.crawlWorkerConcurrency,
      limiter: {
        max: 10,
        duration: 1000,
      },
    }
  );

  worker.on('completed', (job, result) => {
    logger.info(
      { jobId: job.id, documentsFound: result.documentsFound },
      'Crawl job completed'
    );
  });

  worker.on('failed', (job, error) => {
    logger.error(
      { jobId: job?.id, error: error.message },
      'Crawl job failed'
    );
  });

  worker.on('error', (error) => {
    logger.error({ error: error.message }, 'Crawl worker error');
  });

  logger.info(
    { concurrency: fetcherConfig.crawlWorkerConcurrency },
    'Crawl worker started'
  );

  return worker;
}
```

Create `apps/fetcher/src/workers/parse.worker.ts`:

```typescript
import { Worker, Job } from 'bullmq';
import { createLogger } from '@civitas/utils';
import { getRedisConnection, QUEUE_NAMES } from '@civitas/queue';
import { 
  HtmlExtractor,
  TableExtractor,
  PdfExtractor,
  CsvExtractor,
  JsonExtractor,
  ExtractionResult,
} from '../extractors/index.js';
import { StorageClient } from '../clients/storage.client.js';
import { detectContentCategory, ContentCategory } from '../utils/mime-types.js';
import { fetcherConfig } from '../config.js';

const logger = createLogger('parse-worker');

/**
 * Job data for a parse job.
 */
export interface ParseJobData {
  /** Document ID from database */
  documentId: string;
  
  /** Source ID */
  sourceId: string;
  
  /** Crawl job ID */
  crawlJobId: string;
  
  /** Content type of the document */
  contentType: string | null;
  
  /** Extraction configuration */
  extractionConfig?: Record<string, unknown>;
}

/**
 * Job result returned after processing.
 */
export interface ParseJobResult {
  success: boolean;
  documentId: string;
  recordsExtracted: number;
  extractedRecordIds: string[];
  errors: string[];
}

let storageClient: StorageClient | null = null;

function getStorageClient(): StorageClient {
  if (!storageClient) {
    storageClient = new StorageClient(fetcherConfig.storageServiceUrl);
  }
  return storageClient;
}

/**
 * Process a parse job.
 */
async function processParseJob(job: Job<ParseJobData>): Promise<ParseJobResult> {
  const { documentId, sourceId, contentType, extractionConfig } = job.data;
  
  logger.info({ jobId: job.id, documentId, contentType }, 'Processing parse job');
  
  const extractedRecordIds: string[] = [];
  const errors: string[] = [];
  
  try {
    // Fetch document content from storage
    const document = await getStorageClient().getRawDocument(documentId);
    
    if (!document) {
      throw new Error(`Document not found: ${documentId}`);
    }

    // Determine content category
    const category = detectContentCategory(contentType, document.url);
    
    logger.debug({ documentId, category }, 'Detected content category');

    // Get content as buffer
    const content = Buffer.from(document.rawContent, 'base64');

    // Extract data based on content type
    let result: ExtractionResult;
    
    switch (category) {
      case 'html':
        result = await extractHtml(content, extractionConfig);
        break;
        
      case 'pdf':
        result = await extractPdf(content, extractionConfig);
        break;
        
      case 'csv':
        result = await extractCsv(content, extractionConfig);
        break;
        
      case 'json':
        result = await extractJson(content, extractionConfig);
        break;
        
      default:
        // For unknown types, just extract text if possible
        result = {
          success: true,
          records: [],
          errors: [],
          extractedText: content.toString('utf-8').substring(0, 10000),
        };
    }

    // Store extracted records
    for (const record of result.records) {
      try {
        const stored = await getStorageClient().storeExtractedRecord({
          rawDocumentId: documentId,
          sourceId,
          recordType: record.recordType,
          extractedData: record.data,
          extractionMethod: record.extractionMethod,
          locationInDocument: record.location,
          extractionConfidence: record.confidence,
        });
        
        extractedRecordIds.push(stored.id);
      } catch (error) {
        errors.push(`Failed to store record: ${(error as Error).message}`);
      }
    }

    // Update document parse status
    await getStorageClient().updateDocumentParseStatus(documentId, {
      parseStatus: result.success ? 'completed' : 'failed',
      parsedAt: new Date().toISOString(),
      extractedText: result.extractedText,
      parseError: result.errors.length > 0 
        ? result.errors.map(e => e.message).join('; ') 
        : undefined,
    });

    // Collect extraction errors
    for (const extractionError of result.errors) {
      errors.push(extractionError.message);
    }

    logger.info(
      { documentId, recordsExtracted: extractedRecordIds.length, errors: errors.length },
      'Parse job completed'
    );

    return {
      success: result.success && errors.length === 0,
      documentId,
      recordsExtracted: extractedRecordIds.length,
      extractedRecordIds,
      errors,
    };
  } catch (error) {
    const message = (error as Error).message;
    
    logger.error({ jobId: job.id, documentId, error: message }, 'Parse job failed');

    // Update document parse status
    await getStorageClient().updateDocumentParseStatus(documentId, {
      parseStatus: 'failed',
      parseError: message,
    });

    throw error;
  }
}

/**
 * Extract from HTML content.
 */
async function extractHtml(
  content: Buffer,
  config?: Record<string, unknown>
): Promise<ExtractionResult> {
  // Check if we should use table extraction
  if (config?.tableSelector) {
    const extractor = new TableExtractor();
    return extractor.extract(content, {
      recordType: (config.recordType as string) ?? 'html_table',
      tableSelector: config.tableSelector as string,
      rowSelector: config.rowSelector as string,
      headerRow: config.headerRow as number,
      fields: config.fields as any[] ?? [],
      baseUrl: config.baseUrl as string,
    });
  }
  
  // Use general HTML extraction
  const extractor = new HtmlExtractor();
  return extractor.extract(content, {
    recordType: (config?.recordType as string) ?? 'html',
    itemSelector: (config?.itemSelector as string) ?? 'body',
    fields: (config?.fields as any[]) ?? [],
    baseUrl: config?.baseUrl as string,
  });
}

/**
 * Extract from PDF content.
 */
async function extractPdf(
  content: Buffer,
  config?: Record<string, unknown>
): Promise<ExtractionResult> {
  const extractor = new PdfExtractor();
  return extractor.extract(content, {
    recordType: (config?.recordType as string) ?? 'pdf',
    maxPages: config?.maxPages as number,
    patterns: config?.patterns as any[],
    tablePatterns: config?.tablePatterns as any[],
  });
}

/**
 * Extract from CSV content.
 */
async function extractCsv(
  content: Buffer,
  config?: Record<string, unknown>
): Promise<ExtractionResult> {
  const extractor = new CsvExtractor();
  return extractor.extract(content, {
    recordType: (config?.recordType as string) ?? 'csv',
    hasHeader: (config?.hasHeader as boolean) ?? true,
    delimiter: config?.delimiter as string,
    skipRows: config?.skipRows as number,
    fields: (config?.fields as any[]) ?? [],
  });
}

/**
 * Extract from JSON content.
 */
async function extractJson(
  content: Buffer,
  config?: Record<string, unknown>
): Promise<ExtractionResult> {
  const extractor = new JsonExtractor();
  return extractor.extract(content, {
    recordType: (config?.recordType as string) ?? 'json',
    recordsPath: config?.recordsPath as string,
    fields: (config?.fields as any[]) ?? [],
  });
}

/**
 * Create and start the parse worker.
 */
export function createParseWorker(): Worker<ParseJobData, ParseJobResult> {
  const connection = getRedisConnection();
  
  const worker = new Worker<ParseJobData, ParseJobResult>(
    QUEUE_NAMES.PARSE,
    processParseJob,
    {
      connection,
      concurrency: fetcherConfig.parseWorkerConcurrency,
    }
  );

  worker.on('completed', (job, result) => {
    logger.info(
      { jobId: job.id, recordsExtracted: result.recordsExtracted },
      'Parse job completed'
    );
  });

  worker.on('failed', (job, error) => {
    logger.error(
      { jobId: job?.id, error: error.message },
      'Parse job failed'
    );
  });

  worker.on('error', (error) => {
    logger.error({ error: error.message }, 'Parse worker error');
  });

  logger.info(
    { concurrency: fetcherConfig.parseWorkerConcurrency },
    'Parse worker started'
  );

  return worker;
}
```

**Acceptance criteria:**
- [ ] Crawl worker processes jobs from the crawl queue
- [ ] Browser and HTTP crawlers are selected based on job configuration
- [ ] Documents are stored in Storage service after crawling
- [ ] Parse jobs are automatically queued for new documents
- [ ] Parse worker extracts data based on content type
- [ ] Extracted records are stored in Storage service
- [ ] Job failures are properly logged and tracked
- [ ] Worker concurrency is configurable

---

### Step 8: Storage Client

The Storage Client provides a typed interface for communicating with the Storage service API.

Create `apps/fetcher/src/clients/index.ts`:

```typescript
export * from './storage.client.js';
```

Create `apps/fetcher/src/clients/storage.client.ts`:

```typescript
import { request } from 'undici';
import { createLogger } from '@civitas/utils';

const logger = createLogger('storage-client');

/**
 * Client for the Storage service API.
 */
export class StorageClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, ''); // Remove trailing slash
  }

  /**
   * Check if Storage service is healthy.
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await request(`${this.baseUrl}/health`);
      return response.statusCode === 200;
    } catch {
      return false;
    }
  }

  /**
   * Get sources that are due for crawling.
   */
  async getSourcesDueToCrawl(): Promise<SourceRecord[]> {
    const response = await this.get<{ data: SourceRecord[] }>('/api/sources/due-to-crawl');
    return response.data;
  }

  /**
   * Get a source by ID.
   */
  async getSource(sourceId: string): Promise<SourceRecord | null> {
    try {
      return await this.get<SourceRecord>(`/api/sources/${sourceId}`);
    } catch (error) {
      if ((error as Error).message.includes('404')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Create a new crawl job.
   */
  async createCrawlJob(data: CreateCrawlJobRequest): Promise<CrawlJobRecord> {
    return this.post<CrawlJobRecord>('/api/documents/crawl-jobs', data);
  }

  /**
   * Update a crawl job status.
   */
  async updateCrawlJob(jobId: string, data: UpdateCrawlJobRequest): Promise<void> {
    await this.patch(`/api/documents/crawl-jobs/${jobId}`, data);
  }

  /**
   * Store a raw document.
   */
  async storeRawDocument(data: StoreDocumentRequest): Promise<DocumentRecord> {
    return this.post<DocumentRecord>('/api/documents/raw', data);
  }

  /**
   * Get a raw document by ID.
   */
  async getRawDocument(documentId: string): Promise<DocumentRecord | null> {
    try {
      return await this.get<DocumentRecord>(`/api/documents/raw/${documentId}`);
    } catch (error) {
      if ((error as Error).message.includes('404')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Update document parse status.
   */
  async updateDocumentParseStatus(
    documentId: string, 
    data: UpdateParseStatusRequest
  ): Promise<void> {
    await this.patch(`/api/documents/raw/${documentId}/parse-status`, data);
  }

  /**
   * Store an extracted record.
   */
  async storeExtractedRecord(data: StoreExtractedRecordRequest): Promise<ExtractedRecordRecord> {
    return this.post<ExtractedRecordRecord>('/api/documents/extracted', data);
  }

  /**
   * Trigger ingestion for extracted records.
   */
  async triggerIngestion(data: TriggerIngestionRequest): Promise<IngestionResult> {
    return this.post<IngestionResult>('/api/ingest', data);
  }

  /**
   * Update source's last crawled timestamp.
   */
  async updateSourceLastCrawled(sourceId: string): Promise<void> {
    await this.patch(`/api/sources/${sourceId}`, {
      lastCrawledAt: new Date().toISOString(),
    });
  }

  // HTTP helper methods

  private async get<T>(path: string): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    
    logger.debug({ url }, 'GET request');
    
    const response = await request(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (response.statusCode >= 400) {
      const body = await response.body.text();
      throw new Error(`HTTP ${response.statusCode}: ${body}`);
    }

    return response.body.json() as Promise<T>;
  }

  private async post<T>(path: string, data: unknown): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    
    logger.debug({ url }, 'POST request');
    
    const response = await request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (response.statusCode >= 400) {
      const body = await response.body.text();
      throw new Error(`HTTP ${response.statusCode}: ${body}`);
    }

    return response.body.json() as Promise<T>;
  }

  private async patch(path: string, data: unknown): Promise<void> {
    const url = `${this.baseUrl}${path}`;
    
    logger.debug({ url }, 'PATCH request');
    
    const response = await request(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (response.statusCode >= 400) {
      const body = await response.body.text();
      throw new Error(`HTTP ${response.statusCode}: ${body}`);
    }
  }
}

// Type definitions for Storage API

export interface SourceRecord {
  id: string;
  regionId: string;
  name: string;
  description?: string;
  baseUrl: string;
  dataCategory: string;
  accessMethod: 'http' | 'browser' | 'api';
  crawlFrequency?: string;
  lastCrawledAt?: string;
  nextCrawlAt?: string;
  status: string;
  fetchConfig?: Record<string, unknown>;
}

export interface CrawlJobRecord {
  id: string;
  sourceId: string;
  status: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  urlCrawled?: string;
  pagesCrawled?: number;
  documentsFound?: number;
  documentsNew?: number;
  documentsUpdated?: number;
  bytesDownloaded?: number;
  errorType?: string;
  errorMessage?: string;
}

export interface CreateCrawlJobRequest {
  sourceId: string;
  urlCrawled?: string;
  searchParams?: Record<string, unknown>;
}

export interface UpdateCrawlJobRequest {
  status?: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  pagesCrawled?: number;
  documentsFound?: number;
  documentsNew?: number;
  documentsUpdated?: number;
  documentsUnchanged?: number;
  bytesDownloaded?: number;
  errorType?: string;
  errorMessage?: string;
}

export interface DocumentRecord {
  id: string;
  sourceId: string;
  crawlJobId?: string;
  url: string;
  urlHash: string;
  contentType?: string;
  contentHash: string;
  rawContent: string; // Base64 encoded
  contentSizeBytes?: number;
  extractedText?: string;
  parseStatus: string;
  parseError?: string;
  parsedAt?: string;
  fetchedAt: string;
}

export interface StoreDocumentRequest {
  sourceId: string;
  crawlJobId: string;
  url: string;
  urlHash: string;
  contentType: string | null;
  contentHash: string;
  rawContent: string; // Base64 encoded
  contentSizeBytes: number;
  fetchedAt: string;
}

export interface UpdateParseStatusRequest {
  parseStatus: string;
  parsedAt?: string;
  extractedText?: string;
  parseError?: string;
}

export interface ExtractedRecordRecord {
  id: string;
  rawDocumentId: string;
  sourceId: string;
  recordType: string;
  extractedData: Record<string, unknown>;
  extractionMethod?: string;
  locationInDocument?: Record<string, unknown>;
  extractionConfidence?: number;
  normalizationStatus: string;
}

export interface StoreExtractedRecordRequest {
  rawDocumentId: string;
  sourceId: string;
  recordType: string;
  extractedData: Record<string, unknown>;
  extractionMethod?: string;
  locationInDocument?: Record<string, unknown>;
  extractionConfidence?: number;
}

export interface TriggerIngestionRequest {
  extractedRecordIds: string[];
}

export interface IngestionResult {
  processed: number;
  created: number;
  updated: number;
  errors: string[];
}
```

**Acceptance criteria:**
- [ ] `StorageClient` connects to Storage service
- [ ] All CRUD operations work (sources, documents, crawl jobs, extracted records)
- [ ] HTTP errors are properly thrown with status and message
- [ ] Health check returns boolean
- [ ] Base64 encoding/decoding works for document content

---

### Step 9: Service Entry Point and Scheduler

Create `apps/fetcher/src/scheduler/index.ts`:

```typescript
export * from './crawl-scheduler.js';
```

Create `apps/fetcher/src/scheduler/crawl-scheduler.ts`:

```typescript
import { createLogger } from '@civitas/utils';
import { getQueue, QUEUE_NAMES } from '@civitas/queue';
import { StorageClient, SourceRecord } from '../clients/storage.client.js';
import { fetcherConfig } from '../config.js';
import { CrawlJobData } from '../workers/crawl.worker.js';

const logger = createLogger('crawl-scheduler');

/**
 * Scheduler that periodically checks for sources due for crawling
 * and queues crawl jobs.
 */
export class CrawlScheduler {
  private storageClient: StorageClient;
  private interval: NodeJS.Timeout | null = null;
  private isRunning = false;

  constructor() {
    this.storageClient = new StorageClient(fetcherConfig.storageServiceUrl);
  }

  /**
   * Start the scheduler.
   * @param intervalMs How often to check for due sources (default: 60 seconds)
   */
  start(intervalMs: number = 60000): void {
    if (this.interval) {
      logger.warn('Scheduler already running');
      return;
    }

    logger.info({ intervalMs }, 'Starting crawl scheduler');

    // Run immediately, then on interval
    this.checkAndSchedule();
    
    this.interval = setInterval(() => {
      this.checkAndSchedule();
    }, intervalMs);

    // Don't keep process alive just for scheduler
    this.interval.unref();
  }

  /**
   * Stop the scheduler.
   */
  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
      logger.info('Crawl scheduler stopped');
    }
  }

  /**
   * Check for sources due and queue crawl jobs.
   */
  async checkAndSchedule(): Promise<void> {
    if (this.isRunning) {
      logger.debug('Scheduler check already in progress, skipping');
      return;
    }

    this.isRunning = true;

    try {
      // Check if storage service is healthy
      const healthy = await this.storageClient.healthCheck();
      if (!healthy) {
        logger.warn('Storage service not healthy, skipping schedule check');
        return;
      }

      // Get sources due for crawling
      const sources = await this.storageClient.getSourcesDueToCrawl();
      
      if (sources.length === 0) {
        logger.debug('No sources due for crawling');
        return;
      }

      logger.info({ count: sources.length }, 'Found sources due for crawling');

      // Queue crawl jobs
      for (const source of sources) {
        await this.queueCrawlJob(source);
      }
    } catch (error) {
      logger.error(
        { error: (error as Error).message },
        'Error checking for sources to crawl'
      );
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Queue a crawl job for a source.
   */
  async queueCrawlJob(source: SourceRecord): Promise<void> {
    try {
      // Create crawl job record in storage
      const crawlJob = await this.storageClient.createCrawlJob({
        sourceId: source.id,
        urlCrawled: source.baseUrl,
      });

      // Build job data
      const jobData: CrawlJobData = {
        sourceId: source.id,
        crawlJobId: crawlJob.id,
        baseUrl: source.baseUrl,
        method: source.accessMethod === 'browser' ? 'browser' : 'http',
        extractionConfig: source.fetchConfig?.extraction as Record<string, unknown>,
      };

      // Add rate limit config if specified
      if (source.fetchConfig?.rateLimit) {
        const rl = source.fetchConfig.rateLimit as Record<string, number>;
        jobData.rateLimit = {
          requestsPerMinute: rl.requestsPerMinute ?? 30,
          burstSize: rl.burstSize,
        };
      }

      // Add browser options if specified
      if (source.accessMethod === 'browser' && source.fetchConfig?.browser) {
        const browser = source.fetchConfig.browser as Record<string, unknown>;
        jobData.browserOptions = {
          waitForSelector: browser.waitForSelector as string,
          waitForNetworkIdle: browser.waitForNetworkIdle as boolean,
          additionalWaitMs: browser.additionalWaitMs as number,
        };
      }

      // Add to queue
      const queue = getQueue(QUEUE_NAMES.CRAWL);
      await queue.add(`crawl-${source.id}`, jobData, {
        jobId: crawlJob.id, // Use crawl job ID as BullMQ job ID
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: 100, // Keep last 100 completed jobs
        removeOnFail: 100,
      });

      // Update source last crawled
      await this.storageClient.updateSourceLastCrawled(source.id);

      logger.info(
        { sourceId: source.id, crawlJobId: crawlJob.id, url: source.baseUrl },
        'Queued crawl job'
      );
    } catch (error) {
      logger.error(
        { sourceId: source.id, error: (error as Error).message },
        'Failed to queue crawl job'
      );
    }
  }

  /**
   * Manually trigger a crawl for a specific source.
   */
  async triggerCrawl(sourceId: string): Promise<string | null> {
    const source = await this.storageClient.getSource(sourceId);
    
    if (!source) {
      logger.warn({ sourceId }, 'Source not found');
      return null;
    }

    await this.queueCrawlJob(source);
    return sourceId;
  }
}

// Singleton instance
let schedulerInstance: CrawlScheduler | null = null;

export function getScheduler(): CrawlScheduler {
  if (!schedulerInstance) {
    schedulerInstance = new CrawlScheduler();
  }
  return schedulerInstance;
}
```

Create `apps/fetcher/src/index.ts`:

```typescript
import { createLogger } from '@civitas/utils';
import { initRedis, closeRedis } from '@civitas/queue';
import { createCrawlWorker } from './workers/crawl.worker.js';
import { createParseWorker } from './workers/parse.worker.js';
import { getScheduler } from './scheduler/crawl-scheduler.js';
import { resetRateLimiter } from './rate-limiter/limiter.js';
import { StorageClient } from './clients/storage.client.js';
import { fetcherConfig } from './config.js';

const logger = createLogger('fetcher');

async function main(): Promise<void> {
  logger.info('Starting Fetcher service');

  // Initialize Redis connection
  await initRedis();
  logger.info('Redis connection established');

  // Wait for Storage service to be available
  await waitForStorage();

  // Start workers
  const crawlWorker = createCrawlWorker();
  const parseWorker = createParseWorker();
  
  logger.info('Workers started');

  // Start scheduler
  const scheduler = getScheduler();
  scheduler.start(60000); // Check every minute
  
  logger.info('Scheduler started');

  // Handle shutdown
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Received shutdown signal');

    // Stop scheduler
    scheduler.stop();

    // Close workers gracefully
    await Promise.all([
      crawlWorker.close(),
      parseWorker.close(),
    ]);

    // Reset rate limiter
    resetRateLimiter();

    // Close Redis
    await closeRedis();

    logger.info('Fetcher service stopped');
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Keep process alive
  logger.info('Fetcher service running');
}

async function waitForStorage(maxAttempts: number = 30): Promise<void> {
  const client = new StorageClient(fetcherConfig.storageServiceUrl);
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const healthy = await client.healthCheck();
    
    if (healthy) {
      logger.info('Storage service is healthy');
      return;
    }

    logger.warn(
      { attempt, maxAttempts },
      'Storage service not ready, waiting...'
    );

    await new Promise(resolve => setTimeout(resolve, 2000));
  }

  throw new Error('Storage service did not become healthy');
}

// Run
main().catch((error) => {
  logger.error({ error: error.message }, 'Fatal error');
  process.exit(1);
});
```

**Acceptance criteria:**
- [ ] Service starts and connects to Redis
- [ ] Service waits for Storage service to be healthy
- [ ] Scheduler periodically checks for sources due to crawl
- [ ] Crawl jobs are queued with proper configuration
- [ ] Manual crawl trigger works via `triggerCrawl`
- [ ] Graceful shutdown closes workers and connections
- [ ] Process stays alive while workers are running

---

### Step 10: Dockerfile

Create `apps/fetcher/Dockerfile`:

```dockerfile
# Build stage
FROM node:20-slim AS builder

# Install pnpm
RUN corepack enable && corepack prepare pnpm@8 --activate

WORKDIR /app

# Copy workspace configuration
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./
COPY tsconfig.base.json ./

# Copy package files for all packages
COPY packages/types/package.json packages/types/
COPY packages/config/package.json packages/config/
COPY packages/utils/package.json packages/utils/
COPY packages/queue/package.json packages/queue/
COPY packages/db/package.json packages/db/
COPY apps/fetcher/package.json apps/fetcher/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source code
COPY packages/ packages/
COPY apps/fetcher/ apps/fetcher/

# Build all packages
RUN pnpm turbo build --filter=@civitas/fetcher

# Production stage
FROM node:20-slim AS runner

# Install pnpm
RUN corepack enable && corepack prepare pnpm@8 --activate

# Install Playwright dependencies
RUN apt-get update && apt-get install -y \
    libnss3 \
    libnspr4 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libpango-1.0-0 \
    libpangocairo-1.0-0 \
    libcairo2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy built application
COPY --from=builder /app/package.json /app/pnpm-workspace.yaml /app/pnpm-lock.yaml ./
COPY --from=builder /app/packages/types/package.json /app/packages/types/dist ./packages/types/
COPY --from=builder /app/packages/config/package.json /app/packages/config/dist ./packages/config/
COPY --from=builder /app/packages/utils/package.json /app/packages/utils/dist ./packages/utils/
COPY --from=builder /app/packages/queue/package.json /app/packages/queue/dist ./packages/queue/
COPY --from=builder /app/apps/fetcher/package.json /app/apps/fetcher/dist ./apps/fetcher/

# Install production dependencies only
RUN pnpm install --prod --frozen-lockfile

# Install Playwright browsers
RUN npx playwright install chromium

# Set environment
ENV NODE_ENV=production

# Run as non-root user
RUN useradd -m appuser
USER appuser

# Start the service
CMD ["node", "apps/fetcher/dist/index.js"]
```

Add to `docker-compose.yml` (in the root):

```yaml
  fetcher:
    build:
      context: .
      dockerfile: apps/fetcher/Dockerfile
    depends_on:
      storage:
        condition: service_healthy
      redis:
        condition: service_healthy
    environment:
      - NODE_ENV=production
      - REDIS_URL=redis://redis:6379
      - STORAGE_SERVICE_URL=http://storage:3001
      - BROWSER_HEADLESS=true
      - CRAWL_WORKER_CONCURRENCY=3
      - PARSE_WORKER_CONCURRENCY=5
    restart: unless-stopped
    networks:
      - civitas-network
```

**Acceptance criteria:**
- [ ] Dockerfile builds successfully
- [ ] Container starts and connects to Redis and Storage
- [ ] Playwright browsers are installed in container
- [ ] Container runs as non-root user
- [ ] Environment variables are properly configured

---

### Step 11: Tests

Create `apps/fetcher/src/__tests__/crawlers/http.crawler.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HttpCrawler } from '../../crawlers/http.crawler.js';
import { resetRateLimiter } from '../../rate-limiter/limiter.js';

// Mock undici
vi.mock('undici', () => ({
  request: vi.fn(),
}));

import { request } from 'undici';
const mockRequest = vi.mocked(request);

describe('HttpCrawler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimiter();
  });

  afterEach(() => {
    resetRateLimiter();
  });

  it('should fetch a URL successfully', async () => {
    const mockResponse = {
      statusCode: 200,
      headers: {
        'content-type': 'text/html',
      },
      body: {
        [Symbol.asyncIterator]: async function* () {
          yield Buffer.from('<html><body>Test</body></html>');
        },
      },
    };

    mockRequest.mockResolvedValue(mockResponse as any);

    const crawler = new HttpCrawler({
      sourceId: 'test-source',
      baseUrl: 'https://example.com',
    });

    const result = await crawler.crawl();

    expect(result.success).toBe(true);
    expect(result.documents.length).toBe(1);
    expect(result.documents[0].statusCode).toBe(200);
    expect(result.documents[0].content.toString()).toContain('Test');
  });

  it('should handle HTTP errors', async () => {
    const mockResponse = {
      statusCode: 404,
      headers: {},
      body: {
        [Symbol.asyncIterator]: async function* () {
          yield Buffer.from('Not Found');
        },
      },
    };

    mockRequest.mockResolvedValue(mockResponse as any);

    const crawler = new HttpCrawler({
      sourceId: 'test-source',
      baseUrl: 'https://example.com/notfound',
      maxRetries: 0,
    });

    const result = await crawler.crawl();

    expect(result.success).toBe(false);
    expect(result.errors.length).toBe(1);
    expect(result.errors[0].errorType).toContain('404');
  });

  it('should retry on transient errors', async () => {
    const mockErrorResponse = {
      statusCode: 503,
      headers: {},
      body: {
        [Symbol.asyncIterator]: async function* () {
          yield Buffer.from('Service Unavailable');
        },
      },
    };

    const mockSuccessResponse = {
      statusCode: 200,
      headers: { 'content-type': 'text/html' },
      body: {
        [Symbol.asyncIterator]: async function* () {
          yield Buffer.from('<html>Success</html>');
        },
      },
    };

    mockRequest
      .mockResolvedValueOnce(mockErrorResponse as any)
      .mockResolvedValueOnce(mockSuccessResponse as any);

    const crawler = new HttpCrawler({
      sourceId: 'test-source',
      baseUrl: 'https://example.com',
      maxRetries: 2,
      retryDelayMs: 10, // Fast retries for tests
    });

    const result = await crawler.crawl();

    expect(result.success).toBe(true);
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('should compute content hash correctly', async () => {
    const content = '<html><body>Test Content</body></html>';
    const mockResponse = {
      statusCode: 200,
      headers: { 'content-type': 'text/html' },
      body: {
        [Symbol.asyncIterator]: async function* () {
          yield Buffer.from(content);
        },
      },
    };

    mockRequest.mockResolvedValue(mockResponse as any);

    const crawler = new HttpCrawler({
      sourceId: 'test-source',
      baseUrl: 'https://example.com',
    });

    const result = await crawler.crawl();

    expect(result.documents[0].contentHash).toHaveLength(64); // SHA-256 hex
    expect(result.documents[0].urlHash).toHaveLength(64);
  });
});
```

Create `apps/fetcher/src/__tests__/extractors/table.extractor.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { TableExtractor } from '../../extractors/table.extractor.js';

describe('TableExtractor', () => {
  const extractor = new TableExtractor();

  it('should extract data from a simple table', async () => {
    const html = `
      <html>
        <body>
          <table id="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Amount</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>John Doe</td>
                <td>$1,500.00</td>
                <td>01/15/2024</td>
              </tr>
              <tr>
                <td>Jane Smith</td>
                <td>$2,300.50</td>
                <td>02/20/2024</td>
              </tr>
            </tbody>
          </table>
        </body>
      </html>
    `;

    const result = await extractor.extract(html, {
      recordType: 'contribution',
      tableSelector: '#data-table',
      headerRow: 0,
      fields: [
        { name: 'donor_name', column: 0, type: 'text' },
        { name: 'amount', column: 1, type: 'currency' },
        { name: 'date', column: 2, type: 'date' },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.records.length).toBe(2);
    
    expect(result.records[0].data.donor_name).toBe('John Doe');
    expect(result.records[0].data.amount).toBe(1500.00);
    expect(result.records[0].data.date).toBe('2024-01-15');
    
    expect(result.records[1].data.donor_name).toBe('Jane Smith');
    expect(result.records[1].data.amount).toBe(2300.50);
  });

  it('should match columns by header text', async () => {
    const html = `
      <table class="contracts">
        <tr>
          <th>Vendor Name</th>
          <th>Contract Value</th>
          <th>Start Date</th>
        </tr>
        <tr>
          <td>ACME Corp</td>
          <td>$50,000</td>
          <td>March 1, 2024</td>
        </tr>
      </table>
    `;

    const result = await extractor.extract(html, {
      recordType: 'contract',
      tableSelector: '.contracts',
      headerRow: 0,
      fields: [
        { name: 'vendor', headerText: 'Vendor Name', type: 'text' },
        { name: 'value', headerText: 'Contract Value', type: 'currency' },
        { name: 'start', headerText: 'Start Date', type: 'date' },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.records.length).toBe(1);
    expect(result.records[0].data.vendor).toBe('ACME Corp');
    expect(result.records[0].data.value).toBe(50000);
    expect(result.records[0].data.start).toBe('2024-03-01');
  });

  it('should handle missing table gracefully', async () => {
    const html = '<html><body><p>No table here</p></body></html>';

    const result = await extractor.extract(html, {
      recordType: 'test',
      tableSelector: '#nonexistent',
      fields: [],
    });

    expect(result.success).toBe(false);
    expect(result.errors.length).toBe(1);
    expect(result.errors[0].message).toContain('not found');
  });

  it('should extract URLs from links', async () => {
    const html = `
      <table id="docs">
        <tr><th>Document</th></tr>
        <tr><td><a href="/docs/report.pdf">Annual Report</a></td></tr>
      </table>
    `;

    const result = await extractor.extract(html, {
      recordType: 'document',
      tableSelector: '#docs',
      headerRow: 0,
      baseUrl: 'https://city.gov',
      fields: [
        { 
          name: 'url', 
          column: 0, 
          type: 'url', 
          attribute: 'href' 
        },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.records[0].data.url).toBe('https://city.gov/docs/report.pdf');
  });
});
```

Create `apps/fetcher/src/__tests__/extractors/csv.extractor.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { CsvExtractor } from '../../extractors/csv.extractor.js';

describe('CsvExtractor', () => {
  const extractor = new CsvExtractor();

  it('should extract data from CSV with headers', async () => {
    const csv = `Name,Amount,Date,Occupation
John Doe,"$1,500.00",01/15/2024,Engineer
Jane Smith,"$2,300.50",02/20/2024,Lawyer`;

    const result = await extractor.extract(csv, {
      recordType: 'contribution',
      hasHeader: true,
      fields: [
        { name: 'donor_name', header: 'Name', type: 'text' },
        { name: 'amount', header: 'Amount', type: 'currency' },
        { name: 'date', header: 'Date', type: 'date' },
        { name: 'occupation', header: 'Occupation', type: 'text' },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.records.length).toBe(2);
    
    expect(result.records[0].data.donor_name).toBe('John Doe');
    expect(result.records[0].data.amount).toBe(1500.00);
    expect(result.records[0].data.date).toBe('2024-01-15');
    expect(result.records[0].data.occupation).toBe('Engineer');
  });

  it('should extract data from CSV by column index', async () => {
    const csv = `A,B,C
1,2,3
4,5,6`;

    const result = await extractor.extract(csv, {
      recordType: 'test',
      hasHeader: true,
      fields: [
        { name: 'first', column: 0, type: 'integer' },
        { name: 'second', column: 1, type: 'integer' },
        { name: 'third', column: 2, type: 'integer' },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.records[0].data).toEqual({ first: 1, second: 2, third: 3 });
    expect(result.records[1].data).toEqual({ first: 4, second: 5, third: 6 });
  });

  it('should handle CSV without headers', async () => {
    const csv = `John,100
Jane,200`;

    const result = await extractor.extract(csv, {
      recordType: 'test',
      hasHeader: false,
      fields: [
        { name: 'name', column: 0, type: 'text' },
        { name: 'value', column: 1, type: 'integer' },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.records.length).toBe(2);
    expect(result.records[0].data.name).toBe('John');
  });

  it('should skip rows when configured', async () => {
    const csv = `Report Title
Generated: 2024-01-01
Name,Value
John,100
Jane,200`;

    const result = await extractor.extract(csv, {
      recordType: 'test',
      hasHeader: true,
      skipRows: 2, // Skip the title and date rows before header
      fields: [
        { name: 'name', column: 0, type: 'text' },
        { name: 'value', column: 1, type: 'integer' },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.records.length).toBe(2);
  });
});
```

Create `apps/fetcher/src/__tests__/extractors/pdf.extractor.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { PdfExtractor } from '../../extractors/pdf.extractor.js';

// Mock pdf-parse
vi.mock('pdf-parse', () => ({
  default: vi.fn(),
}));

import pdfParse from 'pdf-parse';
const mockPdfParse = vi.mocked(pdfParse);

describe('PdfExtractor', () => {
  const extractor = new PdfExtractor();

  it('should extract text from PDF', async () => {
    mockPdfParse.mockResolvedValue({
      numpages: 1,
      text: 'This is sample PDF text content.',
      info: { Title: 'Test Document' },
    } as any);

    const result = await extractor.extract(Buffer.from('fake pdf'), {
      recordType: 'document',
    });

    expect(result.success).toBe(true);
    expect(result.records.length).toBe(1);
    expect(result.extractedText).toContain('sample PDF text');
    expect(result.metadata?.pages).toBe(1);
  });

  it('should extract data using regex patterns', async () => {
    mockPdfParse.mockResolvedValue({
      numpages: 2,
      text: `
        Campaign Finance Report
        Candidate: John Smith
        Total Contributions: $125,500.00
        Filing Date: March 15, 2024
        Committee ID: C00123456
      `,
      info: {},
    } as any);

    const result = await extractor.extract(Buffer.from('fake pdf'), {
      recordType: 'campaign_report',
      patterns: [
        { name: 'candidate', pattern: 'Candidate:\\s*(.+)', type: 'text' },
        { name: 'total', pattern: 'Total Contributions:\\s*([\\$\\d,\\.]+)', type: 'currency' },
        { name: 'filing_date', pattern: 'Filing Date:\\s*(.+)', type: 'date' },
        { name: 'committee_id', pattern: 'Committee ID:\\s*(C\\d+)', type: 'text' },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.records.length).toBe(1);
    expect(result.records[0].data.candidate).toBe('John Smith');
    expect(result.records[0].data.total).toBe(125500.00);
    expect(result.records[0].data.committee_id).toBe('C00123456');
  });

  it('should handle PDF parsing errors', async () => {
    mockPdfParse.mockRejectedValue(new Error('Invalid PDF'));

    const result = await extractor.extract(Buffer.from('not a pdf'), {
      recordType: 'document',
    });

    expect(result.success).toBe(false);
    expect(result.errors.length).toBe(1);
    expect(result.errors[0].message).toContain('Invalid PDF');
  });
});
```

Create `apps/fetcher/src/__tests__/integration/fetch-flow.test.ts`:

```typescript
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';

// This is an integration test skeleton
// In a real scenario, this would use Docker containers or test fixtures

describe('Fetch Flow Integration', () => {
  // These tests require running services (Storage, Redis)
  // Skip in CI unless explicitly enabled
  const runIntegration = process.env.RUN_INTEGRATION_TESTS === 'true';

  it.skipIf(!runIntegration)('should complete full fetch -> parse -> store flow', async () => {
    // This test would:
    // 1. Create a test source in Storage
    // 2. Queue a crawl job
    // 3. Mock the target URL response
    // 4. Verify document was stored
    // 5. Verify extraction was triggered
    // 6. Verify extracted records were stored
    expect(true).toBe(true); // Placeholder
  });

  it.skipIf(!runIntegration)('should handle rate limiting correctly', async () => {
    // This test would verify rate limiting works
    expect(true).toBe(true); // Placeholder
  });

  it.skipIf(!runIntegration)('should retry failed crawls', async () => {
    // This test would verify retry logic
    expect(true).toBe(true); // Placeholder
  });
});
```

Add test utilities in `apps/fetcher/src/__tests__/fixtures/index.ts`:

```typescript
/**
 * Test fixtures and utilities.
 */

export const sampleHtmlTable = `
<!DOCTYPE html>
<html>
<head><title>Campaign Contributions</title></head>
<body>
  <h1>2024 Campaign Contributions</h1>
  <table id="contributions">
    <thead>
      <tr>
        <th>Contributor</th>
        <th>Amount</th>
        <th>Date</th>
        <th>Employer</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>John A. Smith</td>
        <td>$1,000.00</td>
        <td>01/15/2024</td>
        <td>Tech Corp Inc.</td>
      </tr>
      <tr>
        <td>Jane B. Doe</td>
        <td>$2,500.00</td>
        <td>02/20/2024</td>
        <td>Law Firm LLC</td>
      </tr>
      <tr>
        <td>Robert C. Johnson</td>
        <td>$500.00</td>
        <td>03/10/2024</td>
        <td>Self-Employed</td>
      </tr>
    </tbody>
  </table>
</body>
</html>
`;

export const sampleCsv = `Contributor Name,Contribution Amount,Contribution Date,Employer,Occupation
"Smith, John A.","$1,000.00",01/15/2024,Tech Corp Inc.,Software Engineer
"Doe, Jane B.","$2,500.00",02/20/2024,Law Firm LLC,Attorney
"Johnson, Robert C.","$500.00",03/10/2024,Self-Employed,Consultant
`;

export const sampleJson = {
  status: 'success',
  data: {
    contributions: [
      {
        donor: { name: 'John A. Smith', employer: 'Tech Corp Inc.' },
        amount: 1000.00,
        date: '2024-01-15',
      },
      {
        donor: { name: 'Jane B. Doe', employer: 'Law Firm LLC' },
        amount: 2500.00,
        date: '2024-02-20',
      },
    ],
  },
};

export function createMockResponse(
  content: string | Buffer,
  statusCode = 200,
  contentType = 'text/html'
) {
  const buffer = typeof content === 'string' ? Buffer.from(content) : content;
  
  return {
    statusCode,
    headers: {
      'content-type': contentType,
    },
    body: {
      [Symbol.asyncIterator]: async function* () {
        yield buffer;
      },
    },
  };
}
```

**Acceptance criteria:**
- [ ] Unit tests cover crawlers with mocked HTTP responses
- [ ] Extractor tests verify data parsing (tables, CSV, PDF patterns)
- [ ] Tests verify date, currency, and number parsing
- [ ] Integration test skeleton exists for full flow testing
- [ ] `pnpm --filter @civitas/fetcher test` passes
- [ ] Test coverage > 60%

---

## Completion Criteria

Before marking this phase complete, verify:

### Build & Lint
- [ ] `pnpm --filter @civitas/fetcher build` succeeds
- [ ] `pnpm --filter @civitas/fetcher lint` passes
- [ ] No TypeScript errors

### Tests
- [ ] `pnpm --filter @civitas/fetcher test` passes
- [ ] Unit tests cover crawlers and extractors
- [ ] Test coverage meets minimum threshold (60%)

### Runtime
- [ ] Service starts without errors: `pnpm --filter @civitas/fetcher dev`
- [ ] Connects to Redis successfully
- [ ] Waits for Storage service to be healthy
- [ ] Workers process jobs from queues

### Docker
- [ ] `docker build -f apps/fetcher/Dockerfile -t civitas-fetcher .` succeeds
- [ ] Container starts and connects to services
- [ ] Playwright can run in container

### Manual Verification

Test the complete flow:

```bash
# 1. Start infrastructure
docker compose up -d postgres redis

# 2. Start Storage service
pnpm --filter @civitas/storage dev

# 3. Create a test source
curl -X POST http://localhost:3001/api/sources \
  -H "Content-Type: application/json" \
  -d '{
    "regionId": "<region-id>",
    "name": "Test Source",
    "baseUrl": "https://httpbin.org/html",
    "dataCategory": "test",
    "accessMethod": "http"
  }'

# 4. Start Fetcher service
pnpm --filter @civitas/fetcher dev

# 5. Verify in Redis that jobs are being processed
redis-cli KEYS "*"

# 6. Check Storage for stored documents
curl http://localhost:3001/api/documents/raw
```

---

## Handoff to Next Phase

### What This Phase Delivers
- Complete fetcher service with HTTP and browser crawlers
- Extractors for HTML tables, PDFs, CSV, and JSON
- BullMQ workers for crawl and parse jobs
- Scheduler for automatic crawling of due sources
- Storage client for API communication
- Rate limiting per source/domain
- Docker container ready for deployment

### What Phase 3 (Discovery) Needs
The Discovery service will use Fetcher to:
1. Test new source configurations
2. Validate extraction selectors
3. Detect platform types (CivicPlus, Granicus, etc.)

### Dependencies for Phase 3
- Fetcher service must be running
- Source configuration schema needs to be defined
- Platform detection patterns need to be developed

### Recommended Next Steps
1. Start Phase 3 (Discovery Service)
2. Define source configuration YAML schema
3. Create platform template system
4. Build configuration validation and testing tools
