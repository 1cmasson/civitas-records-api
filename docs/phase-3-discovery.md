# Phase 3: Discovery Service

## Overview

This phase implements the Discovery Service (`apps/discovery`), which is responsible for managing source configurations, platform templates, and auto-discovery tools. It provides a configuration-driven approach to defining how data sources should be crawled and extracted, with reusable templates for common government platforms like CivicPlus, Granicus, OpenGov, and Tyler.

**Estimated effort:** 6-8 hours  
**Prerequisites:** Phase 0 (Foundation), Phase 1 (Storage), and Phase 2 (Fetcher) must be complete

---

## Prerequisites Checklist

Before starting this phase, verify:

- [ ] Docker containers are running (`docker compose ps` shows healthy)
- [ ] Database migrations have been applied (`pnpm db:migrate`)
- [ ] Storage service builds and runs (`pnpm --filter @civitas/storage dev`)
- [ ] Storage API is accessible (`curl http://localhost:3001/health`)
- [ ] Fetcher service builds and runs (`pnpm --filter @civitas/fetcher dev`)
- [ ] Redis is accessible on port 6379
- [ ] All Phase 0, 1, and 2 packages build successfully (`pnpm build`)

---

## Scope

### In Scope
- Discovery service application structure
- Zod schemas for source and region configuration validation
- YAML-based source configuration system
- Region hierarchy (country → state → county → city)
- Platform templates for CivicPlus, Granicus, OpenGov, and Tyler
- Template inheritance and override mechanism
- Auto-discovery tools (platform detector, path finder, content prober)
- Configuration validator against schemas
- Source tester that triggers test crawls via Fetcher (BullMQ)
- Fastify API for configuration management
- CRUD endpoints for sources and regions
- Platform detection endpoint
- Sample configurations for Florida and Miami
- Unit tests for schemas, loaders, and detectors
- Integration tests for API endpoints

### Out of Scope
- Web UI for configuration management (future phase)
- Advanced site crawling for endpoint discovery
- Machine learning-based platform detection
- Automatic configuration generation
- Entity resolution (Phase 4)
- Anomaly detection (Phase 5)
- Production deployment configuration (Phase 6)

---

## Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Runtime | Node.js 20.x | JavaScript runtime |
| Language | TypeScript 5.x | Type-safe development |
| API Framework | Fastify | HTTP API server |
| Validation | Zod | Schema validation for configs |
| YAML Parser | yaml | Parse YAML configuration files |
| HTTP Client | undici | HTTP requests for discovery |
| Queue | BullMQ | Trigger test crawls via Fetcher |
| Logging | Pino (via @civitas/utils) | Structured logging |
| Testing | Vitest | Unit and integration tests |

---

## Project Structure

After completing this phase:

```
apps/discovery/
├── Dockerfile
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── src/
    ├── index.ts                        # Service entry point
    ├── config.ts                       # Discovery-specific configuration
    ├── config/
    │   ├── index.ts                    # Config exports
    │   ├── schemas/                    # Zod validation schemas
    │   │   ├── index.ts
    │   │   ├── source.schema.ts        # Source configuration schema
    │   │   ├── region.schema.ts        # Region hierarchy schema
    │   │   ├── extraction.schema.ts    # Extraction rules schema
    │   │   └── platform.schema.ts      # Platform template schema
    │   ├── loader.ts                   # YAML config loader
    │   ├── regions/                    # Region YAML configurations
    │   │   └── us/
    │   │       ├── _us.yaml            # US country config
    │   │       └── florida/
    │   │           ├── _state.yaml     # Florida state config
    │   │           └── miami.yaml      # Miami city config
    │   └── platforms/                  # Platform templates
    │       ├── index.ts
    │       ├── civicplus.template.yaml
    │       ├── granicus.template.yaml
    │       ├── opengov.template.yaml
    │       └── tyler.template.yaml
    ├── finders/                        # Auto-discovery tools
    │   ├── index.ts
    │   ├── platform-detector.ts        # Detect platform from HTML
    │   ├── path-finder.ts              # Find common data paths
    │   └── content-prober.ts           # Verify content at paths
    ├── validators/                     # Configuration validation
    │   ├── index.ts
    │   ├── config-validator.ts         # Validate configs against schema
    │   └── source-tester.ts            # Test source via Fetcher
    ├── api/                            # Fastify API
    │   ├── server.ts                   # Server setup
    │   └── routes/
    │       ├── index.ts
    │       ├── health.routes.ts        # Health check
    │       ├── regions.routes.ts       # Region CRUD
    │       ├── sources.routes.ts       # Source CRUD
    │       ├── validate.routes.ts      # Config validation
    │       └── discover.routes.ts      # Platform detection
    ├── clients/                        # External service clients
    │   ├── index.ts
    │   └── storage.client.ts           # Storage API client
    └── __tests__/
        ├── schemas/
        │   ├── source.schema.test.ts
        │   └── region.schema.test.ts
        ├── config/
        │   └── loader.test.ts
        ├── finders/
        │   ├── platform-detector.test.ts
        │   └── path-finder.test.ts
        ├── validators/
        │   └── config-validator.test.ts
        └── integration/
            └── api.test.ts
```

---

## Implementation Steps

### Step 1: Create Discovery App Package

Create `apps/discovery/package.json`:

```json
{
  "name": "@civitas/discovery",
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
    "test:unit": "vitest run --dir src/__tests__/schemas src/__tests__/config src/__tests__/finders src/__tests__/validators",
    "test:integration": "vitest run --dir src/__tests__/integration",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@civitas/config": "workspace:*",
    "@civitas/queue": "workspace:*",
    "@civitas/types": "workspace:*",
    "@civitas/utils": "workspace:*",
    "@fastify/cors": "^9.0.0",
    "bullmq": "^5.1.0",
    "fastify": "^4.25.0",
    "glob": "^10.3.0",
    "undici": "^6.6.0",
    "yaml": "^2.3.0",
    "zod": "^3.22.0"
  },
  "devDependencies": {
    "@types/node": "^20.10.0",
    "tsx": "^4.7.0",
    "typescript": "^5.3.0",
    "vitest": "^1.0.0"
  }
}
```

Create `apps/discovery/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "resolveJsonModule": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "**/*.test.ts"]
}
```

Create `apps/discovery/vitest.config.ts`:

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 10000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['**/*.test.ts', '**/index.ts'],
    },
  },
});
```

Create `apps/discovery/src/config.ts`:

```typescript
// apps/discovery/src/config.ts

import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3002),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('info'),
  
  // Storage service
  STORAGE_API_URL: z.string().default('http://localhost:3001'),
  
  // Redis for BullMQ
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
  
  // Config paths
  CONFIG_BASE_PATH: z.string().default('./src/config'),
});

export type Env = z.infer<typeof envSchema>;

export const env = envSchema.parse(process.env);

export const config = {
  env: env.NODE_ENV,
  server: {
    port: env.PORT,
    host: env.HOST,
  },
  logging: {
    level: env.LOG_LEVEL,
  },
  storage: {
    apiUrl: env.STORAGE_API_URL,
  },
  redis: {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
  },
  paths: {
    configBase: env.CONFIG_BASE_PATH,
    regions: `${env.CONFIG_BASE_PATH}/regions`,
    platforms: `${env.CONFIG_BASE_PATH}/platforms`,
  },
} as const;
```

**Acceptance criteria:**
- [ ] `pnpm install` in monorepo root succeeds
- [ ] `pnpm --filter @civitas/discovery build` compiles without errors
- [ ] Config loads environment variables correctly

---

### Step 2: Zod Schemas for Configuration

Create `apps/discovery/src/config/schemas/index.ts`:

```typescript
// apps/discovery/src/config/schemas/index.ts

export * from './source.schema.js';
export * from './region.schema.js';
export * from './extraction.schema.js';
export * from './platform.schema.js';
```

Create `apps/discovery/src/config/schemas/extraction.schema.ts`:

```typescript
// apps/discovery/src/config/schemas/extraction.schema.ts

import { z } from 'zod';

// Field types for extraction
export const fieldTypeSchema = z.enum([
  'text',
  'currency',
  'date',
  'integer',
  'float',
  'url',
  'email',
  'phone',
  'boolean',
]);

export type FieldType = z.infer<typeof fieldTypeSchema>;

// Individual field extraction config
export const fieldSchema = z.object({
  name: z.string().min(1),
  selector: z.string().min(1),
  type: fieldTypeSchema.default('text'),
  attribute: z.string().optional(), // e.g., 'href' for links
  format: z.string().optional(), // e.g., date format 'MM/DD/YYYY'
  required: z.boolean().default(false),
  transform: z.enum(['trim', 'lowercase', 'uppercase', 'normalize']).optional(),
});

export type FieldConfig = z.infer<typeof fieldSchema>;

// Pagination configuration
export const paginationSchema = z.object({
  type: z.enum(['click', 'url', 'scroll', 'none']).default('none'),
  next_button: z.string().optional(), // Selector for next button
  url_pattern: z.string().optional(), // URL pattern with {page} placeholder
  max_pages: z.number().int().positive().default(100),
  delay_ms: z.number().int().nonnegative().default(1000),
});

export type PaginationConfig = z.infer<typeof paginationSchema>;

// Table extraction
export const tableExtractionSchema = z.object({
  type: z.literal('table'),
  table_selector: z.string().min(1),
  row_selector: z.string().default('tbody tr'),
  fields: z.array(fieldSchema).min(1),
  pagination: paginationSchema.optional(),
  skip_header_rows: z.number().int().nonnegative().default(0),
});

// Document list extraction
export const documentListExtractionSchema = z.object({
  type: z.literal('document_list'),
  container_selector: z.string().min(1),
  link_selector: z.string().min(1),
  title_selector: z.string().optional(),
  date_extraction: z.object({
    method: z.enum(['selector', 'regex', 'filename']),
    selector: z.string().optional(),
    pattern: z.string().optional(),
  }).optional(),
  document_type: z.enum(['pdf', 'html', 'csv', 'json']).optional(),
});

// Search form extraction
export const searchFormExtractionSchema = z.object({
  type: z.literal('search_form'),
  form: z.object({
    selectors: z.object({
      form: z.string().min(1),
      submit: z.string().min(1),
      results: z.string().min(1),
    }),
    search_fields: z.array(z.object({
      name: z.string().min(1),
      selector: z.string().min(1),
      iterate_values: z.string().optional(), // e.g., "${cities}"
      default_value: z.string().optional(),
    })),
  }),
  result_extraction: z.object({
    row_selector: z.string().min(1),
    fields: z.array(fieldSchema).min(1),
    pagination: paginationSchema.optional(),
  }),
});

// Calendar extraction
export const calendarExtractionSchema = z.object({
  type: z.literal('calendar'),
  calendar_selector: z.string().min(1),
  event_selector: z.string().min(1),
  fields: z.array(fieldSchema).min(1),
  date_range: z.object({
    start: z.string().optional(), // Relative like "-1y" or absolute
    end: z.string().optional(),
  }).optional(),
});

// JSON API extraction
export const jsonExtractionSchema = z.object({
  type: z.literal('json'),
  data_path: z.string().optional(), // JSONPath to data array
  fields: z.array(z.object({
    name: z.string().min(1),
    path: z.string().min(1), // JSONPath to field
    type: fieldTypeSchema.default('text'),
  })).min(1),
  pagination: z.object({
    type: z.enum(['offset', 'cursor', 'page']),
    param_name: z.string(),
    limit: z.number().int().positive().default(100),
  }).optional(),
});

// Union of all extraction types
export const extractionSchema = z.discriminatedUnion('type', [
  tableExtractionSchema,
  documentListExtractionSchema,
  searchFormExtractionSchema,
  calendarExtractionSchema,
  jsonExtractionSchema,
]);

export type ExtractionConfig = z.infer<typeof extractionSchema>;
export type TableExtraction = z.infer<typeof tableExtractionSchema>;
export type DocumentListExtraction = z.infer<typeof documentListExtractionSchema>;
export type SearchFormExtraction = z.infer<typeof searchFormExtractionSchema>;
export type CalendarExtraction = z.infer<typeof calendarExtractionSchema>;
export type JsonExtraction = z.infer<typeof jsonExtractionSchema>;
```

Create `apps/discovery/src/config/schemas/source.schema.ts`:

```typescript
// apps/discovery/src/config/schemas/source.schema.ts

import { z } from 'zod';
import { extractionSchema } from './extraction.schema.js';

// Data categories
export const dataCategorySchema = z.enum([
  'elections',
  'contributions',
  'budget',
  'contracts',
  'meetings',
  'employment',
  'lobbying',
  'permits',
  'property',
  'other',
]);

export type DataCategory = z.infer<typeof dataCategorySchema>;

// Access methods
export const accessMethodSchema = z.enum(['http', 'browser', 'api']);

export type AccessMethod = z.infer<typeof accessMethodSchema>;

// Rate limit configuration
export const rateLimitSchema = z.object({
  requests: z.number().int().positive().default(10),
  per_seconds: z.number().int().positive().default(60),
});

export type RateLimitConfig = z.infer<typeof rateLimitSchema>;

// Access configuration
export const accessSchema = z.object({
  base_url: z.string().url(),
  method: accessMethodSchema.default('http'),
  headers: z.record(z.string()).optional(),
  auth: z.object({
    type: z.enum(['none', 'basic', 'bearer', 'cookie']),
    credentials: z.record(z.string()).optional(),
  }).optional(),
});

export type AccessConfig = z.infer<typeof accessSchema>;

// Crawl configuration
export const crawlSchema = z.object({
  schedule: z.string().regex(/^[\d\*\/\-,\s]+$/, 'Invalid cron expression').optional(),
  rate_limit: rateLimitSchema.optional(),
  retry: z.object({
    max_attempts: z.number().int().positive().default(3),
    delay_ms: z.number().int().nonnegative().default(1000),
  }).optional(),
  timeout_ms: z.number().int().positive().default(30000),
});

export type CrawlConfig = z.infer<typeof crawlSchema>;

// Normalization mapping
export const normalizationSchema = z.object({
  record_type: z.enum([
    'contribution',
    'contract',
    'budget',
    'meeting',
    'employment',
    'person',
    'organization',
  ]),
  mapping: z.record(z.string()), // field_name -> entity_path
  region_resolution: z.object({
    method: z.enum(['config', 'search_param', 'content']),
    field: z.string().optional(),
  }).optional(),
});

export type NormalizationConfig = z.infer<typeof normalizationSchema>;

// Platform reference (for template inheritance)
export const platformRefSchema = z.object({
  detected: z.string().optional(),
  template: z.string().min(1),
  overrides: z.record(z.any()).optional(),
});

export type PlatformRef = z.infer<typeof platformRefSchema>;

// Complete source configuration
export const sourceSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9-]+$/, 'ID must be lowercase alphanumeric with hyphens'),
  name: z.string().min(1),
  description: z.string().optional(),
  data_category: dataCategorySchema,
  coverage_scope: z.enum(['single_city', 'county', 'state', 'federal']).default('single_city'),
  
  access: accessSchema,
  crawl: crawlSchema.optional(),
  extraction: extractionSchema.optional(),
  normalization: normalizationSchema.optional(),
  
  // Platform template reference
  platform: platformRefSchema.optional(),
  
  // Metadata
  enabled: z.boolean().default(true),
  priority: z.number().int().min(1).max(10).default(5),
  tags: z.array(z.string()).optional(),
});

export type SourceConfig = z.infer<typeof sourceSchema>;

// Source config file (array of sources)
export const sourceFileSchema = z.object({
  sources: z.array(sourceSchema).min(1),
});

export type SourceFileConfig = z.infer<typeof sourceFileSchema>;
```

Create `apps/discovery/src/config/schemas/region.schema.ts`:

```typescript
// apps/discovery/src/config/schemas/region.schema.ts

import { z } from 'zod';
import { sourceSchema } from './source.schema.js';

// Region types in hierarchy order
export const regionTypeSchema = z.enum([
  'country',
  'state',
  'county',
  'city',
  'district',
]);

export type RegionType = z.infer<typeof regionTypeSchema>;

// Region metadata
export const regionMetadataSchema = z.object({
  name: z.string().min(1),
  type: regionTypeSchema,
  iso_code: z.string().optional(), // e.g., 'US-FL' for Florida
  parent: z.string().optional(), // Parent region ID (e.g., 'US' for Florida)
  population: z.number().int().positive().optional(),
  county: z.string().optional(), // For cities
  website: z.string().url().optional(),
  timezone: z.string().optional(),
});

export type RegionMetadata = z.infer<typeof regionMetadataSchema>;

// Complete region configuration file
export const regionConfigSchema = z.object({
  region: regionMetadataSchema,
  sources: z.array(sourceSchema).optional(),
});

export type RegionConfig = z.infer<typeof regionConfigSchema>;

// Region with resolved sources (after loading)
export const resolvedRegionSchema = z.object({
  id: z.string().min(1), // Derived from file path, e.g., 'us-fl-miami'
  ...regionMetadataSchema.shape,
  sources: z.array(sourceSchema),
  children: z.array(z.string()).optional(), // Child region IDs
});

export type ResolvedRegion = z.infer<typeof resolvedRegionSchema>;

// Region hierarchy tree
export const regionTreeSchema: z.ZodType<RegionTree> = z.lazy(() =>
  z.object({
    region: resolvedRegionSchema,
    children: z.array(regionTreeSchema),
  })
);

export interface RegionTree {
  region: ResolvedRegion;
  children: RegionTree[];
}
```

Create `apps/discovery/src/config/schemas/platform.schema.ts`:

```typescript
// apps/discovery/src/config/schemas/platform.schema.ts

import { z } from 'zod';
import { extractionSchema } from './extraction.schema.js';

// Platform detection indicators
export const detectionIndicatorSchema = z.object({
  url_contains: z.string().optional(),
  html_contains: z.string().optional(),
  css_class_exists: z.string().optional(),
  meta_tag: z.object({
    name: z.string(),
    content_contains: z.string(),
  }).optional(),
  script_src_contains: z.string().optional(),
});

export type DetectionIndicator = z.infer<typeof detectionIndicatorSchema>;

// Platform detection configuration
export const platformDetectionSchema = z.object({
  indicators: z.array(detectionIndicatorSchema).min(1),
  min_matches: z.number().int().positive().default(1),
});

export type PlatformDetection = z.infer<typeof platformDetectionSchema>;

// Platform template definition
export const platformTemplateDefSchema = z.object({
  extraction: extractionSchema,
  normalization: z.object({
    record_type: z.string(),
    mapping: z.record(z.string()),
  }).optional(),
});

export type PlatformTemplateDef = z.infer<typeof platformTemplateDefSchema>;

// Complete platform template file
export const platformTemplateSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  version: z.string().default('1.0.0'),
  detection: platformDetectionSchema,
  templates: z.record(platformTemplateDefSchema),
});

export type PlatformTemplate = z.infer<typeof platformTemplateSchema>;

// Detection result
export const detectionResultSchema = z.object({
  platform: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  matched_indicators: z.array(z.string()),
  available_templates: z.array(z.string()),
});

export type DetectionResult = z.infer<typeof detectionResultSchema>;
```

Create `apps/discovery/src/config/index.ts`:

```typescript
// apps/discovery/src/config/index.ts

export * from './schemas/index.js';
export * from './loader.js';
```

**Acceptance criteria:**
- [ ] All schema files compile without errors
- [ ] Schemas correctly validate sample configurations
- [ ] Invalid configurations are rejected with clear error messages
- [ ] Types are exported and usable in other files

---

### Step 3: Platform Templates

Create `apps/discovery/src/config/platforms/index.ts`:

```typescript
// apps/discovery/src/config/platforms/index.ts

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { platformTemplateSchema, type PlatformTemplate } from '../schemas/platform.schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Cache for loaded templates
const templateCache = new Map<string, PlatformTemplate>();

/**
 * Load a platform template by name
 */
export function loadPlatformTemplate(name: string): PlatformTemplate {
  if (templateCache.has(name)) {
    return templateCache.get(name)!;
  }

  const filePath = join(__dirname, `${name}.template.yaml`);
  const content = readFileSync(filePath, 'utf-8');
  const parsed = parseYaml(content);
  const validated = platformTemplateSchema.parse(parsed);
  
  templateCache.set(name, validated);
  return validated;
}

/**
 * Load all platform templates
 */
export function loadAllPlatformTemplates(): Map<string, PlatformTemplate> {
  const platformNames = ['civicplus', 'granicus', 'opengov', 'tyler'];
  
  for (const name of platformNames) {
    loadPlatformTemplate(name);
  }
  
  return templateCache;
}

/**
 * Get template definition by platform and template name
 */
export function getTemplateDefinition(
  platformName: string,
  templateName: string
): PlatformTemplate['templates'][string] | null {
  const platform = loadPlatformTemplate(platformName);
  return platform.templates[templateName] ?? null;
}

/**
 * Clear template cache (useful for testing)
 */
export function clearTemplateCache(): void {
  templateCache.clear();
}

export { type PlatformTemplate };
```

Create `apps/discovery/src/config/platforms/civicplus.template.yaml`:

```yaml
# apps/discovery/src/config/platforms/civicplus.template.yaml

name: CivicPlus
description: "Templates for CivicPlus municipal websites"
version: "1.0.0"

detection:
  indicators:
    - url_contains: ".civicplus.com"
    - html_contains: "civicplus"
    - html_contains: "/civicax/"
    - css_class_exists: "cp-"
    - script_src_contains: "civicplus"
  min_matches: 1

templates:
  civicplus-meetings:
    extraction:
      type: table
      table_selector: "#AgendaCenter table, .agenda-list, #MeetingArchive"
      row_selector: "tbody tr, .agenda-item, .meeting-row"
      fields:
        - name: meeting_date
          selector: ".meeting-date, td:nth-child(1), .date"
          type: date
        - name: meeting_type
          selector: ".meeting-type, td:nth-child(2), .body-name"
          type: text
        - name: agenda_url
          selector: "a[href*='agenda'], a:contains('Agenda'), .agenda-link a"
          type: url
          attribute: href
        - name: minutes_url
          selector: "a[href*='minute'], a:contains('Minutes'), .minutes-link a"
          type: url
          attribute: href
        - name: video_url
          selector: "a[href*='video'], a:contains('Video'), .video-link a"
          type: url
          attribute: href
      pagination:
        type: click
        next_button: ".pagination .next:not(.disabled), .pager-next a"
        max_pages: 50
        delay_ms: 1500
    normalization:
      record_type: meeting
      mapping:
        meeting_date: date
        meeting_type: body_name
        agenda_url: agenda_document_url
        minutes_url: minutes_document_url
        video_url: video_url

  civicplus-documents:
    extraction:
      type: document_list
      container_selector: ".DocumentList, #DocumentCenter, .document-listing"
      link_selector: "a.document-link, a[href$='.pdf'], .doc-item a"
      title_selector: ".doc-title, a, .document-name"
      date_extraction:
        method: selector
        selector: ".doc-date, .upload-date, .modified-date"
    normalization:
      record_type: document
      mapping:
        title: title
        url: document_url
        date: published_date

  civicplus-budget:
    extraction:
      type: document_list
      container_selector: ".financial-transparency, #BudgetDocuments, .budget-section"
      link_selector: "a[href$='.pdf'], a.budget-document"
      title_selector: ".doc-title, a"
      date_extraction:
        method: regex
        pattern: "FY\\s*(\\d{4})|(\\d{4})\\s*Budget"
    normalization:
      record_type: budget
      mapping:
        title: document_title
        url: document_url
        fiscal_year: fiscal_year

  civicplus-bids:
    extraction:
      type: table
      table_selector: "#BidPostings table, .bid-list, .procurement-table"
      row_selector: "tbody tr"
      fields:
        - name: bid_number
          selector: "td:nth-child(1), .bid-number"
          type: text
        - name: title
          selector: "td:nth-child(2), .bid-title"
          type: text
        - name: department
          selector: "td:nth-child(3), .department"
          type: text
        - name: open_date
          selector: "td:nth-child(4), .open-date"
          type: date
        - name: close_date
          selector: "td:nth-child(5), .close-date"
          type: date
        - name: status
          selector: "td:nth-child(6), .bid-status"
          type: text
        - name: document_url
          selector: "a[href$='.pdf'], a.bid-document"
          type: url
          attribute: href
    normalization:
      record_type: contract
      mapping:
        bid_number: solicitation_number
        title: title
        department: department
        open_date: posted_date
        close_date: due_date
        status: status
```

Create `apps/discovery/src/config/platforms/granicus.template.yaml`:

```yaml
# apps/discovery/src/config/platforms/granicus.template.yaml

name: Granicus
description: "Templates for Granicus/Legistar government platforms"
version: "1.0.0"

detection:
  indicators:
    - url_contains: "legistar.com"
    - url_contains: "granicus.com"
    - html_contains: "legistar"
    - html_contains: "granicus"
    - meta_tag:
        name: "generator"
        content_contains: "Granicus"
  min_matches: 1

templates:
  granicus-meetings:
    extraction:
      type: calendar
      calendar_selector: "#CalendarGrid, .calendar-view, .meeting-calendar"
      event_selector: ".calendar-event, .meeting-row, .event-item"
      fields:
        - name: meeting_date
          selector: ".event-date, .meeting-date, td.date"
          type: date
        - name: body_name
          selector: ".event-body, .committee, .body-name"
          type: text
        - name: location
          selector: ".event-location, .meeting-location"
          type: text
        - name: agenda_url
          selector: "a[title='Agenda'], a.agenda-link"
          type: url
          attribute: href
        - name: minutes_url
          selector: "a[title='Minutes'], a.minutes-link"
          type: url
          attribute: href
        - name: video_url
          selector: "a[title='Video'], a.video-link, a[href*='youtube'], a[href*='granicus']"
          type: url
          attribute: href
    normalization:
      record_type: meeting
      mapping:
        meeting_date: date
        body_name: body_name
        location: location
        agenda_url: agenda_document_url
        minutes_url: minutes_document_url
        video_url: video_url

  granicus-legislation:
    extraction:
      type: table
      table_selector: "#LegislationTable, .legislation-list"
      row_selector: "tbody tr, .legislation-row"
      fields:
        - name: file_number
          selector: ".file-number, td:nth-child(1)"
          type: text
        - name: type
          selector: ".legislation-type, td:nth-child(2)"
          type: text
        - name: title
          selector: ".legislation-title, td:nth-child(3)"
          type: text
        - name: status
          selector: ".legislation-status, td:nth-child(4)"
          type: text
        - name: introduced_date
          selector: ".introduced-date, td:nth-child(5)"
          type: date
        - name: final_action_date
          selector: ".final-action-date, td:nth-child(6)"
          type: date
        - name: detail_url
          selector: "a.legislation-detail, a[href*='LegislationDetail']"
          type: url
          attribute: href
      pagination:
        type: click
        next_button: ".pagination-next, a.next-page"
        max_pages: 100
        delay_ms: 2000
    normalization:
      record_type: legislation
      mapping:
        file_number: file_number
        type: legislation_type
        title: title
        status: status
        introduced_date: introduced_date
        final_action_date: final_action_date

  granicus-people:
    extraction:
      type: table
      table_selector: "#PeopleTable, .people-list, .officials-list"
      row_selector: "tbody tr, .person-row"
      fields:
        - name: name
          selector: ".person-name, td:nth-child(1) a"
          type: text
        - name: title
          selector: ".person-title, td:nth-child(2)"
          type: text
        - name: department
          selector: ".department, td:nth-child(3)"
          type: text
        - name: email
          selector: "a[href^='mailto:'], .email"
          type: email
          attribute: href
        - name: phone
          selector: ".phone, .telephone"
          type: phone
        - name: profile_url
          selector: "a.person-profile, td:nth-child(1) a"
          type: url
          attribute: href
    normalization:
      record_type: person
      mapping:
        name: full_name
        title: job_title
        department: department
        email: email
        phone: phone
```

Create `apps/discovery/src/config/platforms/opengov.template.yaml`:

```yaml
# apps/discovery/src/config/platforms/opengov.template.yaml

name: OpenGov
description: "Templates for OpenGov financial transparency platforms"
version: "1.0.0"

detection:
  indicators:
    - url_contains: "opengov.com"
    - url_contains: ".opengov."
    - html_contains: "opengov"
    - html_contains: "OpenGov"
    - script_src_contains: "opengov"
  min_matches: 1

templates:
  opengov-budget:
    extraction:
      type: json
      data_path: "$.data.budget_items"
      fields:
        - name: fiscal_year
          path: "$.fiscal_year"
          type: text
        - name: fund
          path: "$.fund_name"
          type: text
        - name: department
          path: "$.department_name"
          type: text
        - name: category
          path: "$.category"
          type: text
        - name: account
          path: "$.account_name"
          type: text
        - name: adopted_amount
          path: "$.adopted"
          type: currency
        - name: revised_amount
          path: "$.revised"
          type: currency
        - name: actual_amount
          path: "$.actual"
          type: currency
      pagination:
        type: offset
        param_name: "offset"
        limit: 1000
    normalization:
      record_type: budget
      mapping:
        fiscal_year: fiscal_year
        fund: fund_name
        department: department
        category: line_item_category
        account: account_name
        adopted_amount: adopted_amount
        revised_amount: revised_amount
        actual_amount: actual_amount

  opengov-checkbook:
    extraction:
      type: json
      data_path: "$.data.transactions"
      fields:
        - name: transaction_date
          path: "$.date"
          type: date
        - name: vendor
          path: "$.vendor_name"
          type: text
        - name: department
          path: "$.department"
          type: text
        - name: category
          path: "$.expense_category"
          type: text
        - name: description
          path: "$.description"
          type: text
        - name: amount
          path: "$.amount"
          type: currency
        - name: check_number
          path: "$.check_number"
          type: text
      pagination:
        type: offset
        param_name: "offset"
        limit: 500
    normalization:
      record_type: expenditure
      mapping:
        transaction_date: date
        vendor: vendor_name
        department: department
        category: expense_category
        description: description
        amount: amount
        check_number: payment_reference

  opengov-revenue:
    extraction:
      type: json
      data_path: "$.data.revenue_items"
      fields:
        - name: fiscal_year
          path: "$.fiscal_year"
          type: text
        - name: source
          path: "$.revenue_source"
          type: text
        - name: category
          path: "$.category"
          type: text
        - name: budgeted_amount
          path: "$.budgeted"
          type: currency
        - name: collected_amount
          path: "$.collected"
          type: currency
    normalization:
      record_type: revenue
      mapping:
        fiscal_year: fiscal_year
        source: revenue_source
        category: category
        budgeted_amount: budgeted_amount
        collected_amount: collected_amount
```

Create `apps/discovery/src/config/platforms/tyler.template.yaml`:

```yaml
# apps/discovery/src/config/platforms/tyler.template.yaml

name: Tyler
description: "Templates for Tyler Technologies/Munis government systems"
version: "1.0.0"

detection:
  indicators:
    - url_contains: "tylertech.com"
    - url_contains: "munis"
    - url_contains: "tylerhost.net"
    - html_contains: "tyler"
    - html_contains: "munis"
    - meta_tag:
        name: "generator"
        content_contains: "Tyler"
  min_matches: 1

templates:
  tyler-payments:
    extraction:
      type: table
      table_selector: "#PaymentTable, .payment-list, .check-register"
      row_selector: "tbody tr"
      fields:
        - name: check_date
          selector: "td:nth-child(1), .check-date"
          type: date
        - name: check_number
          selector: "td:nth-child(2), .check-number"
          type: text
        - name: vendor_name
          selector: "td:nth-child(3), .vendor-name"
          type: text
        - name: vendor_number
          selector: "td:nth-child(4), .vendor-id"
          type: text
        - name: amount
          selector: "td:nth-child(5), .amount"
          type: currency
        - name: description
          selector: "td:nth-child(6), .description"
          type: text
        - name: department
          selector: "td:nth-child(7), .department"
          type: text
      pagination:
        type: click
        next_button: ".pager-next, a[rel='next']"
        max_pages: 200
        delay_ms: 1000
    normalization:
      record_type: expenditure
      mapping:
        check_date: date
        check_number: payment_reference
        vendor_name: vendor_name
        vendor_number: vendor_id
        amount: amount
        description: description
        department: department

  tyler-vendors:
    extraction:
      type: table
      table_selector: "#VendorTable, .vendor-list"
      row_selector: "tbody tr"
      fields:
        - name: vendor_number
          selector: "td:nth-child(1), .vendor-id"
          type: text
        - name: vendor_name
          selector: "td:nth-child(2), .vendor-name"
          type: text
        - name: address
          selector: "td:nth-child(3), .address"
          type: text
        - name: city
          selector: "td:nth-child(4), .city"
          type: text
        - name: state
          selector: "td:nth-child(5), .state"
          type: text
        - name: zip
          selector: "td:nth-child(6), .zip"
          type: text
        - name: total_paid
          selector: "td:nth-child(7), .total-paid"
          type: currency
    normalization:
      record_type: organization
      mapping:
        vendor_number: vendor_id
        vendor_name: name
        address: address_line1
        city: city
        state: state
        zip: postal_code
        total_paid: total_payments

  tyler-budget:
    extraction:
      type: table
      table_selector: "#BudgetTable, .budget-summary"
      row_selector: "tbody tr"
      fields:
        - name: fund
          selector: "td:nth-child(1), .fund"
          type: text
        - name: department
          selector: "td:nth-child(2), .department"
          type: text
        - name: account
          selector: "td:nth-child(3), .account"
          type: text
        - name: description
          selector: "td:nth-child(4), .description"
          type: text
        - name: original_budget
          selector: "td:nth-child(5), .original-budget"
          type: currency
        - name: revised_budget
          selector: "td:nth-child(6), .revised-budget"
          type: currency
        - name: ytd_actual
          selector: "td:nth-child(7), .ytd-actual"
          type: currency
        - name: encumbered
          selector: "td:nth-child(8), .encumbered"
          type: currency
        - name: available
          selector: "td:nth-child(9), .available"
          type: currency
    normalization:
      record_type: budget
      mapping:
        fund: fund_name
        department: department
        account: account_name
        description: description
        original_budget: original_amount
        revised_budget: revised_amount
        ytd_actual: ytd_actual
        encumbered: encumbered_amount
        available: available_amount

  tyler-contracts:
    extraction:
      type: table
      table_selector: "#ContractTable, .contract-list"
      row_selector: "tbody tr"
      fields:
        - name: contract_number
          selector: "td:nth-child(1), .contract-number"
          type: text
        - name: vendor_name
          selector: "td:nth-child(2), .vendor"
          type: text
        - name: description
          selector: "td:nth-child(3), .description"
          type: text
        - name: start_date
          selector: "td:nth-child(4), .start-date"
          type: date
        - name: end_date
          selector: "td:nth-child(5), .end-date"
          type: date
        - name: amount
          selector: "td:nth-child(6), .amount"
          type: currency
        - name: status
          selector: "td:nth-child(7), .status"
          type: text
    normalization:
      record_type: contract
      mapping:
        contract_number: contract_number
        vendor_name: vendor.name
        description: title
        start_date: start_date
        end_date: end_date
        amount: amount
        status: status
```

**Acceptance criteria:**
- [ ] All four platform template YAML files parse without errors
- [ ] Template loader successfully loads and caches templates
- [ ] `getTemplateDefinition()` returns correct template definitions
- [ ] Detection indicators are comprehensive for each platform

---

### Step 4: Configuration Loader

Create `apps/discovery/src/config/loader.ts`:

```typescript
// apps/discovery/src/config/loader.ts

import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { join, basename, dirname, relative } from 'path';
import { parse as parseYaml } from 'yaml';
import { createLogger } from '@civitas/utils';
import {
  regionConfigSchema,
  sourceSchema,
  type RegionConfig,
  type ResolvedRegion,
  type SourceConfig,
  type RegionTree,
} from './schemas/index.js';
import { loadPlatformTemplate, getTemplateDefinition } from './platforms/index.js';

const logger = createLogger('config-loader');

/**
 * Configuration loader for regions and sources
 */
export class ConfigLoader {
  private readonly basePath: string;
  private readonly regionsPath: string;
  private regionCache = new Map<string, ResolvedRegion>();
  private sourceCache = new Map<string, SourceConfig>();

  constructor(basePath: string) {
    this.basePath = basePath;
    this.regionsPath = join(basePath, 'regions');
  }

  /**
   * Load all configurations from the regions directory
   */
  async loadAll(): Promise<{
    regions: Map<string, ResolvedRegion>;
    sources: Map<string, SourceConfig>;
  }> {
    this.regionCache.clear();
    this.sourceCache.clear();

    await this.loadRegionsRecursive(this.regionsPath);

    logger.info({
      regionsLoaded: this.regionCache.size,
      sourcesLoaded: this.sourceCache.size,
    }, 'Configuration loaded');

    return {
      regions: this.regionCache,
      sources: this.sourceCache,
    };
  }

  /**
   * Recursively load regions from directory structure
   */
  private async loadRegionsRecursive(dirPath: string): Promise<void> {
    if (!existsSync(dirPath)) {
      logger.warn({ dirPath }, 'Regions directory does not exist');
      return;
    }

    const entries = readdirSync(dirPath);

    for (const entry of entries) {
      const fullPath = join(dirPath, entry);
      const stat = statSync(fullPath);

      if (stat.isDirectory()) {
        // Recursively process subdirectories
        await this.loadRegionsRecursive(fullPath);
      } else if (entry.endsWith('.yaml') || entry.endsWith('.yml')) {
        // Load YAML config file
        await this.loadRegionFile(fullPath);
      }
    }
  }

  /**
   * Load a single region configuration file
   */
  private async loadRegionFile(filePath: string): Promise<void> {
    try {
      const content = readFileSync(filePath, 'utf-8');
      const parsed = parseYaml(content);
      const validated = regionConfigSchema.parse(parsed);

      // Generate region ID from file path
      const regionId = this.generateRegionId(filePath);

      // Resolve sources with template inheritance
      const resolvedSources = await this.resolveSources(validated.sources ?? []);

      // Create resolved region
      const resolvedRegion: ResolvedRegion = {
        id: regionId,
        ...validated.region,
        sources: resolvedSources,
      };

      // Cache region and sources
      this.regionCache.set(regionId, resolvedRegion);

      for (const source of resolvedSources) {
        const sourceId = `${regionId}:${source.id}`;
        this.sourceCache.set(sourceId, source);
      }

      logger.debug({ regionId, sources: resolvedSources.length }, 'Loaded region');
    } catch (error) {
      logger.error({ filePath, error }, 'Failed to load region file');
      throw error;
    }
  }

  /**
   * Generate a region ID from the file path
   * e.g., /regions/us/florida/miami.yaml -> us-fl-miami
   */
  private generateRegionId(filePath: string): string {
    const relativePath = relative(this.regionsPath, filePath);
    const parts = relativePath
      .replace(/\.(yaml|yml)$/, '')
      .split('/')
      .filter(p => !p.startsWith('_')); // Remove _state.yaml prefix

    // Handle _state.yaml files - use directory name
    const fileName = basename(filePath, '.yaml').replace('.yml', '');
    if (fileName.startsWith('_')) {
      parts.pop(); // Remove the _filename part
    }

    return parts.join('-').toLowerCase();
  }

  /**
   * Resolve sources with platform template inheritance
   */
  private async resolveSources(sources: SourceConfig[]): Promise<SourceConfig[]> {
    const resolved: SourceConfig[] = [];

    for (const source of sources) {
      const resolvedSource = await this.resolveSource(source);
      resolved.push(resolvedSource);
    }

    return resolved;
  }

  /**
   * Resolve a single source with template inheritance
   */
  private async resolveSource(source: SourceConfig): Promise<SourceConfig> {
    if (!source.platform?.template) {
      return source;
    }

    const { template: templateName, overrides } = source.platform;

    // Parse template name: "platform-name:template-name" or just "template-name"
    let platformName: string;
    let templateId: string;

    if (templateName.includes(':')) {
      [platformName, templateId] = templateName.split(':');
    } else if (source.platform.detected) {
      platformName = source.platform.detected;
      templateId = templateName;
    } else {
      // Try to find template in all platforms
      const platforms = ['civicplus', 'granicus', 'opengov', 'tyler'];
      for (const platform of platforms) {
        const def = getTemplateDefinition(platform, templateName);
        if (def) {
          platformName = platform;
          templateId = templateName;
          break;
        }
      }
      if (!platformName!) {
        logger.warn({ templateName, sourceId: source.id }, 'Template not found');
        return source;
      }
    }

    const templateDef = getTemplateDefinition(platformName!, templateId);
    if (!templateDef) {
      logger.warn({ platformName, templateId, sourceId: source.id }, 'Template definition not found');
      return source;
    }

    // Merge template with source config
    const merged: SourceConfig = {
      ...source,
      extraction: source.extraction ?? templateDef.extraction,
      normalization: source.normalization ?? templateDef.normalization,
    };

    // Apply overrides
    if (overrides) {
      Object.assign(merged, overrides);
    }

    return merged;
  }

  /**
   * Get a region by ID
   */
  getRegion(id: string): ResolvedRegion | undefined {
    return this.regionCache.get(id);
  }

  /**
   * Get all regions
   */
  getAllRegions(): ResolvedRegion[] {
    return Array.from(this.regionCache.values());
  }

  /**
   * Get a source by full ID (region:source)
   */
  getSource(fullId: string): SourceConfig | undefined {
    return this.sourceCache.get(fullId);
  }

  /**
   * Get all sources
   */
  getAllSources(): SourceConfig[] {
    return Array.from(this.sourceCache.values());
  }

  /**
   * Get sources for a specific region
   */
  getSourcesForRegion(regionId: string): SourceConfig[] {
    const region = this.regionCache.get(regionId);
    return region?.sources ?? [];
  }

  /**
   * Build region hierarchy tree
   */
  buildRegionTree(): RegionTree[] {
    const roots: RegionTree[] = [];
    const nodeMap = new Map<string, RegionTree>();

    // Create nodes for all regions
    for (const region of this.regionCache.values()) {
      nodeMap.set(region.id, { region, children: [] });
    }

    // Build tree structure
    for (const [id, node] of nodeMap) {
      const parent = node.region.parent;
      if (parent) {
        const parentNode = nodeMap.get(parent.toLowerCase().replace('-', '-'));
        if (parentNode) {
          parentNode.children.push(node);
        } else {
          roots.push(node);
        }
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  /**
   * Validate a source configuration without saving
   */
  validateSource(source: unknown): { valid: boolean; errors: string[] } {
    try {
      sourceSchema.parse(source);
      return { valid: true, errors: [] };
    } catch (error) {
      if (error instanceof Error && 'errors' in error) {
        const zodError = error as { errors: Array<{ path: string[]; message: string }> };
        return {
          valid: false,
          errors: zodError.errors.map(e => `${e.path.join('.')}: ${e.message}`),
        };
      }
      return { valid: false, errors: [String(error)] };
    }
  }
}

// Singleton instance
let loaderInstance: ConfigLoader | null = null;

/**
 * Get or create the config loader instance
 */
export function getConfigLoader(basePath?: string): ConfigLoader {
  if (!loaderInstance && !basePath) {
    throw new Error('ConfigLoader not initialized. Provide basePath on first call.');
  }
  if (!loaderInstance) {
    loaderInstance = new ConfigLoader(basePath!);
  }
  return loaderInstance;
}

/**
 * Reset the loader instance (for testing)
 */
export function resetConfigLoader(): void {
  loaderInstance = null;
}
```

**Acceptance criteria:**
- [ ] ConfigLoader successfully loads YAML files from directory structure
- [ ] Region IDs are correctly generated from file paths
- [ ] Template inheritance correctly merges source with template definitions
- [ ] Overrides are applied correctly to template definitions
- [ ] Region hierarchy tree is built correctly
- [ ] Source validation returns clear error messages

---

### Step 5: Auto-Discovery Tools (Finders)

Create `apps/discovery/src/finders/index.ts`:

```typescript
// apps/discovery/src/finders/index.ts

export * from './platform-detector.js';
export * from './path-finder.js';
export * from './content-prober.js';
```

Create `apps/discovery/src/finders/platform-detector.ts`:

```typescript
// apps/discovery/src/finders/platform-detector.ts

import { request } from 'undici';
import { createLogger } from '@civitas/utils';
import { loadAllPlatformTemplates, type PlatformTemplate } from '../config/platforms/index.js';
import type { DetectionResult } from '../config/schemas/platform.schema.js';

const logger = createLogger('platform-detector');

interface DetectionContext {
  url: string;
  html: string;
  headers: Record<string, string>;
}

/**
 * Detect which government platform a website uses
 */
export class PlatformDetector {
  private templates: Map<string, PlatformTemplate>;

  constructor() {
    this.templates = loadAllPlatformTemplates();
  }

  /**
   * Detect the platform for a given URL
   */
  async detect(url: string): Promise<DetectionResult> {
    try {
      const context = await this.fetchPage(url);
      return this.detectFromContext(context);
    } catch (error) {
      logger.error({ url, error }, 'Failed to fetch page for detection');
      return {
        platform: null,
        confidence: 0,
        matched_indicators: [],
        available_templates: [],
      };
    }
  }

  /**
   * Detect platform from pre-fetched context
   */
  detectFromContext(context: DetectionContext): DetectionResult {
    const results: Array<{
      platform: string;
      confidence: number;
      matched: string[];
      templates: string[];
    }> = [];

    for (const [name, template] of this.templates) {
      const { matched, total } = this.checkIndicators(context, template);
      
      if (matched.length >= (template.detection.min_matches ?? 1)) {
        const confidence = matched.length / total;
        results.push({
          platform: name,
          confidence,
          matched,
          templates: Object.keys(template.templates),
        });
      }
    }

    // Sort by confidence and return best match
    results.sort((a, b) => b.confidence - a.confidence);

    if (results.length === 0) {
      return {
        platform: null,
        confidence: 0,
        matched_indicators: [],
        available_templates: [],
      };
    }

    const best = results[0];
    return {
      platform: best.platform,
      confidence: best.confidence,
      matched_indicators: best.matched,
      available_templates: best.templates,
    };
  }

  /**
   * Check detection indicators against page content
   */
  private checkIndicators(
    context: DetectionContext,
    template: PlatformTemplate
  ): { matched: string[]; total: number } {
    const matched: string[] = [];
    const { indicators } = template.detection;

    for (const indicator of indicators) {
      if (indicator.url_contains && context.url.toLowerCase().includes(indicator.url_contains.toLowerCase())) {
        matched.push(`url_contains:${indicator.url_contains}`);
      }

      if (indicator.html_contains && context.html.toLowerCase().includes(indicator.html_contains.toLowerCase())) {
        matched.push(`html_contains:${indicator.html_contains}`);
      }

      if (indicator.css_class_exists && this.hasCssClass(context.html, indicator.css_class_exists)) {
        matched.push(`css_class:${indicator.css_class_exists}`);
      }

      if (indicator.meta_tag) {
        if (this.hasMetaTag(context.html, indicator.meta_tag.name, indicator.meta_tag.content_contains)) {
          matched.push(`meta_tag:${indicator.meta_tag.name}`);
        }
      }

      if (indicator.script_src_contains && this.hasScriptSrc(context.html, indicator.script_src_contains)) {
        matched.push(`script_src:${indicator.script_src_contains}`);
      }
    }

    return { matched, total: indicators.length };
  }

  /**
   * Fetch a page and return detection context
   */
  private async fetchPage(url: string): Promise<DetectionContext> {
    const response = await request(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Civitas-Discovery/1.0 (https://github.com/civitas-records)',
        'Accept': 'text/html,application/xhtml+xml',
      },
      maxRedirections: 5,
    });

    const html = await response.body.text();
    const headers: Record<string, string> = {};
    
    for (const [key, value] of Object.entries(response.headers)) {
      if (typeof value === 'string') {
        headers[key.toLowerCase()] = value;
      }
    }

    return { url, html, headers };
  }

  /**
   * Check if HTML contains a CSS class
   */
  private hasCssClass(html: string, className: string): boolean {
    const pattern = new RegExp(`class\\s*=\\s*["'][^"']*\\b${className}[^"']*["']`, 'i');
    return pattern.test(html);
  }

  /**
   * Check if HTML has a meta tag with specific content
   */
  private hasMetaTag(html: string, name: string, contentContains: string): boolean {
    const pattern = new RegExp(
      `<meta[^>]+name\\s*=\\s*["']${name}["'][^>]+content\\s*=\\s*["'][^"']*${contentContains}[^"']*["']`,
      'i'
    );
    return pattern.test(html);
  }

  /**
   * Check if HTML has a script tag with specific src
   */
  private hasScriptSrc(html: string, srcContains: string): boolean {
    const pattern = new RegExp(`<script[^>]+src\\s*=\\s*["'][^"']*${srcContains}[^"']*["']`, 'i');
    return pattern.test(html);
  }
}

// Singleton instance
let detectorInstance: PlatformDetector | null = null;

export function getPlatformDetector(): PlatformDetector {
  if (!detectorInstance) {
    detectorInstance = new PlatformDetector();
  }
  return detectorInstance;
}
```

Create `apps/discovery/src/finders/path-finder.ts`:

```typescript
// apps/discovery/src/finders/path-finder.ts

import { request } from 'undici';
import { createLogger } from '@civitas/utils';

const logger = createLogger('path-finder');

/**
 * Common paths for government data by category
 */
export const COMMON_PATHS: Record<string, string[]> = {
  meetings: [
    '/agendas',
    '/agenda-center',
    '/AgendaCenter',
    '/meetings',
    '/calendar',
    '/council/meetings',
    '/city-council/meetings',
    '/board-meetings',
    '/public-meetings',
  ],
  budget: [
    '/budget',
    '/finance/budget',
    '/financial-transparency',
    '/transparency',
    '/checkbook',
    '/open-checkbook',
    '/financial-reports',
    '/annual-budget',
  ],
  contracts: [
    '/bids',
    '/procurement',
    '/purchasing',
    '/rfp',
    '/solicitations',
    '/contracts',
    '/vendor',
    '/bidpostings',
    '/BidPostings',
  ],
  documents: [
    '/documents',
    '/DocumentCenter',
    '/document-center',
    '/forms',
    '/records',
    '/public-records',
  ],
  officials: [
    '/officials',
    '/council',
    '/city-council',
    '/commissioners',
    '/board',
    '/elected-officials',
    '/government/officials',
  ],
};

export interface PathResult {
  path: string;
  url: string;
  found: boolean;
  statusCode: number;
  contentType: string | null;
  redirectedTo: string | null;
  category: string;
}

export interface PathFinderOptions {
  timeout?: number;
  followRedirects?: boolean;
  categories?: string[];
}

/**
 * Find common data paths on a government website
 */
export class PathFinder {
  private readonly defaultOptions: Required<PathFinderOptions> = {
    timeout: 10000,
    followRedirects: true,
    categories: Object.keys(COMMON_PATHS),
  };

  /**
   * Find all common paths on a base URL
   */
  async findPaths(
    baseUrl: string,
    options: PathFinderOptions = {}
  ): Promise<PathResult[]> {
    const opts = { ...this.defaultOptions, ...options };
    const results: PathResult[] = [];

    // Normalize base URL
    const base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;

    // Gather all paths to check
    const pathsToCheck: Array<{ path: string; category: string }> = [];
    
    for (const category of opts.categories) {
      const paths = COMMON_PATHS[category] ?? [];
      for (const path of paths) {
        pathsToCheck.push({ path, category });
      }
    }

    // Check paths in parallel (with concurrency limit)
    const concurrency = 5;
    for (let i = 0; i < pathsToCheck.length; i += concurrency) {
      const batch = pathsToCheck.slice(i, i + concurrency);
      const batchResults = await Promise.all(
        batch.map(({ path, category }) => this.checkPath(base, path, category, opts))
      );
      results.push(...batchResults);
    }

    return results;
  }

  /**
   * Check if a specific path exists
   */
  async checkPath(
    baseUrl: string,
    path: string,
    category: string,
    options: Required<PathFinderOptions>
  ): Promise<PathResult> {
    const url = `${baseUrl}${path}`;
    
    try {
      const response = await request(url, {
        method: 'HEAD',
        headers: {
          'User-Agent': 'Civitas-Discovery/1.0 (https://github.com/civitas-records)',
        },
        maxRedirections: options.followRedirects ? 5 : 0,
        headersTimeout: options.timeout,
        bodyTimeout: options.timeout,
      });

      const contentType = response.headers['content-type'];
      const location = response.headers['location'];

      // Consider 2xx and 3xx as "found"
      const found = response.statusCode >= 200 && response.statusCode < 400;

      return {
        path,
        url,
        found,
        statusCode: response.statusCode,
        contentType: typeof contentType === 'string' ? contentType : null,
        redirectedTo: typeof location === 'string' ? location : null,
        category,
      };
    } catch (error) {
      logger.debug({ url, error }, 'Path check failed');
      
      return {
        path,
        url,
        found: false,
        statusCode: 0,
        contentType: null,
        redirectedTo: null,
        category,
      };
    }
  }

  /**
   * Get found paths grouped by category
   */
  groupByCategory(results: PathResult[]): Record<string, PathResult[]> {
    const grouped: Record<string, PathResult[]> = {};
    
    for (const result of results) {
      if (result.found) {
        if (!grouped[result.category]) {
          grouped[result.category] = [];
        }
        grouped[result.category].push(result);
      }
    }

    return grouped;
  }
}

// Singleton instance
let finderInstance: PathFinder | null = null;

export function getPathFinder(): PathFinder {
  if (!finderInstance) {
    finderInstance = new PathFinder();
  }
  return finderInstance;
}
```

Create `apps/discovery/src/finders/content-prober.ts`:

```typescript
// apps/discovery/src/finders/content-prober.ts

import { request } from 'undici';
import { createLogger } from '@civitas/utils';

const logger = createLogger('content-prober');

/**
 * Content patterns to identify data types
 */
export const CONTENT_PATTERNS: Record<string, RegExp[]> = {
  meetings: [
    /agenda/i,
    /minutes/i,
    /meeting\s+date/i,
    /council\s+meeting/i,
    /public\s+hearing/i,
  ],
  budget: [
    /fiscal\s+year/i,
    /budget/i,
    /revenue/i,
    /expenditure/i,
    /appropriation/i,
    /fund\s+balance/i,
  ],
  contracts: [
    /bid/i,
    /rfp/i,
    /procurement/i,
    /contract\s+(number|#)/i,
    /vendor/i,
    /solicitation/i,
    /award/i,
  ],
  contributions: [
    /contribution/i,
    /donor/i,
    /campaign/i,
    /candidate/i,
    /committee/i,
    /pac/i,
  ],
  employment: [
    /salary/i,
    /employee/i,
    /position/i,
    /department/i,
    /compensation/i,
    /payroll/i,
  ],
};

export interface ProbeResult {
  url: string;
  accessible: boolean;
  statusCode: number;
  contentType: string | null;
  detectedCategories: string[];
  hasTable: boolean;
  hasPdfLinks: boolean;
  hasDownloadLinks: boolean;
  sampleText: string;
  matchedPatterns: Record<string, string[]>;
}

export interface ProbeOptions {
  timeout?: number;
  maxContentLength?: number;
}

/**
 * Probe content at a URL to determine data type
 */
export class ContentProber {
  private readonly defaultOptions: Required<ProbeOptions> = {
    timeout: 15000,
    maxContentLength: 500000, // 500KB
  };

  /**
   * Probe a URL and analyze its content
   */
  async probe(url: string, options: ProbeOptions = {}): Promise<ProbeResult> {
    const opts = { ...this.defaultOptions, ...options };

    try {
      const response = await request(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'Civitas-Discovery/1.0 (https://github.com/civitas-records)',
          'Accept': 'text/html,application/xhtml+xml,application/xml',
        },
        maxRedirections: 5,
        headersTimeout: opts.timeout,
        bodyTimeout: opts.timeout,
      });

      const contentType = response.headers['content-type'];
      let html = '';

      // Read response body with size limit
      const chunks: Buffer[] = [];
      let totalLength = 0;

      for await (const chunk of response.body) {
        chunks.push(chunk);
        totalLength += chunk.length;
        if (totalLength > opts.maxContentLength) {
          break;
        }
      }

      html = Buffer.concat(chunks).toString('utf-8');

      return this.analyzeContent(url, response.statusCode, contentType, html);
    } catch (error) {
      logger.debug({ url, error }, 'Content probe failed');
      
      return {
        url,
        accessible: false,
        statusCode: 0,
        contentType: null,
        detectedCategories: [],
        hasTable: false,
        hasPdfLinks: false,
        hasDownloadLinks: false,
        sampleText: '',
        matchedPatterns: {},
      };
    }
  }

  /**
   * Analyze HTML content
   */
  private analyzeContent(
    url: string,
    statusCode: number,
    contentType: string | string[] | undefined,
    html: string
  ): ProbeResult {
    const normalizedContentType = typeof contentType === 'string' ? contentType : null;
    
    // Strip HTML tags for text analysis
    const textContent = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Check for tables
    const hasTable = /<table[^>]*>/i.test(html);

    // Check for PDF links
    const hasPdfLinks = /href\s*=\s*["'][^"']*\.pdf["']/i.test(html);

    // Check for download links
    const hasDownloadLinks = /download|\.pdf|\.csv|\.xlsx?|\.doc/i.test(html);

    // Match content patterns
    const matchedPatterns: Record<string, string[]> = {};
    const detectedCategories: string[] = [];

    for (const [category, patterns] of Object.entries(CONTENT_PATTERNS)) {
      const matched: string[] = [];
      for (const pattern of patterns) {
        if (pattern.test(textContent)) {
          matched.push(pattern.source);
        }
      }
      if (matched.length > 0) {
        matchedPatterns[category] = matched;
        // Require at least 2 pattern matches for confident detection
        if (matched.length >= 2) {
          detectedCategories.push(category);
        }
      }
    }

    // Get sample text (first 500 chars)
    const sampleText = textContent.substring(0, 500);

    return {
      url,
      accessible: statusCode >= 200 && statusCode < 400,
      statusCode,
      contentType: normalizedContentType,
      detectedCategories,
      hasTable,
      hasPdfLinks,
      hasDownloadLinks,
      sampleText,
      matchedPatterns,
    };
  }

  /**
   * Probe multiple URLs
   */
  async probeMany(
    urls: string[],
    options: ProbeOptions = {}
  ): Promise<ProbeResult[]> {
    const results: ProbeResult[] = [];
    const concurrency = 3;

    for (let i = 0; i < urls.length; i += concurrency) {
      const batch = urls.slice(i, i + concurrency);
      const batchResults = await Promise.all(
        batch.map(url => this.probe(url, options))
      );
      results.push(...batchResults);
    }

    return results;
  }
}

// Singleton instance
let proberInstance: ContentProber | null = null;

export function getContentProber(): ContentProber {
  if (!proberInstance) {
    proberInstance = new ContentProber();
  }
  return proberInstance;
}
```

**Acceptance criteria:**
- [ ] PlatformDetector correctly identifies CivicPlus, Granicus, OpenGov, and Tyler sites
- [ ] PathFinder discovers common paths on government websites
- [ ] ContentProber analyzes page content and detects data categories
- [ ] All finders handle network errors gracefully
- [ ] Concurrency limits prevent overwhelming target servers

---

### Step 6: Configuration Validators

Create `apps/discovery/src/validators/index.ts`:

```typescript
// apps/discovery/src/validators/index.ts

export * from './config-validator.js';
export * from './source-tester.js';
```

Create `apps/discovery/src/validators/config-validator.ts`:

```typescript
// apps/discovery/src/validators/config-validator.ts

import { ZodError } from 'zod';
import { createLogger } from '@civitas/utils';
import {
  sourceSchema,
  regionConfigSchema,
  extractionSchema,
  platformTemplateSchema,
  type SourceConfig,
  type RegionConfig,
  type ExtractionConfig,
  type PlatformTemplate,
} from '../config/schemas/index.js';
import { loadPlatformTemplate, getTemplateDefinition } from '../config/platforms/index.js';

const logger = createLogger('config-validator');

export interface ValidationError {
  path: string;
  message: string;
  code: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: string[];
}

/**
 * Validate configuration files
 */
export class ConfigValidator {
  /**
   * Validate a source configuration
   */
  validateSource(source: unknown): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    try {
      const validated = sourceSchema.parse(source);

      // Additional semantic validations
      this.validateSourceSemantics(validated, errors, warnings);

      return {
        valid: errors.length === 0,
        errors,
        warnings,
      };
    } catch (error) {
      if (error instanceof ZodError) {
        for (const issue of error.issues) {
          errors.push({
            path: issue.path.join('.'),
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        errors.push({
          path: '',
          message: String(error),
          code: 'unknown_error',
        });
      }

      return { valid: false, errors, warnings };
    }
  }

  /**
   * Validate a region configuration
   */
  validateRegion(config: unknown): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    try {
      const validated = regionConfigSchema.parse(config);

      // Validate each source in the region
      if (validated.sources) {
        for (let i = 0; i < validated.sources.length; i++) {
          const sourceResult = this.validateSource(validated.sources[i]);
          for (const error of sourceResult.errors) {
            errors.push({
              ...error,
              path: `sources[${i}].${error.path}`,
            });
          }
          warnings.push(...sourceResult.warnings.map(w => `sources[${i}]: ${w}`));
        }
      }

      // Validate region semantics
      this.validateRegionSemantics(validated, errors, warnings);

      return {
        valid: errors.length === 0,
        errors,
        warnings,
      };
    } catch (error) {
      if (error instanceof ZodError) {
        for (const issue of error.issues) {
          errors.push({
            path: issue.path.join('.'),
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        errors.push({
          path: '',
          message: String(error),
          code: 'unknown_error',
        });
      }

      return { valid: false, errors, warnings };
    }
  }

  /**
   * Validate a platform template
   */
  validatePlatformTemplate(template: unknown): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    try {
      platformTemplateSchema.parse(template);
      return { valid: true, errors, warnings };
    } catch (error) {
      if (error instanceof ZodError) {
        for (const issue of error.issues) {
          errors.push({
            path: issue.path.join('.'),
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        errors.push({
          path: '',
          message: String(error),
          code: 'unknown_error',
        });
      }

      return { valid: false, errors, warnings };
    }
  }

  /**
   * Validate extraction configuration
   */
  validateExtraction(extraction: unknown): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    try {
      extractionSchema.parse(extraction);
      return { valid: true, errors, warnings };
    } catch (error) {
      if (error instanceof ZodError) {
        for (const issue of error.issues) {
          errors.push({
            path: issue.path.join('.'),
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        errors.push({
          path: '',
          message: String(error),
          code: 'unknown_error',
        });
      }

      return { valid: false, errors, warnings };
    }
  }

  /**
   * Validate source semantics (beyond schema validation)
   */
  private validateSourceSemantics(
    source: SourceConfig,
    errors: ValidationError[],
    warnings: string[]
  ): void {
    // Check if platform template exists
    if (source.platform?.template) {
      const templateName = source.platform.template;
      const platformName = source.platform.detected;

      if (platformName) {
        const def = getTemplateDefinition(platformName, templateName);
        if (!def) {
          errors.push({
            path: 'platform.template',
            message: `Template "${templateName}" not found for platform "${platformName}"`,
            code: 'template_not_found',
          });
        }
      }
    }

    // Warn if no extraction defined and no platform template
    if (!source.extraction && !source.platform?.template) {
      warnings.push('Source has no extraction config and no platform template');
    }

    // Check schedule format
    if (source.crawl?.schedule) {
      const cronParts = source.crawl.schedule.split(' ');
      if (cronParts.length < 5) {
        errors.push({
          path: 'crawl.schedule',
          message: 'Cron expression should have at least 5 parts',
          code: 'invalid_cron',
        });
      }
    }

    // Warn about browser method without proper selectors
    if (source.access.method === 'browser' && source.extraction?.type === 'json') {
      warnings.push('Using browser method for JSON extraction is inefficient');
    }
  }

  /**
   * Validate region semantics
   */
  private validateRegionSemantics(
    config: RegionConfig,
    errors: ValidationError[],
    warnings: string[]
  ): void {
    // Check for duplicate source IDs
    if (config.sources) {
      const ids = new Set<string>();
      for (let i = 0; i < config.sources.length; i++) {
        const id = config.sources[i].id;
        if (ids.has(id)) {
          errors.push({
            path: `sources[${i}].id`,
            message: `Duplicate source ID: ${id}`,
            code: 'duplicate_id',
          });
        }
        ids.add(id);
      }
    }

    // Warn if region has no sources
    if (!config.sources || config.sources.length === 0) {
      warnings.push('Region has no sources defined');
    }

    // Warn about missing website for city/county regions
    if (['city', 'county'].includes(config.region.type) && !config.region.website) {
      warnings.push('City/county region should have a website URL');
    }
  }
}

// Singleton instance
let validatorInstance: ConfigValidator | null = null;

export function getConfigValidator(): ConfigValidator {
  if (!validatorInstance) {
    validatorInstance = new ConfigValidator();
  }
  return validatorInstance;
}
```

Create `apps/discovery/src/validators/source-tester.ts`:

```typescript
// apps/discovery/src/validators/source-tester.ts

import { Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import { createLogger } from '@civitas/utils';
import { config } from '../config.js';
import type { SourceConfig } from '../config/schemas/index.js';
import { getConfigValidator, type ValidationResult } from './config-validator.js';

const logger = createLogger('source-tester');

export interface TestResult {
  sourceId: string;
  testId: string;
  status: 'pending' | 'running' | 'success' | 'failed';
  validation: ValidationResult;
  crawlJobId?: string;
  startedAt: Date;
  completedAt?: Date;
  error?: string;
  sampleRecords?: unknown[];
  metrics?: {
    fetchDurationMs?: number;
    extractionDurationMs?: number;
    recordCount?: number;
  };
}

export interface TestOptions {
  maxRecords?: number;
  timeout?: number;
  dryRun?: boolean;
}

/**
 * Test source configurations by triggering trial crawls
 */
export class SourceTester {
  private crawlQueue: Queue | null = null;
  private testResults = new Map<string, TestResult>();

  /**
   * Initialize connection to Fetcher queue
   */
  async initialize(): Promise<void> {
    this.crawlQueue = new Queue('crawl', {
      connection: {
        host: config.redis.host,
        port: config.redis.port,
      },
    });
    
    logger.info('Connected to crawl queue');
  }

  /**
   * Test a source configuration
   */
  async testSource(
    source: SourceConfig,
    regionId: string,
    options: TestOptions = {}
  ): Promise<TestResult> {
    const testId = randomUUID();
    const { maxRecords = 10, timeout = 60000, dryRun = false } = options;

    // First validate the configuration
    const validator = getConfigValidator();
    const validation = validator.validateSource(source);

    const result: TestResult = {
      sourceId: source.id,
      testId,
      status: 'pending',
      validation,
      startedAt: new Date(),
    };

    this.testResults.set(testId, result);

    // If validation fails, don't proceed with crawl
    if (!validation.valid) {
      result.status = 'failed';
      result.completedAt = new Date();
      result.error = 'Configuration validation failed';
      return result;
    }

    // If dry run, return without actually crawling
    if (dryRun) {
      result.status = 'success';
      result.completedAt = new Date();
      return result;
    }

    // Submit test crawl job to Fetcher
    try {
      if (!this.crawlQueue) {
        throw new Error('Crawl queue not initialized');
      }

      result.status = 'running';

      const job = await this.crawlQueue.add('test-crawl', {
        sourceId: source.id,
        regionId,
        source,
        testMode: true,
        maxRecords,
        testId,
      }, {
        jobId: `test-${testId}`,
        removeOnComplete: false,
        removeOnFail: false,
      });

      result.crawlJobId = job.id;
      logger.info({ testId, jobId: job.id }, 'Test crawl job submitted');

      // Wait for job completion (with timeout)
      const completed = await this.waitForJob(job.id!, timeout);
      
      if (completed) {
        const jobResult = await job.getState();
        if (jobResult === 'completed') {
          const returnValue = job.returnvalue as {
            records?: unknown[];
            metrics?: TestResult['metrics'];
          } | undefined;
          
          result.status = 'success';
          result.sampleRecords = returnValue?.records;
          result.metrics = returnValue?.metrics;
        } else {
          result.status = 'failed';
          result.error = 'Job did not complete successfully';
        }
      } else {
        result.status = 'failed';
        result.error = `Timeout after ${timeout}ms`;
      }

      result.completedAt = new Date();
    } catch (error) {
      result.status = 'failed';
      result.completedAt = new Date();
      result.error = error instanceof Error ? error.message : String(error);
      logger.error({ testId, error }, 'Test crawl failed');
    }

    return result;
  }

  /**
   * Wait for a job to complete
   */
  private async waitForJob(jobId: string, timeout: number): Promise<boolean> {
    const startTime = Date.now();
    const pollInterval = 1000;

    while (Date.now() - startTime < timeout) {
      if (!this.crawlQueue) {
        return false;
      }

      const job = await this.crawlQueue.getJob(jobId);
      if (!job) {
        return false;
      }

      const state = await job.getState();
      if (state === 'completed' || state === 'failed') {
        return true;
      }

      await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    return false;
  }

  /**
   * Get test result by ID
   */
  getTestResult(testId: string): TestResult | undefined {
    return this.testResults.get(testId);
  }

  /**
   * Get all test results
   */
  getAllTestResults(): TestResult[] {
    return Array.from(this.testResults.values());
  }

  /**
   * Clear test results
   */
  clearTestResults(): void {
    this.testResults.clear();
  }

  /**
   * Close queue connection
   */
  async close(): Promise<void> {
    if (this.crawlQueue) {
      await this.crawlQueue.close();
      this.crawlQueue = null;
    }
  }
}

// Singleton instance
let testerInstance: SourceTester | null = null;

export async function getSourceTester(): Promise<SourceTester> {
  if (!testerInstance) {
    testerInstance = new SourceTester();
    await testerInstance.initialize();
  }
  return testerInstance;
}

export function resetSourceTester(): void {
  if (testerInstance) {
    testerInstance.close();
    testerInstance = null;
  }
}
```

**Acceptance criteria:**
- [ ] ConfigValidator validates source configs against Zod schemas
- [ ] ConfigValidator provides clear error messages with paths
- [ ] ConfigValidator detects semantic issues (duplicate IDs, missing templates)
- [ ] SourceTester submits test crawl jobs to Fetcher via BullMQ
- [ ] SourceTester tracks test results and handles timeouts
- [ ] Dry run mode validates without actual crawling

---

### Step 7: Fastify API

Create `apps/discovery/src/api/server.ts`:

```typescript
// apps/discovery/src/api/server.ts

import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { createLogger } from '@civitas/utils';
import { config } from '../config.js';
import { registerRoutes } from './routes/index.js';
import { getConfigLoader } from '../config/loader.js';

const logger = createLogger('discovery-api');

export async function createServer(): Promise<FastifyInstance> {
  const server = Fastify({
    logger: {
      level: config.logging.level,
    },
  });

  // Register CORS
  await server.register(cors, {
    origin: true,
  });

  // Load configurations
  const loader = getConfigLoader(config.paths.configBase);
  await loader.loadAll();

  // Register all routes
  await registerRoutes(server);

  return server;
}

export async function startServer(): Promise<FastifyInstance> {
  const server = await createServer();

  try {
    await server.listen({
      port: config.server.port,
      host: config.server.host,
    });

    logger.info({
      port: config.server.port,
      host: config.server.host,
    }, 'Discovery service started');

    return server;
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    throw error;
  }
}
```

Create `apps/discovery/src/api/routes/index.ts`:

```typescript
// apps/discovery/src/api/routes/index.ts

import { FastifyInstance } from 'fastify';
import { registerHealthRoutes } from './health.routes.js';
import { registerRegionRoutes } from './regions.routes.js';
import { registerSourceRoutes } from './sources.routes.js';
import { registerValidateRoutes } from './validate.routes.js';
import { registerDiscoverRoutes } from './discover.routes.js';

export async function registerRoutes(server: FastifyInstance): Promise<void> {
  await registerHealthRoutes(server);
  await registerRegionRoutes(server);
  await registerSourceRoutes(server);
  await registerValidateRoutes(server);
  await registerDiscoverRoutes(server);
}
```

Create `apps/discovery/src/api/routes/health.routes.ts`:

```typescript
// apps/discovery/src/api/routes/health.routes.ts

import { FastifyInstance } from 'fastify';
import { getConfigLoader } from '../../config/loader.js';

export async function registerHealthRoutes(server: FastifyInstance): Promise<void> {
  server.get('/health', async () => {
    const loader = getConfigLoader();
    const regions = loader.getAllRegions();
    const sources = loader.getAllSources();

    return {
      status: 'ok',
      service: 'discovery',
      timestamp: new Date().toISOString(),
      stats: {
        regionsLoaded: regions.length,
        sourcesLoaded: sources.length,
      },
    };
  });

  server.get('/ready', async () => {
    return { ready: true };
  });
}
```

Create `apps/discovery/src/api/routes/regions.routes.ts`:

```typescript
// apps/discovery/src/api/routes/regions.routes.ts

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { getConfigLoader } from '../../config/loader.js';

const regionParamsSchema = z.object({
  regionId: z.string(),
});

export async function registerRegionRoutes(server: FastifyInstance): Promise<void> {
  // List all regions
  server.get('/api/regions', async () => {
    const loader = getConfigLoader();
    const regions = loader.getAllRegions();

    return {
      regions: regions.map(r => ({
        id: r.id,
        name: r.name,
        type: r.type,
        parent: r.parent,
        sourceCount: r.sources.length,
      })),
      total: regions.length,
    };
  });

  // Get region hierarchy tree
  server.get('/api/regions/tree', async () => {
    const loader = getConfigLoader();
    const tree = loader.buildRegionTree();

    return { tree };
  });

  // Get specific region
  server.get<{
    Params: z.infer<typeof regionParamsSchema>;
  }>('/api/regions/:regionId', async (request, reply) => {
    const { regionId } = regionParamsSchema.parse(request.params);
    
    const loader = getConfigLoader();
    const region = loader.getRegion(regionId);

    if (!region) {
      reply.status(404);
      return { error: 'Region not found', regionId };
    }

    return { region };
  });

  // Get sources for a region
  server.get<{
    Params: z.infer<typeof regionParamsSchema>;
  }>('/api/regions/:regionId/sources', async (request, reply) => {
    const { regionId } = regionParamsSchema.parse(request.params);
    
    const loader = getConfigLoader();
    const sources = loader.getSourcesForRegion(regionId);

    return {
      regionId,
      sources,
      total: sources.length,
    };
  });
}
```

Create `apps/discovery/src/api/routes/sources.routes.ts`:

```typescript
// apps/discovery/src/api/routes/sources.routes.ts

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { getConfigLoader } from '../../config/loader.js';
import { getSourceTester } from '../../validators/source-tester.js';

const sourceParamsSchema = z.object({
  sourceId: z.string(),
});

const testSourceBodySchema = z.object({
  maxRecords: z.number().int().positive().optional(),
  timeout: z.number().int().positive().optional(),
  dryRun: z.boolean().optional(),
});

export async function registerSourceRoutes(server: FastifyInstance): Promise<void> {
  // List all sources
  server.get('/api/sources', async (request) => {
    const loader = getConfigLoader();
    const sources = loader.getAllSources();

    // Parse query params for filtering
    const query = request.query as { category?: string; enabled?: string };

    let filtered = sources;

    if (query.category) {
      filtered = filtered.filter(s => s.data_category === query.category);
    }

    if (query.enabled !== undefined) {
      const enabled = query.enabled === 'true';
      filtered = filtered.filter(s => s.enabled === enabled);
    }

    return {
      sources: filtered.map(s => ({
        id: s.id,
        name: s.name,
        dataCategory: s.data_category,
        accessMethod: s.access.method,
        baseUrl: s.access.base_url,
        enabled: s.enabled,
        hasPlatformTemplate: !!s.platform?.template,
      })),
      total: filtered.length,
    };
  });

  // Get specific source
  server.get<{
    Params: z.infer<typeof sourceParamsSchema>;
  }>('/api/sources/:sourceId', async (request, reply) => {
    const { sourceId } = sourceParamsSchema.parse(request.params);
    
    const loader = getConfigLoader();
    const source = loader.getSource(sourceId);

    if (!source) {
      reply.status(404);
      return { error: 'Source not found', sourceId };
    }

    return { source };
  });

  // Test a source
  server.post<{
    Params: z.infer<typeof sourceParamsSchema>;
    Body: z.infer<typeof testSourceBodySchema>;
  }>('/api/sources/:sourceId/test', async (request, reply) => {
    const { sourceId } = sourceParamsSchema.parse(request.params);
    const options = testSourceBodySchema.parse(request.body || {});
    
    const loader = getConfigLoader();
    const source = loader.getSource(sourceId);

    if (!source) {
      reply.status(404);
      return { error: 'Source not found', sourceId };
    }

    // Extract region ID from full source ID (regionId:sourceId)
    const regionId = sourceId.includes(':') 
      ? sourceId.split(':')[0] 
      : 'unknown';

    const tester = await getSourceTester();
    const result = await tester.testSource(source, regionId, {
      maxRecords: options.maxRecords,
      timeout: options.timeout,
      dryRun: options.dryRun,
    });

    return { testResult: result };
  });

  // Get test result
  server.get('/api/tests/:testId', async (request, reply) => {
    const { testId } = z.object({ testId: z.string() }).parse(request.params);
    
    const tester = await getSourceTester();
    const result = tester.getTestResult(testId);

    if (!result) {
      reply.status(404);
      return { error: 'Test not found', testId };
    }

    return { testResult: result };
  });
}
```

Create `apps/discovery/src/api/routes/validate.routes.ts`:

```typescript
// apps/discovery/src/api/routes/validate.routes.ts

import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getConfigValidator } from '../../validators/config-validator.js';

const validateSourceBodySchema = z.object({
  source: z.record(z.any()),
});

const validateRegionBodySchema = z.object({
  region: z.record(z.any()),
});

const validateExtractionBodySchema = z.object({
  extraction: z.record(z.any()),
});

export async function registerValidateRoutes(server: FastifyInstance): Promise<void> {
  const validator = getConfigValidator();

  // Validate source configuration
  server.post<{
    Body: z.infer<typeof validateSourceBodySchema>;
  }>('/api/validate/source', async (request) => {
    const { source } = validateSourceBodySchema.parse(request.body);
    
    const result = validator.validateSource(source);

    return {
      valid: result.valid,
      errors: result.errors,
      warnings: result.warnings,
    };
  });

  // Validate region configuration
  server.post<{
    Body: z.infer<typeof validateRegionBodySchema>;
  }>('/api/validate/region', async (request) => {
    const { region } = validateRegionBodySchema.parse(request.body);
    
    const result = validator.validateRegion(region);

    return {
      valid: result.valid,
      errors: result.errors,
      warnings: result.warnings,
    };
  });

  // Validate extraction configuration
  server.post<{
    Body: z.infer<typeof validateExtractionBodySchema>;
  }>('/api/validate/extraction', async (request) => {
    const { extraction } = validateExtractionBodySchema.parse(request.body);
    
    const result = validator.validateExtraction(extraction);

    return {
      valid: result.valid,
      errors: result.errors,
      warnings: result.warnings,
    };
  });
}
```

Create `apps/discovery/src/api/routes/discover.routes.ts`:

```typescript
// apps/discovery/src/api/routes/discover.routes.ts

import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getPlatformDetector } from '../../finders/platform-detector.js';
import { getPathFinder } from '../../finders/path-finder.js';
import { getContentProber } from '../../finders/content-prober.js';

const detectPlatformBodySchema = z.object({
  url: z.string().url(),
});

const findPathsBodySchema = z.object({
  baseUrl: z.string().url(),
  categories: z.array(z.string()).optional(),
});

const probeContentBodySchema = z.object({
  urls: z.array(z.string().url()).min(1).max(20),
});

const discoverSiteBodySchema = z.object({
  url: z.string().url(),
});

export async function registerDiscoverRoutes(server: FastifyInstance): Promise<void> {
  // Detect platform for a URL
  server.post<{
    Body: z.infer<typeof detectPlatformBodySchema>;
  }>('/api/discover/platform', async (request) => {
    const { url } = detectPlatformBodySchema.parse(request.body);
    
    const detector = getPlatformDetector();
    const result = await detector.detect(url);

    return { detection: result };
  });

  // Find common paths on a site
  server.post<{
    Body: z.infer<typeof findPathsBodySchema>;
  }>('/api/discover/paths', async (request) => {
    const { baseUrl, categories } = findPathsBodySchema.parse(request.body);
    
    const finder = getPathFinder();
    const results = await finder.findPaths(baseUrl, { categories });
    const grouped = finder.groupByCategory(results);

    return {
      baseUrl,
      paths: results,
      byCategory: grouped,
      foundCount: results.filter(r => r.found).length,
      totalChecked: results.length,
    };
  });

  // Probe content at URLs
  server.post<{
    Body: z.infer<typeof probeContentBodySchema>;
  }>('/api/discover/probe', async (request) => {
    const { urls } = probeContentBodySchema.parse(request.body);
    
    const prober = getContentProber();
    const results = await prober.probeMany(urls);

    return { probes: results };
  });

  // Full site discovery (platform + paths + probing)
  server.post<{
    Body: z.infer<typeof discoverSiteBodySchema>;
  }>('/api/discover/site', async (request) => {
    const { url } = discoverSiteBodySchema.parse(request.body);
    
    // Step 1: Detect platform
    const detector = getPlatformDetector();
    const platformResult = await detector.detect(url);

    // Step 2: Find paths
    const pathFinder = getPathFinder();
    const pathResults = await pathFinder.findPaths(url);
    const foundPaths = pathResults.filter(r => r.found);

    // Step 3: Probe found paths
    const prober = getContentProber();
    const probeResults = await prober.probeMany(foundPaths.map(p => p.url));

    // Combine results
    const discoveredEndpoints = probeResults
      .filter(p => p.accessible && p.detectedCategories.length > 0)
      .map(p => ({
        url: p.url,
        categories: p.detectedCategories,
        hasTable: p.hasTable,
        hasPdfLinks: p.hasPdfLinks,
      }));

    return {
      url,
      platform: platformResult,
      pathsFound: foundPaths.length,
      pathsChecked: pathResults.length,
      endpoints: discoveredEndpoints,
      suggestedSources: discoveredEndpoints.map(endpoint => ({
        suggestedId: endpoint.url.split('/').pop()?.replace(/[^a-z0-9]/gi, '-').toLowerCase(),
        dataCategory: endpoint.categories[0],
        url: endpoint.url,
        accessMethod: endpoint.hasTable ? 'browser' : 'http',
        platformTemplate: platformResult.platform 
          ? `${platformResult.platform}-${endpoint.categories[0]}`
          : null,
      })),
    };
  });
}
```

Create `apps/discovery/src/clients/index.ts`:

```typescript
// apps/discovery/src/clients/index.ts

export * from './storage.client.js';
```

Create `apps/discovery/src/clients/storage.client.ts`:

```typescript
// apps/discovery/src/clients/storage.client.ts

import { request } from 'undici';
import { createLogger } from '@civitas/utils';
import { config } from '../config.js';
import type { SourceConfig, ResolvedRegion } from '../config/schemas/index.js';

const logger = createLogger('storage-client');

/**
 * Client for communicating with the Storage service API
 */
export class StorageClient {
  private readonly baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl ?? config.storage.apiUrl;
  }

  /**
   * Check if Storage service is healthy
   */
  async isHealthy(): Promise<boolean> {
    try {
      const response = await request(`${this.baseUrl}/health`, {
        method: 'GET',
      });
      return response.statusCode === 200;
    } catch {
      return false;
    }
  }

  /**
   * Save a region to storage
   */
  async saveRegion(region: ResolvedRegion): Promise<{ id: string }> {
    const response = await request(`${this.baseUrl}/api/regions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        externalId: region.id,
        name: region.name,
        type: region.type,
        parentId: region.parent,
        metadata: {
          isoCode: region.iso_code,
          population: region.population,
          county: region.county,
          website: region.website,
          timezone: region.timezone,
        },
      }),
    });

    if (response.statusCode !== 201 && response.statusCode !== 200) {
      const body = await response.body.text();
      throw new Error(`Failed to save region: ${response.statusCode} ${body}`);
    }

    return response.body.json() as Promise<{ id: string }>;
  }

  /**
   * Save a source to storage
   */
  async saveSource(source: SourceConfig, regionId: string): Promise<{ id: string }> {
    const response = await request(`${this.baseUrl}/api/sources`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        regionId,
        externalId: source.id,
        name: source.name,
        description: source.description,
        baseUrl: source.access.base_url,
        dataCategory: source.data_category,
        accessMethod: source.access.method,
        schedule: source.crawl?.schedule,
        enabled: source.enabled,
        config: {
          access: source.access,
          crawl: source.crawl,
          extraction: source.extraction,
          normalization: source.normalization,
          platform: source.platform,
        },
      }),
    });

    if (response.statusCode !== 201 && response.statusCode !== 200) {
      const body = await response.body.text();
      throw new Error(`Failed to save source: ${response.statusCode} ${body}`);
    }

    return response.body.json() as Promise<{ id: string }>;
  }

  /**
   * Sync all loaded configurations to Storage
   */
  async syncConfigurations(
    regions: ResolvedRegion[],
    onProgress?: (message: string) => void
  ): Promise<{ regionsSynced: number; sourcesSynced: number }> {
    let regionsSynced = 0;
    let sourcesSynced = 0;

    for (const region of regions) {
      try {
        await this.saveRegion(region);
        regionsSynced++;
        onProgress?.(`Synced region: ${region.id}`);

        for (const source of region.sources) {
          try {
            await this.saveSource(source, region.id);
            sourcesSynced++;
            onProgress?.(`Synced source: ${source.id}`);
          } catch (error) {
            logger.error({ error, sourceId: source.id }, 'Failed to sync source');
          }
        }
      } catch (error) {
        logger.error({ error, regionId: region.id }, 'Failed to sync region');
      }
    }

    return { regionsSynced, sourcesSynced };
  }
}

// Singleton instance
let clientInstance: StorageClient | null = null;

export function getStorageClient(): StorageClient {
  if (!clientInstance) {
    clientInstance = new StorageClient();
  }
  return clientInstance;
}
```

Create `apps/discovery/src/index.ts`:

```typescript
// apps/discovery/src/index.ts

import { createLogger } from '@civitas/utils';
import { startServer } from './api/server.js';
import { getStorageClient } from './clients/storage.client.js';

const logger = createLogger('discovery');

async function main(): Promise<void> {
  logger.info('Starting Discovery service...');

  // Check if Storage service is available
  const storageClient = getStorageClient();
  let storageHealthy = false;
  let retries = 0;
  const maxRetries = 10;

  while (!storageHealthy && retries < maxRetries) {
    storageHealthy = await storageClient.isHealthy();
    if (!storageHealthy) {
      retries++;
      logger.warn({ retries, maxRetries }, 'Storage service not available, retrying...');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  if (!storageHealthy) {
    logger.warn('Storage service not available, starting without sync');
  } else {
    logger.info('Storage service is healthy');
  }

  // Start the API server
  await startServer();
}

main().catch(error => {
  logger.error({ error }, 'Fatal error');
  process.exit(1);
});
```

**Acceptance criteria:**
- [ ] Server starts and listens on configured port (default 3002)
- [ ] Health endpoint returns service status and loaded config counts
- [ ] Region endpoints list and retrieve regions with sources
- [ ] Source endpoints list, retrieve, and test sources
- [ ] Validation endpoints validate source, region, and extraction configs
- [ ] Discovery endpoints detect platforms, find paths, and probe content
- [ ] Full site discovery combines all discovery tools
- [ ] Storage client syncs configurations to Storage service

---

### Step 8: Sample Configurations

Create `apps/discovery/src/config/regions/us/_us.yaml`:

```yaml
# apps/discovery/src/config/regions/us/_us.yaml

region:
  name: United States
  type: country
  iso_code: US
  timezone: America/New_York

# No direct sources at country level - sources are at state/city level
sources: []
```

Create `apps/discovery/src/config/regions/us/florida/_state.yaml`:

```yaml
# apps/discovery/src/config/regions/us/florida/_state.yaml

region:
  name: Florida
  type: state
  iso_code: US-FL
  parent: US
  population: 22244823
  website: "https://www.myflorida.com"
  timezone: America/New_York

sources:
  # State Division of Elections - Campaign Finance
  - id: fl-elections-contributions
    name: "Florida Division of Elections - Campaign Finance"
    description: "Campaign contributions for all state and local candidates"
    data_category: contributions
    coverage_scope: state
    
    access:
      base_url: "https://dos.elections.myflorida.com/campaign-finance/contributions"
      method: browser
      
    crawl:
      schedule: "0 0 * * 0"  # Weekly on Sunday
      rate_limit:
        requests: 10
        per_seconds: 60
      retry:
        max_attempts: 3
        delay_ms: 2000
      timeout_ms: 60000
        
    extraction:
      type: search_form
      form:
        selectors:
          form: "#searchForm"
          submit: "#searchButton"
          results: "#resultsTable"
        search_fields:
          - name: election_year
            selector: "#electionYear"
            default_value: "2024"
          - name: candidate_name
            selector: "#candidateName"
            
      result_extraction:
        row_selector: "#resultsTable tbody tr"
        pagination:
          type: click
          next_button: ".pagination .next:not(.disabled)"
          max_pages: 100
          delay_ms: 1500
          
        fields:
          - name: candidate_name
            selector: "td:nth-child(1)"
            type: text
          - name: donor_name
            selector: "td:nth-child(2)"
            type: text
          - name: amount
            selector: "td:nth-child(3)"
            type: currency
          - name: date
            selector: "td:nth-child(4)"
            type: date
            format: "MM/DD/YYYY"
          - name: donor_address
            selector: "td:nth-child(5)"
            type: text
          - name: donor_occupation
            selector: "td:nth-child(6)"
            type: text
          - name: donor_employer
            selector: "td:nth-child(7)"
            type: text

    normalization:
      record_type: contribution
      mapping:
        candidate_name: candidate.person.name
        donor_name: donor.name
        amount: amount
        date: contribution_date
        donor_address: donor.address
        donor_occupation: reported_donor_occupation
        donor_employer: reported_donor_employer
      region_resolution:
        method: content
        field: candidate_name
    
    enabled: true
    priority: 8
    tags:
      - elections
      - campaign-finance
      - statewide

  # Florida Division of Corporations
  - id: fl-corporations
    name: "Florida Division of Corporations - Sunbiz"
    description: "Business entity registrations and filings"
    data_category: other
    coverage_scope: state
    
    access:
      base_url: "https://search.sunbiz.org/Inquiry/CorporationSearch/ByName"
      method: browser
      
    crawl:
      schedule: "0 0 1 * *"  # Monthly
      rate_limit:
        requests: 5
        per_seconds: 60
        
    extraction:
      type: search_form
      form:
        selectors:
          form: "#SearchForm"
          submit: "#SearchButton"
          results: "#SearchResults"
        search_fields:
          - name: entity_name
            selector: "#SearchTerm"
            
      result_extraction:
        row_selector: ".searchResultRow"
        fields:
          - name: entity_name
            selector: ".corporationName"
            type: text
          - name: document_number
            selector: ".documentNumber"
            type: text
          - name: status
            selector: ".status"
            type: text
          - name: filing_date
            selector: ".filingDate"
            type: date
          - name: state
            selector: ".state"
            type: text

    normalization:
      record_type: organization
      mapping:
        entity_name: name
        document_number: external_id
        status: status
        filing_date: registration_date
        state: state
    
    enabled: true
    priority: 5
    tags:
      - corporations
      - business
      - registrations
```

Create `apps/discovery/src/config/regions/us/florida/miami.yaml`:

```yaml
# apps/discovery/src/config/regions/us/florida/miami.yaml

region:
  name: Miami
  type: city
  parent: US-FL
  population: 442241
  county: Miami-Dade
  website: "https://www.miamigov.com"
  timezone: America/New_York

sources:
  # City Budget - Using OpenGov
  - id: miami-budget
    name: "City of Miami Annual Budget"
    description: "Annual budget documents and financial data"
    data_category: budget
    coverage_scope: single_city
    
    access:
      base_url: "https://www.miamigov.com/Government/Departments-Organizations/Office-of-Management-Budget/Budget"
      method: browser
      
    crawl:
      schedule: "0 0 1 * *"  # Monthly
      rate_limit:
        requests: 5
        per_seconds: 60
        
    extraction:
      type: document_list
      container_selector: ".budget-documents, .document-list"
      link_selector: "a[href$='.pdf']"
      title_selector: ".document-title, a"
      date_extraction:
        method: regex
        pattern: "FY\\s*(\\d{4})|(\\d{4})[-–](\\d{2,4})"

    normalization:
      record_type: budget
      mapping:
        title: document_title
        url: document_url
        fiscal_year: fiscal_year
    
    enabled: true
    priority: 7
    tags:
      - budget
      - finance
      - transparency

  # City Procurement/Contracts
  - id: miami-contracts
    name: "City of Miami Procurement"
    description: "City contracts, bids, and RFPs"
    data_category: contracts
    coverage_scope: single_city
    
    access:
      base_url: "https://www.miamigov.com/Government/Departments-Organizations/Procurement"
      method: browser
      
    crawl:
      schedule: "0 0 * * *"  # Daily
      rate_limit:
        requests: 10
        per_seconds: 60
        
    extraction:
      type: table
      table_selector: ".contracts-table, .procurement-table, table"
      row_selector: "tbody tr"
      fields:
        - name: contract_number
          selector: "td:nth-child(1)"
          type: text
        - name: vendor_name
          selector: "td:nth-child(2)"
          type: text
        - name: title
          selector: "td:nth-child(3)"
          type: text
        - name: amount
          selector: "td:nth-child(4)"
          type: currency
        - name: start_date
          selector: "td:nth-child(5)"
          type: date
        - name: end_date
          selector: "td:nth-child(6)"
          type: date
        - name: status
          selector: "td:nth-child(7)"
          type: text
      pagination:
        type: click
        next_button: ".pagination-next, a[rel='next']"
        max_pages: 50
        delay_ms: 1000

    normalization:
      record_type: contract
      mapping:
        contract_number: contract_number
        vendor_name: vendor.name
        title: title
        amount: amount
        start_date: start_date
        end_date: end_date
        status: status
    
    enabled: true
    priority: 8
    tags:
      - contracts
      - procurement
      - vendors

  # City Council Meetings - Using CivicPlus template
  - id: miami-meetings
    name: "Miami City Council Meetings"
    description: "City Council meeting agendas, minutes, and videos"
    data_category: meetings
    coverage_scope: single_city
    
    access:
      base_url: "https://www.miamigov.com/Government/City-Commission/Agendas-Minutes"
      method: browser
      
    crawl:
      schedule: "0 0 * * 1"  # Weekly on Monday
      rate_limit:
        requests: 5
        per_seconds: 60
    
    # Using platform template with overrides
    platform:
      detected: civicplus
      template: civicplus-meetings
      overrides:
        extraction:
          table_selector: "#meeting-archive, .meeting-list"

    normalization:
      record_type: meeting
      mapping:
        meeting_date: date
        meeting_type: body_name
        agenda_url: agenda_document_url
        minutes_url: minutes_document_url
    
    enabled: true
    priority: 6
    tags:
      - meetings
      - city-council
      - agendas
      - minutes

  # City Employee Salaries
  - id: miami-salaries
    name: "City of Miami Employee Salaries"
    description: "Public employee salary and compensation data"
    data_category: employment
    coverage_scope: single_city
    
    access:
      base_url: "https://www.miamigov.com/Government/Financial-Transparency/Employee-Salaries"
      method: browser
      
    crawl:
      schedule: "0 0 1 1,7 *"  # Twice yearly (Jan and July)
      rate_limit:
        requests: 5
        per_seconds: 60
        
    extraction:
      type: table
      table_selector: ".salary-table, #employee-salaries, table"
      row_selector: "tbody tr"
      fields:
        - name: employee_name
          selector: "td:nth-child(1)"
          type: text
        - name: job_title
          selector: "td:nth-child(2)"
          type: text
        - name: department
          selector: "td:nth-child(3)"
          type: text
        - name: base_salary
          selector: "td:nth-child(4)"
          type: currency
        - name: overtime
          selector: "td:nth-child(5)"
          type: currency
        - name: total_compensation
          selector: "td:nth-child(6)"
          type: currency
        - name: hire_date
          selector: "td:nth-child(7)"
          type: date
      pagination:
        type: click
        next_button: ".next-page, .pagination .next"
        max_pages: 100
        delay_ms: 1500

    normalization:
      record_type: employment
      mapping:
        employee_name: person.name
        job_title: position_title
        department: department
        base_salary: base_salary
        overtime: overtime_pay
        total_compensation: total_compensation
        hire_date: start_date
    
    enabled: true
    priority: 5
    tags:
      - employment
      - salaries
      - transparency

  # Miami Beach (nearby city example using Granicus)
  - id: miami-beach-meetings
    name: "Miami Beach City Commission Meetings"
    description: "Commission meeting agendas and minutes via Legistar"
    data_category: meetings
    coverage_scope: single_city
    
    access:
      base_url: "https://miamibeach.legistar.com/Calendar.aspx"
      method: browser
      
    crawl:
      schedule: "0 0 * * 1"
      rate_limit:
        requests: 5
        per_seconds: 60
    
    platform:
      detected: granicus
      template: granicus-meetings

    normalization:
      record_type: meeting
      mapping:
        meeting_date: date
        body_name: body_name
        agenda_url: agenda_document_url
        minutes_url: minutes_document_url
        video_url: video_url
    
    enabled: true
    priority: 6
    tags:
      - meetings
      - commission
      - granicus
```

Create directory placeholder for additional regions:

```bash
# Create the directory structure (run this during setup)
mkdir -p apps/discovery/src/config/regions/us/florida
mkdir -p apps/discovery/src/config/platforms
```

**Acceptance criteria:**
- [ ] US country config loads successfully
- [ ] Florida state config includes statewide election and corporation sources
- [ ] Miami city config demonstrates multiple source types
- [ ] Platform template references work correctly
- [ ] All sample configs pass validation
- [ ] Configs demonstrate different extraction types (table, document_list, search_form)

---

### Step 9: Unit Tests

Create `apps/discovery/src/__tests__/schemas/source.schema.test.ts`:

```typescript
// apps/discovery/src/__tests__/schemas/source.schema.test.ts

import { describe, it, expect } from 'vitest';
import {
  sourceSchema,
  dataCategorySchema,
  accessMethodSchema,
  type SourceConfig,
} from '../../config/schemas/source.schema.js';

describe('sourceSchema', () => {
  const validSource: SourceConfig = {
    id: 'test-source',
    name: 'Test Source',
    data_category: 'contracts',
    access: {
      base_url: 'https://example.gov/contracts',
      method: 'http',
    },
  };

  it('should validate a minimal valid source', () => {
    const result = sourceSchema.safeParse(validSource);
    expect(result.success).toBe(true);
  });

  it('should validate a complete source with all fields', () => {
    const complete: SourceConfig = {
      ...validSource,
      description: 'Test description',
      coverage_scope: 'single_city',
      crawl: {
        schedule: '0 0 * * *',
        rate_limit: { requests: 10, per_seconds: 60 },
        retry: { max_attempts: 3, delay_ms: 1000 },
        timeout_ms: 30000,
      },
      extraction: {
        type: 'table',
        table_selector: '.contracts',
        fields: [
          { name: 'title', selector: 'td:nth-child(1)', type: 'text' },
        ],
      },
      normalization: {
        record_type: 'contract',
        mapping: { title: 'title' },
      },
      enabled: true,
      priority: 5,
      tags: ['contracts'],
    };

    const result = sourceSchema.safeParse(complete);
    expect(result.success).toBe(true);
  });

  it('should reject invalid source ID format', () => {
    const invalid = {
      ...validSource,
      id: 'Invalid ID with Spaces',
    };

    const result = sourceSchema.safeParse(invalid);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain('lowercase alphanumeric');
  });

  it('should reject invalid URL', () => {
    const invalid = {
      ...validSource,
      access: {
        base_url: 'not-a-url',
        method: 'http',
      },
    };

    const result = sourceSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('should reject invalid data category', () => {
    const invalid = {
      ...validSource,
      data_category: 'invalid-category',
    };

    const result = sourceSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('should apply default values', () => {
    const result = sourceSchema.parse(validSource);
    expect(result.enabled).toBe(true);
    expect(result.priority).toBe(5);
    expect(result.coverage_scope).toBe('single_city');
  });
});

describe('dataCategorySchema', () => {
  it('should accept valid categories', () => {
    const categories = [
      'elections', 'contributions', 'budget', 'contracts',
      'meetings', 'employment', 'lobbying', 'permits', 'property', 'other'
    ];

    for (const category of categories) {
      expect(dataCategorySchema.safeParse(category).success).toBe(true);
    }
  });

  it('should reject invalid category', () => {
    expect(dataCategorySchema.safeParse('invalid').success).toBe(false);
  });
});

describe('accessMethodSchema', () => {
  it('should accept valid methods', () => {
    expect(accessMethodSchema.safeParse('http').success).toBe(true);
    expect(accessMethodSchema.safeParse('browser').success).toBe(true);
    expect(accessMethodSchema.safeParse('api').success).toBe(true);
  });

  it('should reject invalid method', () => {
    expect(accessMethodSchema.safeParse('invalid').success).toBe(false);
  });
});
```

Create `apps/discovery/src/__tests__/schemas/region.schema.test.ts`:

```typescript
// apps/discovery/src/__tests__/schemas/region.schema.test.ts

import { describe, it, expect } from 'vitest';
import {
  regionConfigSchema,
  regionTypeSchema,
  regionMetadataSchema,
  type RegionConfig,
} from '../../config/schemas/region.schema.js';

describe('regionConfigSchema', () => {
  const validRegion: RegionConfig = {
    region: {
      name: 'Miami',
      type: 'city',
      parent: 'US-FL',
    },
  };

  it('should validate a minimal region', () => {
    const result = regionConfigSchema.safeParse(validRegion);
    expect(result.success).toBe(true);
  });

  it('should validate a complete region with sources', () => {
    const complete: RegionConfig = {
      region: {
        name: 'Miami',
        type: 'city',
        parent: 'US-FL',
        iso_code: 'US-FL-MIA',
        population: 442241,
        county: 'Miami-Dade',
        website: 'https://www.miamigov.com',
        timezone: 'America/New_York',
      },
      sources: [
        {
          id: 'miami-contracts',
          name: 'Miami Contracts',
          data_category: 'contracts',
          access: {
            base_url: 'https://miamigov.com/contracts',
            method: 'http',
          },
        },
      ],
    };

    const result = regionConfigSchema.safeParse(complete);
    expect(result.success).toBe(true);
  });

  it('should reject invalid region type', () => {
    const invalid = {
      region: {
        name: 'Test',
        type: 'invalid',
      },
    };

    const result = regionConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('should reject invalid website URL', () => {
    const invalid = {
      region: {
        ...validRegion.region,
        website: 'not-a-url',
      },
    };

    const result = regionConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });
});

describe('regionTypeSchema', () => {
  it('should accept valid region types', () => {
    const types = ['country', 'state', 'county', 'city', 'district'];

    for (const type of types) {
      expect(regionTypeSchema.safeParse(type).success).toBe(true);
    }
  });

  it('should reject invalid type', () => {
    expect(regionTypeSchema.safeParse('invalid').success).toBe(false);
  });
});
```

Create `apps/discovery/src/__tests__/config/loader.test.ts`:

```typescript
// apps/discovery/src/__tests__/config/loader.test.ts

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';
import { ConfigLoader, resetConfigLoader } from '../../config/loader.js';

describe('ConfigLoader', () => {
  const testBasePath = join(process.cwd(), 'test-config-temp');
  const regionsPath = join(testBasePath, 'regions');
  const platformsPath = join(testBasePath, 'platforms');

  beforeEach(() => {
    // Create test directory structure
    mkdirSync(join(regionsPath, 'us', 'florida'), { recursive: true });
    mkdirSync(platformsPath, { recursive: true });

    // Create minimal platform template
    writeFileSync(join(platformsPath, 'civicplus.template.yaml'), `
name: CivicPlus
version: "1.0.0"
detection:
  indicators:
    - html_contains: "civicplus"
  min_matches: 1
templates:
  civicplus-meetings:
    extraction:
      type: table
      table_selector: ".meetings"
      fields:
        - name: date
          selector: "td:nth-child(1)"
          type: date
`);

    // Create test region configs
    writeFileSync(join(regionsPath, 'us', '_us.yaml'), `
region:
  name: United States
  type: country
  iso_code: US
sources: []
`);

    writeFileSync(join(regionsPath, 'us', 'florida', '_state.yaml'), `
region:
  name: Florida
  type: state
  iso_code: US-FL
  parent: US
sources:
  - id: fl-test-source
    name: Florida Test
    data_category: other
    access:
      base_url: https://example.gov
      method: http
`);

    writeFileSync(join(regionsPath, 'us', 'florida', 'miami.yaml'), `
region:
  name: Miami
  type: city
  parent: US-FL
  population: 442241
sources:
  - id: miami-contracts
    name: Miami Contracts
    data_category: contracts
    access:
      base_url: https://miamigov.com/contracts
      method: http
`);

    resetConfigLoader();
  });

  afterEach(() => {
    rmSync(testBasePath, { recursive: true, force: true });
    resetConfigLoader();
  });

  it('should load all region configs', async () => {
    const loader = new ConfigLoader(testBasePath);
    const { regions, sources } = await loader.loadAll();

    expect(regions.size).toBeGreaterThan(0);
    expect(sources.size).toBeGreaterThan(0);
  });

  it('should generate correct region IDs', async () => {
    const loader = new ConfigLoader(testBasePath);
    await loader.loadAll();

    const usRegion = loader.getRegion('us');
    const flRegion = loader.getRegion('us-florida');
    const miamiRegion = loader.getRegion('us-florida-miami');

    expect(usRegion).toBeDefined();
    expect(usRegion?.name).toBe('United States');

    expect(flRegion).toBeDefined();
    expect(flRegion?.name).toBe('Florida');

    expect(miamiRegion).toBeDefined();
    expect(miamiRegion?.name).toBe('Miami');
  });

  it('should get sources for a region', async () => {
    const loader = new ConfigLoader(testBasePath);
    await loader.loadAll();

    const sources = loader.getSourcesForRegion('us-florida-miami');
    expect(sources).toHaveLength(1);
    expect(sources[0].id).toBe('miami-contracts');
  });

  it('should validate source configuration', async () => {
    const loader = new ConfigLoader(testBasePath);
    await loader.loadAll();

    const validResult = loader.validateSource({
      id: 'test-source',
      name: 'Test',
      data_category: 'contracts',
      access: { base_url: 'https://example.com', method: 'http' },
    });

    expect(validResult.valid).toBe(true);

    const invalidResult = loader.validateSource({
      id: 'Invalid ID',
      name: 'Test',
    });

    expect(invalidResult.valid).toBe(false);
    expect(invalidResult.errors.length).toBeGreaterThan(0);
  });

  it('should build region hierarchy tree', async () => {
    const loader = new ConfigLoader(testBasePath);
    await loader.loadAll();

    const tree = loader.buildRegionTree();
    expect(tree.length).toBeGreaterThan(0);
  });
});
```

Create `apps/discovery/src/__tests__/finders/platform-detector.test.ts`:

```typescript
// apps/discovery/src/__tests__/finders/platform-detector.test.ts

import { describe, it, expect } from 'vitest';
import { PlatformDetector } from '../../finders/platform-detector.js';

describe('PlatformDetector', () => {
  it('should detect CivicPlus from HTML content', () => {
    const detector = new PlatformDetector();
    
    const context = {
      url: 'https://www.example.gov',
      html: '<html><body class="cp-main">CivicPlus powered site</body></html>',
      headers: {},
    };

    const result = detector.detectFromContext(context);
    
    expect(result.platform).toBe('civicplus');
    expect(result.confidence).toBeGreaterThan(0);
    expect(result.matched_indicators.length).toBeGreaterThan(0);
  });

  it('should detect Granicus from URL', () => {
    const detector = new PlatformDetector();
    
    const context = {
      url: 'https://city.legistar.com/Calendar.aspx',
      html: '<html><body>Legistar content</body></html>',
      headers: {},
    };

    const result = detector.detectFromContext(context);
    
    expect(result.platform).toBe('granicus');
    expect(result.matched_indicators).toContain('url_contains:legistar.com');
  });

  it('should detect OpenGov from content', () => {
    const detector = new PlatformDetector();
    
    const context = {
      url: 'https://city.opengov.com/budget',
      html: '<html><body>OpenGov platform</body></html>',
      headers: {},
    };

    const result = detector.detectFromContext(context);
    
    expect(result.platform).toBe('opengov');
  });

  it('should return null for unknown platforms', () => {
    const detector = new PlatformDetector();
    
    const context = {
      url: 'https://www.example.com',
      html: '<html><body>Regular website</body></html>',
      headers: {},
    };

    const result = detector.detectFromContext(context);
    
    expect(result.platform).toBeNull();
    expect(result.confidence).toBe(0);
  });

  it('should return available templates for detected platform', () => {
    const detector = new PlatformDetector();
    
    const context = {
      url: 'https://www.civicplus.com',
      html: '<html><body>CivicPlus</body></html>',
      headers: {},
    };

    const result = detector.detectFromContext(context);
    
    expect(result.available_templates.length).toBeGreaterThan(0);
    expect(result.available_templates).toContain('civicplus-meetings');
  });
});
```

Create `apps/discovery/src/__tests__/finders/path-finder.test.ts`:

```typescript
// apps/discovery/src/__tests__/finders/path-finder.test.ts

import { describe, it, expect } from 'vitest';
import { PathFinder, COMMON_PATHS } from '../../finders/path-finder.js';

describe('PathFinder', () => {
  it('should have paths defined for all categories', () => {
    const categories = ['meetings', 'budget', 'contracts', 'documents', 'officials'];
    
    for (const category of categories) {
      expect(COMMON_PATHS[category]).toBeDefined();
      expect(COMMON_PATHS[category].length).toBeGreaterThan(0);
    }
  });

  it('should group results by category', () => {
    const finder = new PathFinder();
    
    const results = [
      { path: '/agendas', url: 'https://example.gov/agendas', found: true, statusCode: 200, contentType: 'text/html', redirectedTo: null, category: 'meetings' },
      { path: '/budget', url: 'https://example.gov/budget', found: true, statusCode: 200, contentType: 'text/html', redirectedTo: null, category: 'budget' },
      { path: '/contracts', url: 'https://example.gov/contracts', found: false, statusCode: 404, contentType: null, redirectedTo: null, category: 'contracts' },
    ];

    const grouped = finder.groupByCategory(results);
    
    expect(grouped.meetings).toHaveLength(1);
    expect(grouped.budget).toHaveLength(1);
    expect(grouped.contracts).toBeUndefined(); // Not found paths excluded
  });
});
```

Create `apps/discovery/src/__tests__/validators/config-validator.test.ts`:

```typescript
// apps/discovery/src/__tests__/validators/config-validator.test.ts

import { describe, it, expect } from 'vitest';
import { ConfigValidator } from '../../validators/config-validator.js';

describe('ConfigValidator', () => {
  const validator = new ConfigValidator();

  describe('validateSource', () => {
    it('should validate a valid source', () => {
      const source = {
        id: 'test-source',
        name: 'Test Source',
        data_category: 'contracts',
        access: {
          base_url: 'https://example.gov',
          method: 'http',
        },
      };

      const result = validator.validateSource(source);
      
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should return errors for invalid source', () => {
      const source = {
        id: 'Invalid ID',
        name: '',
        data_category: 'invalid',
        access: {
          base_url: 'not-a-url',
          method: 'invalid',
        },
      };

      const result = validator.validateSource(source);
      
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should warn about missing extraction config', () => {
      const source = {
        id: 'test-source',
        name: 'Test',
        data_category: 'contracts',
        access: {
          base_url: 'https://example.gov',
          method: 'http',
        },
      };

      const result = validator.validateSource(source);
      
      expect(result.warnings).toContain('Source has no extraction config and no platform template');
    });

    it('should warn about browser method with JSON extraction', () => {
      const source = {
        id: 'test-source',
        name: 'Test',
        data_category: 'contracts',
        access: {
          base_url: 'https://example.gov/api',
          method: 'browser',
        },
        extraction: {
          type: 'json',
          fields: [{ name: 'id', path: '$.id', type: 'text' }],
        },
      };

      const result = validator.validateSource(source);
      
      expect(result.warnings).toContain('Using browser method for JSON extraction is inefficient');
    });
  });

  describe('validateRegion', () => {
    it('should validate a valid region', () => {
      const region = {
        region: {
          name: 'Miami',
          type: 'city',
          parent: 'US-FL',
        },
        sources: [
          {
            id: 'miami-contracts',
            name: 'Miami Contracts',
            data_category: 'contracts',
            access: { base_url: 'https://miamigov.com', method: 'http' },
          },
        ],
      };

      const result = validator.validateRegion(region);
      
      expect(result.valid).toBe(true);
    });

    it('should detect duplicate source IDs', () => {
      const region = {
        region: { name: 'Miami', type: 'city' },
        sources: [
          { id: 'same-id', name: 'Source 1', data_category: 'contracts', access: { base_url: 'https://example.gov/1', method: 'http' } },
          { id: 'same-id', name: 'Source 2', data_category: 'budget', access: { base_url: 'https://example.gov/2', method: 'http' } },
        ],
      };

      const result = validator.validateRegion(region);
      
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.code === 'duplicate_id')).toBe(true);
    });

    it('should warn about missing website for city', () => {
      const region = {
        region: { name: 'Miami', type: 'city' },
      };

      const result = validator.validateRegion(region);
      
      expect(result.warnings).toContain('City/county region should have a website URL');
    });
  });
});
```

**Acceptance criteria:**
- [ ] Source schema tests cover valid and invalid configurations
- [ ] Region schema tests validate hierarchy and sources
- [ ] Config loader tests verify loading and ID generation
- [ ] Platform detector tests verify pattern matching
- [ ] Path finder tests verify category grouping
- [ ] Validator tests cover error and warning detection
- [ ] `pnpm --filter @civitas/discovery test:unit` passes

---

### Step 10: Integration Tests

Create `apps/discovery/src/__tests__/integration/api.test.ts`:

```typescript
// apps/discovery/src/__tests__/integration/api.test.ts

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { mkdirSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';
import { createServer } from '../../api/server.js';
import { resetConfigLoader } from '../../config/loader.js';

describe('Discovery API', () => {
  let server: FastifyInstance;
  const testBasePath = join(process.cwd(), 'test-api-config-temp');

  beforeAll(async () => {
    // Setup test configuration
    const regionsPath = join(testBasePath, 'regions', 'us', 'florida');
    const platformsPath = join(testBasePath, 'platforms');

    mkdirSync(regionsPath, { recursive: true });
    mkdirSync(platformsPath, { recursive: true });

    // Create platform template
    writeFileSync(join(platformsPath, 'civicplus.template.yaml'), `
name: CivicPlus
version: "1.0.0"
detection:
  indicators:
    - html_contains: "civicplus"
  min_matches: 1
templates:
  civicplus-meetings:
    extraction:
      type: table
      table_selector: ".meetings"
      fields:
        - name: date
          selector: "td:nth-child(1)"
          type: date
`);

    // Create test region
    writeFileSync(join(regionsPath, 'miami.yaml'), `
region:
  name: Miami
  type: city
  parent: US-FL
  population: 442241
  website: https://www.miamigov.com
sources:
  - id: miami-contracts
    name: Miami Contracts
    data_category: contracts
    access:
      base_url: https://miamigov.com/contracts
      method: http
  - id: miami-budget
    name: Miami Budget
    data_category: budget
    access:
      base_url: https://miamigov.com/budget
      method: browser
`);

    // Set config path for test
    process.env.CONFIG_BASE_PATH = testBasePath;
    resetConfigLoader();

    server = await createServer();
  });

  afterAll(async () => {
    await server.close();
    rmSync(testBasePath, { recursive: true, force: true });
    delete process.env.CONFIG_BASE_PATH;
    resetConfigLoader();
  });

  describe('Health Endpoints', () => {
    it('GET /health should return service status', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/health',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.status).toBe('ok');
      expect(body.service).toBe('discovery');
      expect(body.stats).toBeDefined();
    });

    it('GET /ready should return ready status', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/ready',
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).ready).toBe(true);
    });
  });

  describe('Region Endpoints', () => {
    it('GET /api/regions should list all regions', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/regions',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.regions).toBeDefined();
      expect(body.total).toBeGreaterThan(0);
    });

    it('GET /api/regions/:regionId should return specific region', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/regions/us-florida-miami',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.region).toBeDefined();
      expect(body.region.name).toBe('Miami');
    });

    it('GET /api/regions/:regionId should return 404 for unknown region', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/regions/unknown-region',
      });

      expect(response.statusCode).toBe(404);
    });

    it('GET /api/regions/:regionId/sources should return region sources', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/regions/us-florida-miami/sources',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.sources).toBeDefined();
      expect(body.sources.length).toBe(2);
    });
  });

  describe('Source Endpoints', () => {
    it('GET /api/sources should list all sources', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/sources',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.sources).toBeDefined();
      expect(body.total).toBeGreaterThan(0);
    });

    it('GET /api/sources should filter by category', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/sources?category=contracts',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.sources.every((s: any) => s.dataCategory === 'contracts')).toBe(true);
    });
  });

  describe('Validation Endpoints', () => {
    it('POST /api/validate/source should validate valid source', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/validate/source',
        payload: {
          source: {
            id: 'test-source',
            name: 'Test Source',
            data_category: 'contracts',
            access: { base_url: 'https://example.gov', method: 'http' },
          },
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.valid).toBe(true);
    });

    it('POST /api/validate/source should return errors for invalid source', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/validate/source',
        payload: {
          source: {
            id: 'Invalid ID',
            name: '',
          },
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.valid).toBe(false);
      expect(body.errors.length).toBeGreaterThan(0);
    });

    it('POST /api/validate/region should validate region config', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/validate/region',
        payload: {
          region: {
            region: { name: 'Test City', type: 'city' },
            sources: [],
          },
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.valid).toBe(true);
    });
  });

  describe('Discovery Endpoints', () => {
    it('POST /api/discover/platform should detect platform', async () => {
      // Note: This test would need a mock server in real scenario
      const response = await server.inject({
        method: 'POST',
        url: '/api/discover/platform',
        payload: {
          url: 'https://httpbin.org/html',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.detection).toBeDefined();
    });

    it('POST /api/discover/paths should find paths', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/discover/paths',
        payload: {
          baseUrl: 'https://httpbin.org',
          categories: ['meetings'],
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.paths).toBeDefined();
      expect(body.totalChecked).toBeGreaterThan(0);
    });
  });
});
```

Create `apps/discovery/Dockerfile`:

```dockerfile
# apps/discovery/Dockerfile

FROM node:20-alpine AS base

RUN corepack enable && corepack prepare pnpm@8.15.0 --activate

WORKDIR /app

# Install dependencies
FROM base AS deps

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/discovery/package.json ./apps/discovery/
COPY packages/types/package.json ./packages/types/
COPY packages/config/package.json ./packages/config/
COPY packages/utils/package.json ./packages/utils/
COPY packages/queue/package.json ./packages/queue/

RUN pnpm install --frozen-lockfile

# Build
FROM base AS builder

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/discovery/node_modules ./apps/discovery/node_modules
COPY --from=deps /app/packages ./packages
COPY . .

RUN pnpm --filter @civitas/types build
RUN pnpm --filter @civitas/config build
RUN pnpm --filter @civitas/utils build
RUN pnpm --filter @civitas/queue build
RUN pnpm --filter @civitas/discovery build

# Production
FROM base AS runner

ENV NODE_ENV=production

COPY --from=builder /app/apps/discovery/dist ./apps/discovery/dist
COPY --from=builder /app/apps/discovery/src/config ./apps/discovery/src/config
COPY --from=builder /app/apps/discovery/package.json ./apps/discovery/
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/node_modules ./node_modules

WORKDIR /app/apps/discovery

EXPOSE 3002

CMD ["node", "dist/index.js"]
```

**Acceptance criteria:**
- [ ] Integration tests cover all API endpoints
- [ ] Health, region, source, validation, and discovery routes tested
- [ ] Tests handle 404 for unknown resources
- [ ] Validation endpoint tests verify error responses
- [ ] Dockerfile builds successfully
- [ ] `pnpm --filter @civitas/discovery test:integration` passes
- [ ] Test coverage > 60%

---

## Completion Criteria

Before marking this phase complete, verify:

### Build & Lint
- [ ] `pnpm --filter @civitas/discovery build` succeeds
- [ ] `pnpm --filter @civitas/discovery lint` passes
- [ ] No TypeScript errors

### Tests
- [ ] `pnpm --filter @civitas/discovery test` passes
- [ ] Unit tests cover schemas, loader, finders, and validators
- [ ] Integration tests cover all API endpoints
- [ ] Test coverage meets minimum threshold (60%)

### Runtime
- [ ] Service starts without errors: `pnpm --filter @civitas/discovery dev`
- [ ] Loads all sample configurations (US, Florida, Miami)
- [ ] API responds to health checks
- [ ] Platform detection works for known platforms

### Docker
- [ ] `docker build -f apps/discovery/Dockerfile -t civitas-discovery .` succeeds
- [ ] Container starts and connects to services
- [ ] Configuration files are correctly mounted

### Manual Verification

Test the complete flow:

```bash
# 1. Start infrastructure
docker compose up -d postgres redis

# 2. Start Storage service (required for sync)
pnpm --filter @civitas/storage dev

# 3. Start Fetcher service (required for test crawls)
pnpm --filter @civitas/fetcher dev

# 4. Start Discovery service
pnpm --filter @civitas/discovery dev

# 5. Verify health
curl http://localhost:3002/health

# 6. List regions
curl http://localhost:3002/api/regions

# 7. Get Miami sources
curl http://localhost:3002/api/regions/us-florida-miami/sources

# 8. Validate a source config
curl -X POST http://localhost:3002/api/validate/source \
  -H "Content-Type: application/json" \
  -d '{
    "source": {
      "id": "test-source",
      "name": "Test",
      "data_category": "contracts",
      "access": {"base_url": "https://example.gov", "method": "http"}
    }
  }'

# 9. Detect platform for a known site
curl -X POST http://localhost:3002/api/discover/platform \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.miamigov.com"}'

# 10. Test a source (dry run)
curl -X POST http://localhost:3002/api/sources/us-florida-miami:miami-contracts/test \
  -H "Content-Type: application/json" \
  -d '{"dryRun": true}'
```

---

## Handoff to Next Phase

### What This Phase Delivers
- Complete Discovery service with YAML-based configuration management
- Zod schemas for validating source and region configurations
- Platform templates for CivicPlus, Granicus, OpenGov, and Tyler
- Template inheritance and override mechanism
- Auto-discovery tools for platform detection, path finding, and content probing
- Configuration validation and source testing via Fetcher
- Fastify API for configuration management
- Sample configurations for Florida and Miami
- Docker container ready for deployment

### What Phase 4 (Entity Resolution) Needs
The Entity Resolution service will use Discovery configurations to:
1. Understand source metadata for matching context (region, data category)
2. Access normalization mappings for field standardization
3. Use region hierarchy for geographic entity resolution

### Dependencies for Phase 4
- Discovery service must be running to provide source metadata
- Storage service must have regions and sources synced
- Extracted records from Fetcher available for entity matching

### Recommended Next Steps
1. Start Phase 4 (Entity Resolution)
2. Implement name matching algorithms (Jaro-Winkler, Soundex, Metaphone)
3. Build deduplication logic for people and organizations
4. Create relationship discovery for donor-contractor matches

---