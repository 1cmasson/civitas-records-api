# Phase 0: Foundation

## Overview

This phase establishes the complete project foundation including the monorepo structure, Docker infrastructure, database schema, and all shared packages. Everything built in subsequent phases depends on this foundation being correctly implemented.

**Estimated effort:** 4-6 hours  
**Prerequisites:** None (this is the first phase)

---

## Scope

### In Scope
- Turborepo + pnpm monorepo initialization
- Docker Compose configuration (PostgreSQL 16 + Redis 7)
- Complete database schema (all migrations)
- Shared packages: `@civitas/types`, `@civitas/config`, `@civitas/db`, `@civitas/queue`, `@civitas/utils`
- Base TypeScript configuration
- ESLint + Prettier configuration
- Basic GitHub Actions CI workflow
- Environment variable management

### Out of Scope
- Application services (fetcher, discovery, storage) - these are Phase 1-3
- Entity resolution logic - Phase 4
- Anomaly detection logic - Phase 5
- Production deployment configuration - Phase 6

---

## Technology Stack Reference

| Component | Technology | Version |
|-----------|------------|---------|
| Runtime | Node.js | 20.x LTS |
| Language | TypeScript | 5.x |
| Package Manager | pnpm | 8.x |
| Monorepo | Turborepo | 2.x |
| Database | PostgreSQL | 16 |
| Cache/Queue | Redis | 7 |
| ORM | Drizzle | Latest |
| Queue Library | BullMQ | Latest |
| Container | Docker + Compose | Latest |

---

## Project Structure

After completing this phase, the project structure will be:

```
civitas-records/
├── .github/
│   └── workflows/
│       └── ci.yml
├── apps/
│   └── .gitkeep                    # Placeholder for Phase 1-3
├── packages/
│   ├── types/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── regions.ts
│   │       ├── sources.ts
│   │       ├── documents.ts
│   │       ├── crawl-jobs.ts
│   │       ├── extracted-records.ts
│   │       └── entities/
│   │           ├── index.ts
│   │           ├── person.ts
│   │           ├── organization.ts
│   │           ├── contribution.ts
│   │           ├── contract.ts
│   │           ├── budget.ts
│   │           ├── meeting.ts
│   │           └── employment.ts
│   ├── config/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── env.ts
│   │       ├── constants.ts
│   │       └── defaults.ts
│   ├── db/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── drizzle.config.ts
│   │   └── src/
│   │       ├── index.ts
│   │       ├── client.ts
│   │       ├── migrate.ts
│   │       ├── schema/
│   │       │   ├── index.ts
│   │       │   ├── regions.ts
│   │       │   ├── sources.ts
│   │       │   ├── documents.ts
│   │       │   ├── people.ts
│   │       │   ├── organizations.ts
│   │       │   ├── elections.ts
│   │       │   ├── contributions.ts
│   │       │   ├── budgets.ts
│   │       │   ├── contracts.ts
│   │       │   ├── employment.ts
│   │       │   ├── meetings.ts
│   │       │   ├── relationships.ts
│   │       │   └── anomalies.ts
│   │       └── migrations/
│   │           └── 0000_initial.sql
│   ├── queue/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── client.ts
│   │       ├── queues.ts
│   │       └── types.ts
│   └── utils/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── logger.ts
│           ├── hash.ts
│           ├── retry.ts
│           ├── date.ts
│           └── money.ts
├── infrastructure/
│   ├── postgres/
│   │   └── init.sql
│   └── redis/
│       └── redis.conf
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
├── tsconfig.base.json
├── .eslintrc.js
├── .prettierrc
├── .env.example
├── .gitignore
└── docs/
    ├── architecture.md
    ├── PHASES.md
    └── phase-0-foundation.md
```

---

## Implementation Steps

### Step 1: Initialize Monorepo Root

Create the root `package.json`:

```json
{
  "name": "civitas-records",
  "version": "0.1.0",
  "private": true,
  "description": "Public records for public interest - tracking money in local politics",
  "scripts": {
    "build": "turbo build",
    "dev": "turbo dev",
    "lint": "turbo lint",
    "test": "turbo test",
    "test:unit": "turbo test:unit",
    "test:integration": "turbo test:integration",
    "format": "prettier --write \"**/*.{ts,tsx,js,jsx,json,md}\"",
    "format:check": "prettier --check \"**/*.{ts,tsx,js,jsx,json,md}\"",
    "db:generate": "pnpm --filter @civitas/db generate",
    "db:migrate": "pnpm --filter @civitas/db migrate",
    "db:studio": "pnpm --filter @civitas/db studio",
    "docker:up": "docker compose up -d",
    "docker:down": "docker compose down",
    "docker:logs": "docker compose logs -f",
    "clean": "turbo clean && rm -rf node_modules"
  },
  "devDependencies": {
    "@types/node": "^20.10.0",
    "eslint": "^8.55.0",
    "prettier": "^3.1.0",
    "turbo": "^2.0.0",
    "typescript": "^5.3.0",
    "vitest": "^1.0.0"
  },
  "packageManager": "pnpm@8.15.0",
  "engines": {
    "node": ">=20.0.0",
    "pnpm": ">=8.0.0"
  }
}
```

Create `pnpm-workspace.yaml`:

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

Create `turbo.json`:

```json
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": [".env"],
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "test": {
      "dependsOn": ["^build"],
      "outputs": ["coverage/**"]
    },
    "test:unit": {
      "dependsOn": ["^build"],
      "outputs": ["coverage/**"]
    },
    "test:integration": {
      "dependsOn": ["^build"],
      "outputs": ["coverage/**"]
    },
    "clean": {
      "cache": false
    }
  }
}
```

**Acceptance criteria:**
- [ ] `pnpm install` runs without errors
- [ ] `pnpm build` runs (may have no output yet)

---

### Step 2: TypeScript Configuration

Create `tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2022"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noPropertyAccessFromIndexSignature": true,
    "exactOptionalPropertyTypes": true
  },
  "exclude": ["node_modules", "dist"]
}
```

**Acceptance criteria:**
- [ ] TypeScript config validates with `tsc --showConfig`

---

### Step 3: ESLint and Prettier

Create `.eslintrc.js`:

```javascript
module.exports = {
  root: true,
  env: {
    node: true,
    es2022: true,
  },
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:@typescript-eslint/recommended-requiring-type-checking',
    'prettier',
  ],
  rules: {
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/no-explicit-any': 'warn',
    'no-console': ['warn', { allow: ['warn', 'error'] }],
  },
  ignorePatterns: ['dist', 'node_modules', '*.js'],
};
```

Create `.prettierrc`:

```json
{
  "semi": true,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5",
  "printWidth": 100,
  "bracketSpacing": true
}
```

Add ESLint dependencies to root `package.json` devDependencies:

```json
{
  "@typescript-eslint/eslint-plugin": "^6.13.0",
  "@typescript-eslint/parser": "^6.13.0",
  "eslint-config-prettier": "^9.1.0"
}
```

**Acceptance criteria:**
- [ ] `pnpm lint` runs without configuration errors
- [ ] `pnpm format:check` runs

---

### Step 4: Environment Configuration

Create `.env.example`:

```bash
# Database
DATABASE_URL=postgresql://civitas:civitas_dev@localhost:5432/civitas_records
POSTGRES_USER=civitas
POSTGRES_PASSWORD=civitas_dev
POSTGRES_DB=civitas_records

# Redis
REDIS_URL=redis://localhost:6379

# Application
NODE_ENV=development
LOG_LEVEL=debug

# Optional: API Keys (for future use)
# OPENAI_API_KEY=
```

Create `.gitignore`:

```gitignore
# Dependencies
node_modules/
.pnpm-store/

# Build outputs
dist/
*.tsbuildinfo

# Environment
.env
.env.local
.env.*.local

# IDE
.idea/
.vscode/
*.swp
*.swo

# OS
.DS_Store
Thumbs.db

# Logs
logs/
*.log
npm-debug.log*

# Testing
coverage/
.nyc_output/

# Turbo
.turbo/

# Docker
docker-compose.override.yml
```

**Acceptance criteria:**
- [ ] `.env.example` documents all required variables
- [ ] `.gitignore` excludes sensitive files

---

### Step 5: Docker Configuration

Create `docker-compose.yml`:

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: civitas-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-civitas}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-civitas_dev}
      POSTGRES_DB: ${POSTGRES_DB:-civitas_records}
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./infrastructure/postgres/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-civitas} -d ${POSTGRES_DB:-civitas_records}"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: civitas-redis
    restart: unless-stopped
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
      - ./infrastructure/redis/redis.conf:/usr/local/etc/redis/redis.conf:ro
    command: redis-server /usr/local/etc/redis/redis.conf
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
  redis_data:
```

Create `infrastructure/postgres/init.sql`:

```sql
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Create schemas for organization
CREATE SCHEMA IF NOT EXISTS civitas;

-- Set default search path
ALTER DATABASE civitas_records SET search_path TO civitas, public;
```

Create `infrastructure/redis/redis.conf`:

```conf
# Redis configuration for Civitas Records

# Network
bind 0.0.0.0
port 6379
protected-mode no

# Memory
maxmemory 256mb
maxmemory-policy allkeys-lru

# Persistence (AOF for durability)
appendonly yes
appendfsync everysec

# Logging
loglevel notice
```

**Acceptance criteria:**
- [ ] `docker compose up -d` starts both services
- [ ] `docker compose ps` shows both containers healthy
- [ ] Can connect to PostgreSQL: `psql postgresql://civitas:civitas_dev@localhost:5432/civitas_records`
- [ ] Can connect to Redis: `redis-cli ping` returns PONG

---

### Step 6: Package - @civitas/types

This package defines all TypeScript types used across the monorepo.

Create `packages/types/package.json`:

```json
{
  "name": "@civitas/types",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "clean": "rm -rf dist",
    "lint": "eslint src/",
    "test": "echo 'No tests for types package'"
  },
  "devDependencies": {
    "typescript": "^5.3.0"
  }
}
```

Create `packages/types/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

Create `packages/types/src/index.ts`:

```typescript
// Re-export all types
export * from './regions.js';
export * from './sources.js';
export * from './documents.js';
export * from './crawl-jobs.js';
export * from './extracted-records.js';
export * from './entities/index.js';
```

Create `packages/types/src/regions.ts`:

```typescript
export type RegionType = 
  | 'country' 
  | 'state' 
  | 'province' 
  | 'county' 
  | 'city' 
  | 'district' 
  | 'township';

export interface Region {
  id: string;
  name: string;
  regionType: RegionType;
  parentId: string | null;
  isoCode: string | null;
  population: number | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateRegionInput {
  name: string;
  regionType: RegionType;
  parentId?: string | null;
  isoCode?: string | null;
  population?: number | null;
  metadata?: Record<string, unknown>;
}
```

Create `packages/types/src/sources.ts`:

```typescript
export type CoverageScope = 'single_city' | 'county' | 'state' | 'national';
export type SourceType = 'government_portal' | 'api' | 'foia_response' | 'manual_entry';
export type DataCategory = 'elections' | 'budget' | 'contracts' | 'salaries' | 'meetings';
export type AccessMethod = 'http' | 'browser' | 'api' | 'file_upload';
export type SourceStatus = 'active' | 'paused' | 'broken' | 'deprecated';

export interface DataSource {
  id: string;
  regionId: string | null;
  coverageScope: CoverageScope;
  name: string;
  description: string | null;
  sourceType: SourceType;
  dataCategory: DataCategory;
  baseUrl: string | null;
  accessMethod: AccessMethod;
  requiresAuth: boolean;
  authConfig: Record<string, unknown> | null;
  crawlConfig: CrawlConfig;
  crawlFrequency: string;
  lastCrawledAt: Date | null;
  nextCrawlAt: Date | null;
  status: SourceStatus;
  reliabilityScore: number | null;
  lastError: string | null;
  discoveredAt: Date;
  verifiedBy: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CrawlConfig {
  schedule?: string;
  rateLimit?: {
    requests: number;
    perSeconds: number;
  };
  extraction?: ExtractionConfig;
  normalization?: NormalizationConfig;
}

export interface ExtractionConfig {
  type: 'table' | 'search_form' | 'document_list' | 'api' | 'calendar';
  tableSelector?: string;
  form?: FormConfig;
  documentDiscovery?: DocumentDiscoveryConfig;
  resultExtraction?: ResultExtractionConfig;
}

export interface FormConfig {
  selectors: {
    form: string;
    submit: string;
    results: string;
  };
  searchFields: SearchField[];
}

export interface SearchField {
  name: string;
  selector: string;
  iterateValues?: string;
}

export interface DocumentDiscoveryConfig {
  containerSelector: string;
  linkSelector: string;
  titleSelector?: string;
  dateExtraction?: {
    method: 'regex' | 'selector';
    pattern?: string;
    selector?: string;
  };
}

export interface ResultExtractionConfig {
  rowSelector: string;
  pagination?: PaginationConfig;
  fields: FieldConfig[];
}

export interface PaginationConfig {
  type: 'click' | 'url' | 'infinite_scroll';
  nextButton?: string;
  urlPattern?: string;
  maxPages?: number;
}

export interface FieldConfig {
  name: string;
  selector: string;
  type: FieldType;
  attribute?: string;
  format?: string;
}

export type FieldType = 'text' | 'currency' | 'date' | 'integer' | 'url' | 'boolean';

export interface NormalizationConfig {
  recordType: string;
  mapping: Record<string, string>;
  regionResolution?: {
    method: 'search_param' | 'url_path' | 'fixed';
    field?: string;
    value?: string;
  };
}
```

Create `packages/types/src/documents.ts`:

```typescript
export type ParseStatus = 'pending' | 'parsed' | 'failed';

export interface RawDocument {
  id: string;
  sourceId: string;
  crawlJobId: string | null;
  url: string;
  urlHash: string;
  contentType: string | null;
  contentHash: string;
  rawContent: Buffer | null;
  contentSizeBytes: number | null;
  extractedText: string | null;
  parseStatus: ParseStatus;
  parseError: string | null;
  parsedAt: Date | null;
  version: number;
  previousVersionId: string | null;
  isCurrent: boolean;
  fetchedAt: Date;
  documentDate: Date | null;
  createdAt: Date;
}

export interface CreateRawDocumentInput {
  sourceId: string;
  crawlJobId?: string | null;
  url: string;
  contentType?: string | null;
  rawContent?: Buffer | null;
  extractedText?: string | null;
  documentDate?: Date | null;
}
```

Create `packages/types/src/crawl-jobs.ts`:

```typescript
export type CrawlJobStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface CrawlJob {
  id: string;
  sourceId: string;
  status: CrawlJobStatus;
  startedAt: Date | null;
  completedAt: Date | null;
  durationMs: number | null;
  urlCrawled: string | null;
  searchParams: Record<string, unknown> | null;
  pagesCrawled: number;
  documentsFound: number;
  documentsNew: number;
  documentsUpdated: number;
  documentsUnchanged: number;
  recordsExtracted: number;
  errorType: string | null;
  errorMessage: string | null;
  errorStack: string | null;
  bytesDownloaded: number | null;
  createdAt: Date;
}

export interface CreateCrawlJobInput {
  sourceId: string;
  urlCrawled?: string;
  searchParams?: Record<string, unknown>;
}

export interface CrawlResult {
  success: boolean;
  documentsFound: number;
  recordsExtracted: number;
  records: ExtractedRecordInput[];
  error?: {
    type: string;
    message: string;
    stack?: string;
  };
}

export interface ExtractedRecordInput {
  id: string;
  sourceId: string;
  recordType: string;
  extractedData: Record<string, unknown>;
  extractionMethod: string;
  locationInDocument: Record<string, unknown>;
  extractionConfidence: number;
}
```

Create `packages/types/src/extracted-records.ts`:

```typescript
export type NormalizationStatus = 'pending' | 'normalized' | 'failed' | 'skipped';

export interface ExtractedRecord {
  id: string;
  rawDocumentId: string;
  sourceId: string;
  recordType: string;
  extractedData: Record<string, unknown>;
  extractionMethod: string | null;
  locationInDocument: Record<string, unknown> | null;
  normalizationStatus: NormalizationStatus;
  normalizedEntityType: string | null;
  normalizedEntityId: string | null;
  extractionConfidence: number | null;
  validationErrors: Record<string, unknown> | null;
  createdAt: Date;
}
```

Create `packages/types/src/entities/index.ts`:

```typescript
export * from './person.js';
export * from './organization.js';
export * from './contribution.js';
export * from './contract.js';
export * from './budget.js';
export * from './meeting.js';
export * from './employment.js';
```

Create `packages/types/src/entities/person.ts`:

```typescript
export type PersonType = 'candidate' | 'official' | 'donor' | 'vendor_contact' | 'employee';

export interface NameParts {
  first?: string;
  middle?: string;
  last?: string;
  suffix?: string;
  prefix?: string;
}

export interface Address {
  street1?: string;
  street2?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
}

export interface Person {
  id: string;
  canonicalName: string;
  nameParts: NameParts | null;
  aliases: string[];
  externalIds: Record<string, string>;
  addresses: Address[];
  personType: PersonType | null;
  metadata: Record<string, unknown>;
  firstSeenSourceId: string | null;
  firstSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePersonInput {
  canonicalName: string;
  nameParts?: NameParts | null;
  aliases?: string[];
  externalIds?: Record<string, string>;
  addresses?: Address[];
  personType?: PersonType | null;
  metadata?: Record<string, unknown>;
  firstSeenSourceId?: string | null;
}
```

Create `packages/types/src/entities/organization.ts`:

```typescript
export type OrgType = 
  | 'contractor' 
  | 'campaign_committee' 
  | 'pac' 
  | 'government_agency'
  | 'nonprofit'
  | 'corporation'
  | 'llc'
  | 'partnership';

export interface Organization {
  id: string;
  canonicalName: string;
  aliases: string[];
  orgType: OrgType;
  regionId: string | null;
  addresses: import('./person.js').Address[];
  externalIds: Record<string, string>;
  registrationDate: Date | null;
  dissolutionDate: Date | null;
  status: string | null;
  metadata: Record<string, unknown>;
  firstSeenSourceId: string | null;
  firstSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateOrganizationInput {
  canonicalName: string;
  orgType: OrgType;
  aliases?: string[];
  regionId?: string | null;
  addresses?: import('./person.js').Address[];
  externalIds?: Record<string, string>;
  registrationDate?: Date | null;
  dissolutionDate?: Date | null;
  status?: string | null;
  metadata?: Record<string, unknown>;
  firstSeenSourceId?: string | null;
}
```

Create `packages/types/src/entities/contribution.ts`:

```typescript
export type DonorType = 'individual' | 'organization' | 'committee' | 'self' | 'anonymous';
export type ContributionType = 'monetary' | 'in_kind' | 'loan' | 'refund';

export interface Contribution {
  id: string;
  candidateId: string | null;
  recipientCommitteeId: string | null;
  donorPersonId: string | null;
  donorOrganizationId: string | null;
  donorType: DonorType;
  amount: number;
  contributionDate: Date | null;
  contributionType: ContributionType | null;
  reportedDonorName: string | null;
  reportedDonorAddress: string | null;
  reportedDonorEmployer: string | null;
  reportedDonorOccupation: string | null;
  metadata: Record<string, unknown>;
  sourceExtractedRecordId: string;
  sourceDocumentUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}
```

Create `packages/types/src/entities/contract.ts`:

```typescript
export type ContractType = 'goods' | 'services' | 'construction' | 'consulting' | 'lease';
export type ProcurementMethod = 'competitive_bid' | 'sole_source' | 'rfp' | 'emergency' | 'cooperative';
export type AmountType = 'fixed' | 'not_to_exceed' | 'estimated' | 'unit_price';

export interface Contract {
  id: string;
  regionId: string;
  vendorId: string | null;
  contractNumber: string | null;
  title: string | null;
  description: string | null;
  contractType: ContractType | null;
  procurementMethod: ProcurementMethod | null;
  amount: number | null;
  amountType: AmountType | null;
  awardDate: Date | null;
  startDate: Date | null;
  endDate: Date | null;
  status: string | null;
  reportedVendorName: string | null;
  sourceExtractedRecordId: string | null;
  sourceDocumentUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}
```

Create `packages/types/src/entities/budget.ts`:

```typescript
export type BudgetType = 'proposed' | 'adopted' | 'amended' | 'actual';
export type AmountCategory = 'revenue' | 'expenditure' | 'transfer';

export interface Budget {
  id: string;
  regionId: string;
  department: string | null;
  fiscalYear: number;
  fiscalYearStart: Date | null;
  fiscalYearEnd: Date | null;
  budgetType: BudgetType | null;
  totalRevenue: number | null;
  totalExpenditure: number | null;
  sourceExtractedRecordId: string | null;
  sourceDocumentUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BudgetLineItem {
  id: string;
  budgetId: string;
  fund: string | null;
  department: string | null;
  category: string | null;
  subcategory: string | null;
  lineItemCode: string | null;
  description: string | null;
  amount: number;
  amountType: AmountCategory | null;
  priorYearAmount: number | null;
  priorYearActual: number | null;
  createdAt: Date;
}
```

Create `packages/types/src/entities/meeting.ts`:

```typescript
export type MeetingType = 'regular' | 'special' | 'emergency' | 'workshop';
export type MeetingItemType = 'consent' | 'action' | 'discussion' | 'presentation' | 'public_hearing';
export type MeetingItemOutcome = 'approved' | 'denied' | 'tabled' | 'withdrawn' | 'no_action';

export interface Meeting {
  id: string;
  regionId: string;
  bodyName: string | null;
  meetingDate: Date;
  meetingTime: string | null;
  meetingType: MeetingType | null;
  agendaUrl: string | null;
  minutesUrl: string | null;
  videoUrl: string | null;
  status: string | null;
  sourceExtractedRecordId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MeetingItem {
  id: string;
  meetingId: string;
  itemNumber: string | null;
  title: string | null;
  description: string | null;
  itemType: MeetingItemType | null;
  outcome: MeetingItemOutcome | null;
  voteTally: { yes: number; no: number; abstain: number } | null;
  relatedContractId: string | null;
  relatedBudgetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}
```

Create `packages/types/src/entities/employment.ts`:

```typescript
export type EmploymentType = 'full_time' | 'part_time' | 'contractor' | 'elected';
export type SalaryType = 'annual' | 'hourly' | 'daily';
export type PositionType = 'elected' | 'appointed' | 'civil_service' | 'contractor';

export interface GovernmentPosition {
  id: string;
  regionId: string;
  department: string | null;
  title: string;
  positionType: PositionType | null;
  payGrade: string | null;
  jobFamily: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface EmploymentRecord {
  id: string;
  personId: string;
  positionId: string | null;
  regionId: string;
  department: string | null;
  jobTitle: string | null;
  employmentType: EmploymentType | null;
  startDate: Date | null;
  endDate: Date | null;
  salary: number | null;
  salaryType: SalaryType | null;
  totalCompensation: number | null;
  asOfDate: Date | null;
  reportedName: string | null;
  sourceExtractedRecordId: string | null;
  createdAt: Date;
}
```

**Acceptance criteria:**
- [ ] `pnpm --filter @civitas/types build` succeeds
- [ ] No TypeScript errors
- [ ] All entity types are exported from index.ts

---

### Step 7: Package - @civitas/config

This package handles environment variables and configuration.

Create `packages/config/package.json`:

```json
{
  "name": "@civitas/config",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "clean": "rm -rf dist",
    "lint": "eslint src/",
    "test": "vitest run",
    "test:unit": "vitest run"
  },
  "dependencies": {
    "dotenv": "^16.3.0",
    "zod": "^3.22.0"
  },
  "devDependencies": {
    "typescript": "^5.3.0",
    "vitest": "^1.0.0"
  }
}
```

Create `packages/config/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

Create `packages/config/src/index.ts`:

```typescript
export * from './env.js';
export * from './constants.js';
export * from './defaults.js';
```

Create `packages/config/src/env.ts`:

```typescript
import { config } from 'dotenv';
import { z } from 'zod';

// Load .env file
config();

const envSchema = z.object({
  // Database
  DATABASE_URL: z.string().url(),
  
  // Redis
  REDIS_URL: z.string().url(),
  
  // Application
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  
  // Optional
  PORT: z.string().transform(Number).default('3000'),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }
  
  const result = envSchema.safeParse(process.env);
  
  if (!result.success) {
    console.error('Invalid environment variables:');
    console.error(result.error.flatten().fieldErrors);
    throw new Error('Invalid environment configuration');
  }
  
  cachedEnv = result.data;
  return cachedEnv;
}

export function isDevelopment(): boolean {
  return getEnv().NODE_ENV === 'development';
}

export function isProduction(): boolean {
  return getEnv().NODE_ENV === 'production';
}

export function isTest(): boolean {
  return getEnv().NODE_ENV === 'test';
}
```

Create `packages/config/src/constants.ts`:

```typescript
// Data categories
export const DATA_CATEGORIES = [
  'elections',
  'budget', 
  'contracts',
  'salaries',
  'meetings',
] as const;

// Region types
export const REGION_TYPES = [
  'country',
  'state',
  'province',
  'county',
  'city',
  'district',
  'township',
] as const;

// Queue names
export const QUEUE_NAMES = {
  CRAWL: 'crawl',
  EXTRACT: 'extract',
  NORMALIZE: 'normalize',
  RESOLVE: 'resolve',
  DETECT: 'detect',
} as const;

// Job priorities
export const JOB_PRIORITIES = {
  LOW: 10,
  NORMAL: 5,
  HIGH: 1,
  CRITICAL: 0,
} as const;
```

Create `packages/config/src/defaults.ts`:

```typescript
// Default crawl settings
export const DEFAULT_CRAWL_CONFIG = {
  rateLimit: {
    requests: 10,
    perSeconds: 60,
  },
  timeout: 30000, // 30 seconds
  retries: 3,
  retryDelay: 1000, // 1 second
};

// Default pagination limits
export const DEFAULT_PAGINATION = {
  maxPages: 100,
  pageSize: 50,
};

// Entity resolution thresholds
export const ENTITY_RESOLUTION = {
  minConfidence: 0.7,
  exactMatchConfidence: 1.0,
  fuzzyMatchThreshold: 0.85,
};

// Anomaly detection thresholds
export const ANOMALY_DETECTION = {
  contractAmountStdDevs: 2.5,
  donationToContractDays: 365,
  minAnomalyConfidence: 0.6,
};
```

**Acceptance criteria:**
- [ ] `pnpm --filter @civitas/config build` succeeds
- [ ] `getEnv()` throws with helpful error when required vars missing
- [ ] Constants are exported correctly

---

### Step 8: Package - @civitas/utils

This package provides common utility functions.

Create `packages/utils/package.json`:

```json
{
  "name": "@civitas/utils",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "clean": "rm -rf dist",
    "lint": "eslint src/",
    "test": "vitest run",
    "test:unit": "vitest run"
  },
  "dependencies": {
    "pino": "^8.17.0",
    "pino-pretty": "^10.3.0"
  },
  "devDependencies": {
    "@types/node": "^20.10.0",
    "typescript": "^5.3.0",
    "vitest": "^1.0.0"
  }
}
```

Create `packages/utils/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

Create `packages/utils/src/index.ts`:

```typescript
export * from './logger.js';
export * from './hash.js';
export * from './retry.js';
export * from './date.js';
export * from './money.js';
```

Create `packages/utils/src/logger.ts`:

```typescript
import pino from 'pino';

const isDev = process.env.NODE_ENV !== 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: isDev
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      }
    : undefined,
});

export function createLogger(name: string) {
  return logger.child({ name });
}
```

Create `packages/utils/src/hash.ts`:

```typescript
import { createHash } from 'crypto';

export function sha256(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}

export function contentHash(content: string | Buffer): string {
  return sha256(content);
}

export function urlHash(url: string): string {
  // Normalize URL before hashing
  const normalized = url.toLowerCase().trim();
  return sha256(normalized);
}
```

Create `packages/utils/src/retry.ts`:

```typescript
export interface RetryOptions {
  maxAttempts?: number;
  delayMs?: number;
  backoffMultiplier?: number;
  maxDelayMs?: number;
  shouldRetry?: (error: unknown) => boolean;
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  maxAttempts: 3,
  delayMs: 1000,
  backoffMultiplier: 2,
  maxDelayMs: 30000,
  shouldRetry: () => true,
};

export async function retry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: unknown;
  let delay = opts.delayMs;

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      
      if (attempt === opts.maxAttempts || !opts.shouldRetry(error)) {
        throw error;
      }
      
      await sleep(delay);
      delay = Math.min(delay * opts.backoffMultiplier, opts.maxDelayMs);
    }
  }

  throw lastError;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
```

Create `packages/utils/src/date.ts`:

```typescript
export function parseDate(value: string, format?: string): Date | null {
  if (!value) return null;
  
  // Try ISO format first
  const isoDate = new Date(value);
  if (!isNaN(isoDate.getTime())) {
    return isoDate;
  }
  
  // Common US formats
  const usFormats = [
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, // MM/DD/YYYY
    /^(\d{1,2})-(\d{1,2})-(\d{4})$/,   // MM-DD-YYYY
  ];
  
  for (const regex of usFormats) {
    const match = value.match(regex);
    if (match) {
      const [, month, day, year] = match;
      const date = new Date(Number(year), Number(month) - 1, Number(day));
      if (!isNaN(date.getTime())) {
        return date;
      }
    }
  }
  
  return null;
}

export function formatDate(date: Date): string {
  return date.toISOString().split('T')[0] ?? '';
}

export function getFiscalYear(date: Date, fiscalYearStartMonth = 10): number {
  const month = date.getMonth() + 1; // 1-indexed
  const year = date.getFullYear();
  
  return month >= fiscalYearStartMonth ? year + 1 : year;
}
```

Create `packages/utils/src/money.ts`:

```typescript
export function parseCurrency(value: string): number | null {
  if (!value) return null;
  
  // Remove currency symbols, commas, and whitespace
  const cleaned = value.replace(/[$,\s]/g, '');
  
  // Handle parentheses for negative numbers
  const isNegative = cleaned.startsWith('(') && cleaned.endsWith(')');
  const normalized = isNegative 
    ? '-' + cleaned.slice(1, -1) 
    : cleaned;
  
  const num = parseFloat(normalized);
  return isNaN(num) ? null : num;
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

export function roundCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}
```

**Acceptance criteria:**
- [ ] `pnpm --filter @civitas/utils build` succeeds
- [ ] Logger outputs formatted logs in development
- [ ] Hash functions produce consistent outputs
- [ ] Retry function works with exponential backoff
- [ ] Date and money parsing handle common formats

---

### Step 9: Package - @civitas/queue

This package provides BullMQ queue utilities.

Create `packages/queue/package.json`:

```json
{
  "name": "@civitas/queue",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "clean": "rm -rf dist",
    "lint": "eslint src/",
    "test": "vitest run",
    "test:unit": "vitest run"
  },
  "dependencies": {
    "bullmq": "^5.1.0",
    "ioredis": "^5.3.0",
    "@civitas/config": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5.3.0",
    "vitest": "^1.0.0"
  }
}
```

Create `packages/queue/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

Create `packages/queue/src/index.ts`:

```typescript
export * from './client.js';
export * from './queues.js';
export * from './types.js';
```

Create `packages/queue/src/client.ts`:

```typescript
import { Redis } from 'ioredis';

let redisClient: Redis | null = null;

export function getRedisClient(): Redis {
  if (!redisClient) {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
  }
  return redisClient;
}

export async function closeRedisClient(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}

export function getRedisConnection() {
  return {
    connection: getRedisClient(),
  };
}
```

Create `packages/queue/src/queues.ts`:

```typescript
import { Queue, Worker, Job, QueueEvents } from 'bullmq';
import { getRedisConnection } from './client.js';
import type { CrawlJobData, ExtractJobData, NormalizeJobData } from './types.js';

// Queue instances (lazy-initialized)
const queues: Map<string, Queue> = new Map();

export function getQueue<T>(name: string): Queue<T> {
  if (!queues.has(name)) {
    const queue = new Queue<T>(name, getRedisConnection());
    queues.set(name, queue);
  }
  return queues.get(name) as Queue<T>;
}

// Typed queue getters
export function getCrawlQueue(): Queue<CrawlJobData> {
  return getQueue<CrawlJobData>('crawl');
}

export function getExtractQueue(): Queue<ExtractJobData> {
  return getQueue<ExtractJobData>('extract');
}

export function getNormalizeQueue(): Queue<NormalizeJobData> {
  return getQueue<NormalizeJobData>('normalize');
}

// Worker factory
export function createWorker<T>(
  name: string,
  processor: (job: Job<T>) => Promise<void>,
  concurrency = 1
): Worker<T> {
  return new Worker<T>(name, processor, {
    ...getRedisConnection(),
    concurrency,
  });
}

// Queue events factory
export function createQueueEvents(name: string): QueueEvents {
  return new QueueEvents(name, getRedisConnection());
}

// Cleanup
export async function closeAllQueues(): Promise<void> {
  for (const queue of queues.values()) {
    await queue.close();
  }
  queues.clear();
}
```

Create `packages/queue/src/types.ts`:

```typescript
export interface CrawlJobData {
  sourceId: string;
  searchParams?: Record<string, unknown>;
  priority?: number;
}

export interface ExtractJobData {
  rawDocumentId: string;
  sourceId: string;
}

export interface NormalizeJobData {
  extractedRecordId: string;
  recordType: string;
}

export interface ResolveJobData {
  entityType: 'person' | 'organization';
  entityId: string;
}

export interface DetectJobData {
  regionId: string;
  detectionType: string;
}

export interface JobResult {
  success: boolean;
  message?: string;
  data?: Record<string, unknown>;
}
```

**Acceptance criteria:**
- [ ] `pnpm --filter @civitas/queue build` succeeds
- [ ] Queue can be created and accessed
- [ ] Worker factory creates properly configured workers

---

### Step 10: Package - @civitas/db

This is the most critical package - it contains the Drizzle schema and database client.

Create `packages/db/package.json`:

```json
{
  "name": "@civitas/db",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    },
    "./schema": {
      "types": "./dist/schema/index.d.ts",
      "import": "./dist/schema/index.js"
    }
  },
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "clean": "rm -rf dist",
    "lint": "eslint src/",
    "generate": "drizzle-kit generate",
    "migrate": "tsx src/migrate.ts",
    "studio": "drizzle-kit studio",
    "test": "vitest run",
    "test:unit": "vitest run"
  },
  "dependencies": {
    "drizzle-orm": "^0.29.0",
    "postgres": "^3.4.0",
    "@civitas/config": "workspace:*",
    "@civitas/types": "workspace:*"
  },
  "devDependencies": {
    "drizzle-kit": "^0.20.0",
    "tsx": "^4.7.0",
    "typescript": "^5.3.0",
    "vitest": "^1.0.0"
  }
}
```

Create `packages/db/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

Create `packages/db/drizzle.config.ts`:

```typescript
import type { Config } from 'drizzle-kit';

export default {
  schema: './src/schema/index.ts',
  out: './src/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL || 'postgresql://civitas:civitas_dev@localhost:5432/civitas_records',
  },
} satisfies Config;
```

Create `packages/db/src/index.ts`:

```typescript
export * from './client.js';
export * from './schema/index.js';
```

Create `packages/db/src/client.ts`:

```typescript
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index.js';

let db: ReturnType<typeof drizzle<typeof schema>> | null = null;
let connection: ReturnType<typeof postgres> | null = null;

export function getDb() {
  if (!db) {
    const databaseUrl = process.env.DATABASE_URL || 
      'postgresql://civitas:civitas_dev@localhost:5432/civitas_records';
    
    connection = postgres(databaseUrl);
    db = drizzle(connection, { schema });
  }
  return db;
}

export async function closeDb(): Promise<void> {
  if (connection) {
    await connection.end();
    connection = null;
    db = null;
  }
}

export type Database = ReturnType<typeof getDb>;
```

Create `packages/db/src/migrate.ts`:

```typescript
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

async function runMigrations() {
  const databaseUrl = process.env.DATABASE_URL || 
    'postgresql://civitas:civitas_dev@localhost:5432/civitas_records';
  
  console.log('Running migrations...');
  
  const connection = postgres(databaseUrl, { max: 1 });
  const db = drizzle(connection);
  
  await migrate(db, { migrationsFolder: './src/migrations' });
  
  console.log('Migrations complete!');
  await connection.end();
}

runMigrations().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
```

Create `packages/db/src/schema/index.ts`:

```typescript
// Core tables
export * from './regions.js';
export * from './sources.js';
export * from './documents.js';

// Entity tables
export * from './people.js';
export * from './organizations.js';
export * from './elections.js';
export * from './contributions.js';
export * from './budgets.js';
export * from './contracts.js';
export * from './employment.js';
export * from './meetings.js';

// Relationship tables
export * from './relationships.js';
export * from './anomalies.js';
```

Create `packages/db/src/schema/regions.ts`:

```typescript
import { pgTable, uuid, varchar, integer, jsonb, timestamp, index } from 'drizzle-orm/pg-core';

export const regions = pgTable('regions', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  regionType: varchar('region_type', { length: 50 }).notNull(),
  parentId: uuid('parent_id').references(() => regions.id),
  isoCode: varchar('iso_code', { length: 10 }),
  population: integer('population'),
  metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  parentIdx: index('idx_regions_parent').on(table.parentId),
  typeIdx: index('idx_regions_type').on(table.regionType),
}));

export type Region = typeof regions.$inferSelect;
export type NewRegion = typeof regions.$inferInsert;
```

Create `packages/db/src/schema/sources.ts`:

```typescript
import { pgTable, uuid, varchar, text, boolean, jsonb, timestamp, decimal, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';

export const dataSources = pgTable('data_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  regionId: uuid('region_id').references(() => regions.id),
  coverageScope: varchar('coverage_scope', { length: 50 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  sourceType: varchar('source_type', { length: 50 }).notNull(),
  dataCategory: varchar('data_category', { length: 50 }).notNull(),
  baseUrl: text('base_url'),
  accessMethod: varchar('access_method', { length: 20 }).notNull(),
  requiresAuth: boolean('requires_auth').default(false),
  authConfig: jsonb('auth_config').$type<Record<string, unknown>>(),
  crawlConfig: jsonb('crawl_config').default({}).notNull().$type<Record<string, unknown>>(),
  crawlFrequency: varchar('crawl_frequency', { length: 50 }).default('7 days'),
  lastCrawledAt: timestamp('last_crawled_at', { withTimezone: true }),
  nextCrawlAt: timestamp('next_crawl_at', { withTimezone: true }),
  status: varchar('status', { length: 20 }).default('active'),
  reliabilityScore: decimal('reliability_score', { precision: 3, scale: 2 }),
  lastError: text('last_error'),
  discoveredAt: timestamp('discovered_at', { withTimezone: true }).defaultNow(),
  verifiedBy: varchar('verified_by', { length: 255 }),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  regionIdx: index('idx_sources_region').on(table.regionId),
  categoryIdx: index('idx_sources_category').on(table.dataCategory),
  statusIdx: index('idx_sources_status').on(table.status),
}));

export type DataSource = typeof dataSources.$inferSelect;
export type NewDataSource = typeof dataSources.$inferInsert;
```

Create `packages/db/src/schema/documents.ts`:

```typescript
import { pgTable, uuid, varchar, text, integer, jsonb, timestamp, boolean, index, bigint } from 'drizzle-orm/pg-core';
import { dataSources } from './sources.js';

export const crawlJobs = pgTable('crawl_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceId: uuid('source_id').notNull().references(() => dataSources.id),
  status: varchar('status', { length: 20 }).notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  durationMs: integer('duration_ms'),
  urlCrawled: text('url_crawled'),
  searchParams: jsonb('search_params').$type<Record<string, unknown>>(),
  pagesCrawled: integer('pages_crawled').default(0),
  documentsFound: integer('documents_found').default(0),
  documentsNew: integer('documents_new').default(0),
  documentsUpdated: integer('documents_updated').default(0),
  documentsUnchanged: integer('documents_unchanged').default(0),
  recordsExtracted: integer('records_extracted').default(0),
  errorType: varchar('error_type', { length: 50 }),
  errorMessage: text('error_message'),
  errorStack: text('error_stack'),
  bytesDownloaded: bigint('bytes_downloaded', { mode: 'number' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  sourceIdx: index('idx_crawl_jobs_source').on(table.sourceId),
  statusIdx: index('idx_crawl_jobs_status').on(table.status),
  startedIdx: index('idx_crawl_jobs_started').on(table.startedAt),
}));

export const rawDocuments = pgTable('raw_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceId: uuid('source_id').notNull().references(() => dataSources.id),
  crawlJobId: uuid('crawl_job_id').references(() => crawlJobs.id),
  url: text('url').notNull(),
  urlHash: varchar('url_hash', { length: 64 }).notNull(),
  contentType: varchar('content_type', { length: 100 }),
  contentHash: varchar('content_hash', { length: 64 }).notNull(),
  rawContent: text('raw_content'), // Store as base64 or use bytea if needed
  contentSizeBytes: integer('content_size_bytes'),
  extractedText: text('extracted_text'),
  parseStatus: varchar('parse_status', { length: 20 }).default('pending'),
  parseError: text('parse_error'),
  parsedAt: timestamp('parsed_at', { withTimezone: true }),
  version: integer('version').default(1),
  previousVersionId: uuid('previous_version_id'),
  isCurrent: boolean('is_current').default(true),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow(),
  documentDate: timestamp('document_date', { mode: 'date' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  sourceIdx: index('idx_raw_docs_source').on(table.sourceId),
  urlHashIdx: index('idx_raw_docs_url_hash').on(table.urlHash),
  contentHashIdx: index('idx_raw_docs_content_hash').on(table.contentHash),
}));

export const extractedRecords = pgTable('extracted_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  rawDocumentId: uuid('raw_document_id').notNull().references(() => rawDocuments.id),
  sourceId: uuid('source_id').notNull().references(() => dataSources.id),
  recordType: varchar('record_type', { length: 50 }).notNull(),
  extractedData: jsonb('extracted_data').notNull().$type<Record<string, unknown>>(),
  extractionMethod: varchar('extraction_method', { length: 50 }),
  locationInDocument: jsonb('location_in_document').$type<Record<string, unknown>>(),
  normalizationStatus: varchar('normalization_status', { length: 20 }).default('pending'),
  normalizedEntityType: varchar('normalized_entity_type', { length: 50 }),
  normalizedEntityId: uuid('normalized_entity_id'),
  extractionConfidence: decimal('extraction_confidence', { precision: 3, scale: 2 }),
  validationErrors: jsonb('validation_errors').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  docIdx: index('idx_extracted_records_doc').on(table.rawDocumentId),
  typeIdx: index('idx_extracted_records_type').on(table.recordType),
}));

export type CrawlJob = typeof crawlJobs.$inferSelect;
export type NewCrawlJob = typeof crawlJobs.$inferInsert;
export type RawDocument = typeof rawDocuments.$inferSelect;
export type NewRawDocument = typeof rawDocuments.$inferInsert;
export type ExtractedRecord = typeof extractedRecords.$inferSelect;
export type NewExtractedRecord = typeof extractedRecords.$inferInsert;
```

I'll continue with the remaining schema files. Create `packages/db/src/schema/people.ts`:

```typescript
import { pgTable, uuid, varchar, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { dataSources } from './sources.js';

export const people = pgTable('people', {
  id: uuid('id').primaryKey().defaultRandom(),
  canonicalName: varchar('canonical_name', { length: 500 }).notNull(),
  nameParts: jsonb('name_parts').$type<{ first?: string; middle?: string; last?: string; suffix?: string }>(),
  aliases: jsonb('aliases').default([]).$type<string[]>(),
  externalIds: jsonb('external_ids').default({}).$type<Record<string, string>>(),
  addresses: jsonb('addresses').default([]).$type<Array<Record<string, unknown>>>(),
  personType: varchar('person_type', { length: 50 }),
  metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
  firstSeenSourceId: uuid('first_seen_source_id').references(() => dataSources.id),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  typeIdx: index('idx_people_type').on(table.personType),
}));

export type Person = typeof people.$inferSelect;
export type NewPerson = typeof people.$inferInsert;
```

Create `packages/db/src/schema/organizations.ts`:

```typescript
import { pgTable, uuid, varchar, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { dataSources } from './sources.js';
import { regions } from './regions.js';

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  canonicalName: varchar('canonical_name', { length: 500 }).notNull(),
  aliases: jsonb('aliases').default([]).$type<string[]>(),
  orgType: varchar('org_type', { length: 50 }).notNull(),
  regionId: uuid('region_id').references(() => regions.id),
  addresses: jsonb('addresses').default([]).$type<Array<Record<string, unknown>>>(),
  externalIds: jsonb('external_ids').default({}).$type<Record<string, string>>(),
  registrationDate: timestamp('registration_date', { mode: 'date' }),
  dissolutionDate: timestamp('dissolution_date', { mode: 'date' }),
  status: varchar('status', { length: 50 }),
  metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
  firstSeenSourceId: uuid('first_seen_source_id').references(() => dataSources.id),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  typeIdx: index('idx_orgs_type').on(table.orgType),
  regionIdx: index('idx_orgs_region').on(table.regionId),
}));

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
```

Create `packages/db/src/schema/elections.ts`:

```typescript
import { pgTable, uuid, varchar, jsonb, timestamp, integer, decimal, boolean, index, unique } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { people } from './people.js';
import { organizations } from './organizations.js';
import { extractedRecords } from './documents.js';

export const elections = pgTable('elections', {
  id: uuid('id').primaryKey().defaultRandom(),
  regionId: uuid('region_id').notNull().references(() => regions.id),
  electionType: varchar('election_type', { length: 50 }).notNull(),
  electionDate: timestamp('election_date', { mode: 'date' }).notNull(),
  positionsAvailable: jsonb('positions_available').$type<string[]>(),
  metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
  sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  uniqueElection: unique().on(table.regionId, table.electionType, table.electionDate),
}));

export const candidates = pgTable('candidates', {
  id: uuid('id').primaryKey().defaultRandom(),
  personId: uuid('person_id').notNull().references(() => people.id),
  electionId: uuid('election_id').notNull().references(() => elections.id),
  campaignCommitteeId: uuid('campaign_committee_id').references(() => organizations.id),
  officeSought: varchar('office_sought', { length: 255 }).notNull(),
  partyAffiliation: varchar('party_affiliation', { length: 100 }),
  incumbent: boolean('incumbent'),
  status: varchar('status', { length: 50 }),
  outcome: varchar('outcome', { length: 50 }),
  votesReceived: integer('votes_received'),
  votePercentage: decimal('vote_percentage', { precision: 5, scale: 2 }),
  sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  personIdx: index('idx_candidates_person').on(table.personId),
  electionIdx: index('idx_candidates_election').on(table.electionId),
}));

export type Election = typeof elections.$inferSelect;
export type NewElection = typeof elections.$inferInsert;
export type Candidate = typeof candidates.$inferSelect;
export type NewCandidate = typeof candidates.$inferInsert;
```

Create `packages/db/src/schema/contributions.ts`:

```typescript
import { pgTable, uuid, varchar, text, decimal, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { candidates } from './elections.js';
import { organizations } from './organizations.js';
import { people } from './people.js';
import { extractedRecords } from './documents.js';

export const contributions = pgTable('contributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  candidateId: uuid('candidate_id').references(() => candidates.id),
  recipientCommitteeId: uuid('recipient_committee_id').references(() => organizations.id),
  donorPersonId: uuid('donor_person_id').references(() => people.id),
  donorOrganizationId: uuid('donor_organization_id').references(() => organizations.id),
  donorType: varchar('donor_type', { length: 50 }).notNull(),
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
  contributionDate: timestamp('contribution_date', { mode: 'date' }),
  contributionType: varchar('contribution_type', { length: 50 }),
  reportedDonorName: varchar('reported_donor_name', { length: 500 }),
  reportedDonorAddress: text('reported_donor_address'),
  reportedDonorEmployer: varchar('reported_donor_employer', { length: 255 }),
  reportedDonorOccupation: varchar('reported_donor_occupation', { length: 255 }),
  metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
  sourceExtractedRecordId: uuid('source_extracted_record_id').notNull().references(() => extractedRecords.id),
  sourceDocumentUrl: text('source_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  candidateIdx: index('idx_contributions_candidate').on(table.candidateId),
  donorPersonIdx: index('idx_contributions_donor_person').on(table.donorPersonId),
  donorOrgIdx: index('idx_contributions_donor_org').on(table.donorOrganizationId),
  dateIdx: index('idx_contributions_date').on(table.contributionDate),
  amountIdx: index('idx_contributions_amount').on(table.amount),
}));

export type Contribution = typeof contributions.$inferSelect;
export type NewContribution = typeof contributions.$inferInsert;
```

Create `packages/db/src/schema/budgets.ts`:

```typescript
import { pgTable, uuid, varchar, text, integer, decimal, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { extractedRecords } from './documents.js';

export const budgets = pgTable('budgets', {
  id: uuid('id').primaryKey().defaultRandom(),
  regionId: uuid('region_id').notNull().references(() => regions.id),
  department: varchar('department', { length: 255 }),
  fiscalYear: integer('fiscal_year').notNull(),
  fiscalYearStart: timestamp('fiscal_year_start', { mode: 'date' }),
  fiscalYearEnd: timestamp('fiscal_year_end', { mode: 'date' }),
  budgetType: varchar('budget_type', { length: 50 }),
  totalRevenue: decimal('total_revenue', { precision: 15, scale: 2 }),
  totalExpenditure: decimal('total_expenditure', { precision: 15, scale: 2 }),
  sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
  sourceDocumentUrl: text('source_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  regionIdx: index('idx_budgets_region').on(table.regionId),
  yearIdx: index('idx_budgets_year').on(table.fiscalYear),
}));

export const budgetLineItems = pgTable('budget_line_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  budgetId: uuid('budget_id').notNull().references(() => budgets.id),
  fund: varchar('fund', { length: 255 }),
  department: varchar('department', { length: 255 }),
  category: varchar('category', { length: 255 }),
  subcategory: varchar('subcategory', { length: 255 }),
  lineItemCode: varchar('line_item_code', { length: 50 }),
  description: text('description'),
  amount: decimal('amount', { precision: 15, scale: 2 }).notNull(),
  amountType: varchar('amount_type', { length: 20 }),
  priorYearAmount: decimal('prior_year_amount', { precision: 15, scale: 2 }),
  priorYearActual: decimal('prior_year_actual', { precision: 15, scale: 2 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  budgetIdx: index('idx_budget_items_budget').on(table.budgetId),
  deptIdx: index('idx_budget_items_dept').on(table.department),
}));

export type Budget = typeof budgets.$inferSelect;
export type NewBudget = typeof budgets.$inferInsert;
export type BudgetLineItem = typeof budgetLineItems.$inferSelect;
export type NewBudgetLineItem = typeof budgetLineItems.$inferInsert;
```

Create `packages/db/src/schema/contracts.ts`:

```typescript
import { pgTable, uuid, varchar, text, integer, decimal, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { organizations } from './organizations.js';
import { extractedRecords } from './documents.js';

export const contracts = pgTable('contracts', {
  id: uuid('id').primaryKey().defaultRandom(),
  regionId: uuid('region_id').notNull().references(() => regions.id),
  vendorId: uuid('vendor_id').references(() => organizations.id),
  contractNumber: varchar('contract_number', { length: 100 }),
  title: text('title'),
  description: text('description'),
  contractType: varchar('contract_type', { length: 50 }),
  procurementMethod: varchar('procurement_method', { length: 50 }),
  amount: decimal('amount', { precision: 15, scale: 2 }),
  amountType: varchar('amount_type', { length: 20 }),
  awardDate: timestamp('award_date', { mode: 'date' }),
  startDate: timestamp('start_date', { mode: 'date' }),
  endDate: timestamp('end_date', { mode: 'date' }),
  status: varchar('status', { length: 50 }),
  reportedVendorName: varchar('reported_vendor_name', { length: 500 }),
  sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
  sourceDocumentUrl: text('source_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  regionIdx: index('idx_contracts_region').on(table.regionId),
  vendorIdx: index('idx_contracts_vendor').on(table.vendorId),
  amountIdx: index('idx_contracts_amount').on(table.amount),
}));

export const contractModifications = pgTable('contract_modifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  contractId: uuid('contract_id').notNull().references(() => contracts.id),
  modificationNumber: integer('modification_number'),
  modificationType: varchar('modification_type', { length: 50 }),
  description: text('description'),
  amountChange: decimal('amount_change', { precision: 15, scale: 2 }),
  newTotal: decimal('new_total', { precision: 15, scale: 2 }),
  newEndDate: timestamp('new_end_date', { mode: 'date' }),
  effectiveDate: timestamp('effective_date', { mode: 'date' }),
  sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export type Contract = typeof contracts.$inferSelect;
export type NewContract = typeof contracts.$inferInsert;
export type ContractModification = typeof contractModifications.$inferSelect;
export type NewContractModification = typeof contractModifications.$inferInsert;
```

Create `packages/db/src/schema/employment.ts`:

```typescript
import { pgTable, uuid, varchar, text, decimal, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { people } from './people.js';
import { extractedRecords } from './documents.js';

export const governmentPositions = pgTable('government_positions', {
  id: uuid('id').primaryKey().defaultRandom(),
  regionId: uuid('region_id').notNull().references(() => regions.id),
  department: varchar('department', { length: 255 }),
  title: varchar('title', { length: 255 }).notNull(),
  positionType: varchar('position_type', { length: 50 }),
  payGrade: varchar('pay_grade', { length: 50 }),
  jobFamily: varchar('job_family', { length: 100 }),
  metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const employmentRecords = pgTable('employment_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  personId: uuid('person_id').notNull().references(() => people.id),
  positionId: uuid('position_id').references(() => governmentPositions.id),
  regionId: uuid('region_id').notNull().references(() => regions.id),
  department: varchar('department', { length: 255 }),
  jobTitle: varchar('job_title', { length: 255 }),
  employmentType: varchar('employment_type', { length: 50 }),
  startDate: timestamp('start_date', { mode: 'date' }),
  endDate: timestamp('end_date', { mode: 'date' }),
  salary: decimal('salary', { precision: 12, scale: 2 }),
  salaryType: varchar('salary_type', { length: 20 }),
  totalCompensation: decimal('total_compensation', { precision: 12, scale: 2 }),
  asOfDate: timestamp('as_of_date', { mode: 'date' }),
  reportedName: varchar('reported_name', { length: 500 }),
  sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  personIdx: index('idx_employment_person').on(table.personId),
  regionIdx: index('idx_employment_region').on(table.regionId),
  salaryIdx: index('idx_employment_salary').on(table.salary),
}));

export type GovernmentPosition = typeof governmentPositions.$inferSelect;
export type NewGovernmentPosition = typeof governmentPositions.$inferInsert;
export type EmploymentRecord = typeof employmentRecords.$inferSelect;
export type NewEmploymentRecord = typeof employmentRecords.$inferInsert;
```

Create `packages/db/src/schema/meetings.ts`:

```typescript
import { pgTable, uuid, varchar, text, time, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { contracts } from './contracts.js';
import { budgets } from './budgets.js';
import { extractedRecords } from './documents.js';

export const meetings = pgTable('meetings', {
  id: uuid('id').primaryKey().defaultRandom(),
  regionId: uuid('region_id').notNull().references(() => regions.id),
  bodyName: varchar('body_name', { length: 255 }),
  meetingDate: timestamp('meeting_date', { mode: 'date' }).notNull(),
  meetingTime: time('meeting_time'),
  meetingType: varchar('meeting_type', { length: 50 }),
  agendaUrl: text('agenda_url'),
  minutesUrl: text('minutes_url'),
  videoUrl: text('video_url'),
  status: varchar('status', { length: 50 }),
  sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const meetingItems = pgTable('meeting_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  meetingId: uuid('meeting_id').notNull().references(() => meetings.id),
  itemNumber: varchar('item_number', { length: 50 }),
  title: text('title'),
  description: text('description'),
  itemType: varchar('item_type', { length: 50 }),
  outcome: varchar('outcome', { length: 50 }),
  voteTally: jsonb('vote_tally').$type<{ yes: number; no: number; abstain: number }>(),
  relatedContractId: uuid('related_contract_id').references(() => contracts.id),
  relatedBudgetId: uuid('related_budget_id').references(() => budgets.id),
  metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export type Meeting = typeof meetings.$inferSelect;
export type NewMeeting = typeof meetings.$inferInsert;
export type MeetingItem = typeof meetingItems.$inferSelect;
export type NewMeetingItem = typeof meetingItems.$inferInsert;
```

Create `packages/db/src/schema/relationships.ts`:

```typescript
import { pgTable, uuid, varchar, text, decimal, boolean, jsonb, timestamp, index, unique } from 'drizzle-orm/pg-core';

export const entityRelationships = pgTable('entity_relationships', {
  id: uuid('id').primaryKey().defaultRandom(),
  entityAType: varchar('entity_a_type', { length: 50 }).notNull(),
  entityAId: uuid('entity_a_id').notNull(),
  entityBType: varchar('entity_b_type', { length: 50 }).notNull(),
  entityBId: uuid('entity_b_id').notNull(),
  relationshipType: varchar('relationship_type', { length: 50 }).notNull(),
  isDirectional: boolean('is_directional').default(true),
  startDate: timestamp('start_date', { mode: 'date' }),
  endDate: timestamp('end_date', { mode: 'date' }),
  confidence: decimal('confidence', { precision: 3, scale: 2 }).notNull(),
  discoveryMethod: varchar('discovery_method', { length: 50 }),
  evidence: jsonb('evidence').default([]).$type<Array<Record<string, unknown>>>(),
  createdBy: varchar('created_by', { length: 50 }),
  verifiedBy: varchar('verified_by', { length: 255 }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  sourceExtractedRecordIds: uuid('source_extracted_record_ids').array(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  entityAIdx: index('idx_relationships_entity_a').on(table.entityAType, table.entityAId),
  entityBIdx: index('idx_relationships_entity_b').on(table.entityBType, table.entityBId),
  typeIdx: index('idx_relationships_type').on(table.relationshipType),
  confidenceIdx: index('idx_relationships_confidence').on(table.confidence),
  uniqueRelationship: unique().on(table.entityAType, table.entityAId, table.entityBType, table.entityBId, table.relationshipType),
}));

export type EntityRelationship = typeof entityRelationships.$inferSelect;
export type NewEntityRelationship = typeof entityRelationships.$inferInsert;
```

Create `packages/db/src/schema/anomalies.ts`:

```typescript
import { pgTable, uuid, varchar, text, decimal, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';

export const anomalies = pgTable('anomalies', {
  id: uuid('id').primaryKey().defaultRandom(),
  anomalyType: varchar('anomaly_type', { length: 100 }).notNull(),
  severity: varchar('severity', { length: 20 }).notNull(),
  confidence: decimal('confidence', { precision: 3, scale: 2 }).notNull(),
  title: varchar('title', { length: 500 }),
  description: text('description'),
  regionId: uuid('region_id').references(() => regions.id),
  involvedEntities: jsonb('involved_entities').notNull().$type<Array<{ type: string; id: string; name?: string }>>(),
  evidence: jsonb('evidence').notNull().$type<Record<string, unknown>>(),
  status: varchar('status', { length: 50 }).default('new'),
  reviewedBy: varchar('reviewed_by', { length: 255 }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewNotes: text('review_notes'),
  detectedBy: varchar('detected_by', { length: 100 }),
  detectionParams: jsonb('detection_params').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  typeIdx: index('idx_anomalies_type').on(table.anomalyType),
  severityIdx: index('idx_anomalies_severity').on(table.severity),
  regionIdx: index('idx_anomalies_region').on(table.regionId),
  statusIdx: index('idx_anomalies_status').on(table.status),
}));

export const dataQualityIssues = pgTable('data_quality_issues', {
  id: uuid('id').primaryKey().defaultRandom(),
  entityType: varchar('entity_type', { length: 50 }).notNull(),
  entityId: uuid('entity_id').notNull(),
  issueType: varchar('issue_type', { length: 50 }).notNull(),
  fieldName: varchar('field_name', { length: 100 }),
  description: text('description'),
  status: varchar('status', { length: 20 }).default('open'),
  resolution: text('resolution'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
});

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  tableName: varchar('table_name', { length: 100 }).notNull(),
  recordId: uuid('record_id').notNull(),
  action: varchar('action', { length: 20 }).notNull(),
  oldValues: jsonb('old_values').$type<Record<string, unknown>>(),
  newValues: jsonb('new_values').$type<Record<string, unknown>>(),
  changedFields: text('changed_fields').array(),
  changedBy: varchar('changed_by', { length: 100 }),
  changeReason: text('change_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  tableIdx: index('idx_audit_table').on(table.tableName, table.recordId),
  timeIdx: index('idx_audit_time').on(table.createdAt),
}));

export type Anomaly = typeof anomalies.$inferSelect;
export type NewAnomaly = typeof anomalies.$inferInsert;
export type DataQualityIssue = typeof dataQualityIssues.$inferSelect;
export type NewDataQualityIssue = typeof dataQualityIssues.$inferInsert;
export type AuditLogEntry = typeof auditLog.$inferSelect;
export type NewAuditLogEntry = typeof auditLog.$inferInsert;
```

**Acceptance criteria:**
- [ ] `pnpm --filter @civitas/db build` succeeds
- [ ] `pnpm --filter @civitas/db generate` creates migration files
- [ ] `pnpm --filter @civitas/db migrate` applies migrations to database
- [ ] All tables are created in PostgreSQL
- [ ] Schema types are exported correctly

---

### Step 11: GitHub Actions CI

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  lint:
    name: Lint
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup pnpm
        uses: pnpm/action-setup@v2
        with:
          version: 8
          
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'
          
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
        
      - name: Lint
        run: pnpm lint
        
      - name: Check formatting
        run: pnpm format:check

  build:
    name: Build
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup pnpm
        uses: pnpm/action-setup@v2
        with:
          version: 8
          
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'
          
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
        
      - name: Build
        run: pnpm build

  test:
    name: Test
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: civitas
          POSTGRES_PASSWORD: civitas_dev
          POSTGRES_DB: civitas_records
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
      redis:
        image: redis:7-alpine
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    env:
      DATABASE_URL: postgresql://civitas:civitas_dev@localhost:5432/civitas_records
      REDIS_URL: redis://localhost:6379
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup pnpm
        uses: pnpm/action-setup@v2
        with:
          version: 8
          
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'
          
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
        
      - name: Build
        run: pnpm build
        
      - name: Run migrations
        run: pnpm db:migrate
        
      - name: Test
        run: pnpm test
```

**Acceptance criteria:**
- [ ] CI workflow file is valid YAML
- [ ] All jobs pass on a clean checkout

---

### Step 12: Create Placeholder Directories

```bash
# Create apps placeholder
mkdir -p apps
touch apps/.gitkeep

# Verify structure
tree -L 2 .
```

**Acceptance criteria:**
- [ ] `apps/` directory exists with `.gitkeep`
- [ ] All packages are in place

---

## Testing Requirements

### Unit Tests

Each package should have basic tests. Create these test files:

**packages/utils/src/hash.test.ts:**
```typescript
import { describe, it, expect } from 'vitest';
import { sha256, contentHash, urlHash } from './hash.js';

describe('hash utilities', () => {
  it('sha256 produces consistent output', () => {
    const result = sha256('test');
    expect(result).toBe('9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08');
  });
  
  it('contentHash handles strings', () => {
    const hash1 = contentHash('hello');
    const hash2 = contentHash('hello');
    expect(hash1).toBe(hash2);
  });
  
  it('urlHash normalizes URLs', () => {
    const hash1 = urlHash('https://Example.com/Path');
    const hash2 = urlHash('https://example.com/path');
    expect(hash1).toBe(hash2);
  });
});
```

**packages/utils/src/money.test.ts:**
```typescript
import { describe, it, expect } from 'vitest';
import { parseCurrency, formatCurrency, roundCents } from './money.js';

describe('money utilities', () => {
  it('parseCurrency handles common formats', () => {
    expect(parseCurrency('$1,234.56')).toBe(1234.56);
    expect(parseCurrency('1234.56')).toBe(1234.56);
    expect(parseCurrency('($100.00)')).toBe(-100);
  });
  
  it('formatCurrency produces USD format', () => {
    expect(formatCurrency(1234.56)).toBe('$1,234.56');
  });
  
  it('roundCents handles floating point', () => {
    expect(roundCents(1.005)).toBe(1.01);
    expect(roundCents(1.004)).toBe(1);
  });
});
```

### Integration Tests

Create `packages/db/src/client.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb, closeDb } from './client.js';
import { regions } from './schema/index.js';

describe('database client', () => {
  beforeAll(async () => {
    // Ensure connection works
    const db = getDb();
    expect(db).toBeDefined();
  });
  
  afterAll(async () => {
    await closeDb();
  });
  
  it('can query regions table', async () => {
    const db = getDb();
    const result = await db.select().from(regions).limit(1);
    expect(Array.isArray(result)).toBe(true);
  });
});
```

---

## Completion Criteria

All of the following must be true before Phase 0 is complete:

### Infrastructure
- [ ] `docker compose up -d` starts PostgreSQL and Redis
- [ ] `docker compose ps` shows both containers as healthy
- [ ] Can connect to PostgreSQL with psql
- [ ] Can connect to Redis with redis-cli

### Packages
- [ ] `pnpm install` succeeds with no errors
- [ ] `pnpm build` succeeds for all packages
- [ ] `pnpm lint` passes
- [ ] `pnpm format:check` passes

### Database
- [ ] `pnpm db:migrate` applies all migrations
- [ ] All tables exist in database (verify with `\dt` in psql)
- [ ] Schema types are correctly exported

### Tests
- [ ] `pnpm test` passes all unit tests
- [ ] Integration tests connect to database successfully

### CI
- [ ] GitHub Actions workflow is valid
- [ ] All jobs would pass (verify locally with `act` or similar)

---

## Handoff to Next Phase

After completing Phase 0, the following exists and is verified working:

1. **Infrastructure:**
   - Docker Compose with PostgreSQL 16 and Redis 7
   - Database has all tables created via migrations

2. **Packages:**
   - `@civitas/types` - All TypeScript types for the system
   - `@civitas/config` - Environment and configuration management
   - `@civitas/utils` - Logging, hashing, retry, date/money utilities
   - `@civitas/queue` - BullMQ queue utilities
   - `@civitas/db` - Drizzle schema and database client

3. **Development Environment:**
   - Turborepo builds all packages
   - ESLint and Prettier configured
   - Vitest for testing
   - GitHub Actions CI pipeline

**Phase 1 (Storage Service) can now:**
- Import types from `@civitas/types`
- Use database client from `@civitas/db`
- Use utilities from `@civitas/utils`
- Access configuration from `@civitas/config`
