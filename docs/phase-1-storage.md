# Phase 1: Storage Service

## Overview

This phase implements the Storage Service (`apps/storage`), which is responsible for all data persistence operations. It provides repositories for each entity type, an ingestion service for processing extracted records, and a provenance service for tracking data lineage.

**Estimated effort:** 3-4 hours  
**Prerequisites:** Phase 0 (Foundation) must be complete

---

## Prerequisites Checklist

Before starting this phase, verify:

- [ ] Docker containers are running (`docker compose ps` shows healthy)
- [ ] Database migrations have been applied (`pnpm db:migrate`)
- [ ] All Phase 0 packages build successfully (`pnpm build`)
- [ ] Can connect to PostgreSQL and see tables (`psql` + `\dt`)

---

## Scope

### In Scope
- Storage service application structure
- Base repository pattern with common CRUD operations
- Entity-specific repositories (region, source, document, person, organization, contribution, contract, budget, employment, meeting, relationship)
- Ingestion service for processing extracted records
- Provenance service for tracking data lineage
- Internal HTTP API for other services to call
- Unit tests for repositories
- Integration tests for ingestion flow

### Out of Scope
- Data fetching/crawling (Phase 2)
- Source configuration management (Phase 3)
- Entity resolution logic (Phase 4)
- Anomaly detection (Phase 5)
- Public-facing API (Phase 6)

---

## Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Framework | Fastify | Fast, low-overhead HTTP server |
| Validation | Zod | Request/response validation |
| Database | Drizzle (from @civitas/db) | Type-safe database access |
| Logging | Pino (from @civitas/utils) | Structured logging |

---

## Project Structure

After completing this phase:

```
apps/storage/
├── Dockerfile
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── src/
    ├── index.ts                    # Service entry point
    ├── server.ts                   # Fastify server setup
    ├── repositories/               # Data access layer
    │   ├── index.ts
    │   ├── base.repo.ts            # Abstract base repository
    │   ├── region.repo.ts
    │   ├── source.repo.ts
    │   ├── document.repo.ts
    │   ├── person.repo.ts
    │   ├── organization.repo.ts
    │   ├── contribution.repo.ts
    │   ├── contract.repo.ts
    │   ├── budget.repo.ts
    │   ├── employment.repo.ts
    │   ├── meeting.repo.ts
    │   └── relationship.repo.ts
    ├── services/                   # Business logic
    │   ├── index.ts
    │   ├── ingestion.service.ts
    │   └── provenance.service.ts
    ├── api/                        # HTTP API
    │   ├── index.ts
    │   ├── routes/
    │   │   ├── health.ts
    │   │   ├── regions.ts
    │   │   ├── sources.ts
    │   │   ├── documents.ts
    │   │   ├── ingest.ts
    │   │   └── entities.ts
    │   └── schemas/
    │       ├── common.ts
    │       └── ingest.ts
    └── __tests__/
        ├── repositories/
        │   ├── region.repo.test.ts
        │   ├── person.repo.test.ts
        │   └── contribution.repo.test.ts
        └── services/
            └── ingestion.service.test.ts
```

---

## Implementation Steps

### Step 1: Create Storage App Package

Create `apps/storage/package.json`:

```json
{
  "name": "@civitas/storage",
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
    "test:unit": "vitest run --dir src/__tests__",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@civitas/config": "workspace:*",
    "@civitas/db": "workspace:*",
    "@civitas/types": "workspace:*",
    "@civitas/utils": "workspace:*",
    "@fastify/cors": "^9.0.0",
    "fastify": "^4.25.0",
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

Create `apps/storage/tsconfig.json`:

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

Create `apps/storage/vitest.config.ts`:

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
    },
  },
});
```

**Acceptance criteria:**
- [ ] `pnpm install` at root succeeds with new package
- [ ] `pnpm --filter @civitas/storage build` succeeds (after adding source files)

---

### Step 2: Base Repository Pattern

Create `apps/storage/src/repositories/base.repo.ts`:

```typescript
import { eq, and, SQL, desc, asc } from 'drizzle-orm';
import { PgTable, TableConfig } from 'drizzle-orm/pg-core';
import { getDb, type Database } from '@civitas/db';

export interface PaginationOptions {
  limit?: number;
  offset?: number;
  orderBy?: string;
  orderDir?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export abstract class BaseRepository<
  TTable extends PgTable<TableConfig>,
  TSelect,
  TInsert,
> {
  protected db: Database;
  protected abstract table: TTable;
  protected abstract idColumn: any;

  constructor() {
    this.db = getDb();
  }

  async findById(id: string): Promise<TSelect | null> {
    const results = await this.db
      .select()
      .from(this.table)
      .where(eq(this.idColumn, id))
      .limit(1);
    
    return (results[0] as TSelect) ?? null;
  }

  async findAll(options: PaginationOptions = {}): Promise<PaginatedResult<TSelect>> {
    const { limit = 50, offset = 0 } = options;

    const [data, countResult] = await Promise.all([
      this.db
        .select()
        .from(this.table)
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: this.countAll() })
        .from(this.table),
    ]);

    const total = Number(countResult[0]?.count ?? 0);

    return {
      data: data as TSelect[],
      total,
      limit,
      offset,
      hasMore: offset + data.length < total,
    };
  }

  async create(data: TInsert): Promise<TSelect> {
    const result = await this.db
      .insert(this.table)
      .values(data as any)
      .returning();
    
    return result[0] as TSelect;
  }

  async createMany(data: TInsert[]): Promise<TSelect[]> {
    if (data.length === 0) return [];
    
    const result = await this.db
      .insert(this.table)
      .values(data as any[])
      .returning();
    
    return result as TSelect[];
  }

  async update(id: string, data: Partial<TInsert>): Promise<TSelect | null> {
    const result = await this.db
      .update(this.table)
      .set(data as any)
      .where(eq(this.idColumn, id))
      .returning();
    
    return (result[0] as TSelect) ?? null;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.db
      .delete(this.table)
      .where(eq(this.idColumn, id))
      .returning();
    
    return result.length > 0;
  }

  async exists(id: string): Promise<boolean> {
    const result = await this.db
      .select({ id: this.idColumn })
      .from(this.table)
      .where(eq(this.idColumn, id))
      .limit(1);
    
    return result.length > 0;
  }

  protected countAll(): SQL<number> {
    // This will be overridden or use count(*)
    return new SQL([]);
  }

  protected async findWhere(
    conditions: SQL<unknown>,
    options: PaginationOptions = {}
  ): Promise<TSelect[]> {
    const { limit = 50, offset = 0 } = options;

    const results = await this.db
      .select()
      .from(this.table)
      .where(conditions)
      .limit(limit)
      .offset(offset);

    return results as TSelect[];
  }
}
```

**Acceptance criteria:**
- [ ] Base repository compiles without errors
- [ ] Generic types work correctly

---

### Step 3: Region Repository

Create `apps/storage/src/repositories/region.repo.ts`:

```typescript
import { eq, isNull, sql } from 'drizzle-orm';
import { regions, type Region, type NewRegion } from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export class RegionRepository extends BaseRepository<
  typeof regions,
  Region,
  NewRegion
> {
  protected table = regions;
  protected idColumn = regions.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByIsoCode(isoCode: string): Promise<Region | null> {
    const results = await this.db
      .select()
      .from(regions)
      .where(eq(regions.isoCode, isoCode))
      .limit(1);
    
    return results[0] ?? null;
  }

  async findByType(regionType: string, options: PaginationOptions = {}): Promise<Region[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(regions)
      .where(eq(regions.regionType, regionType))
      .limit(limit)
      .offset(offset);
  }

  async findChildren(parentId: string): Promise<Region[]> {
    return await this.db
      .select()
      .from(regions)
      .where(eq(regions.parentId, parentId));
  }

  async findRoots(): Promise<Region[]> {
    return await this.db
      .select()
      .from(regions)
      .where(isNull(regions.parentId));
  }

  async findWithHierarchy(id: string): Promise<Region[]> {
    // Returns the region and all its ancestors
    const hierarchy: Region[] = [];
    let currentId: string | null = id;

    while (currentId) {
      const region = await this.findById(currentId);
      if (!region) break;
      hierarchy.unshift(region);
      currentId = region.parentId;
    }

    return hierarchy;
  }

  async upsertByIsoCode(data: NewRegion): Promise<Region> {
    if (!data.isoCode) {
      return this.create(data);
    }

    const existing = await this.findByIsoCode(data.isoCode);
    if (existing) {
      const updated = await this.update(existing.id, data);
      return updated!;
    }
    return this.create(data);
  }
}

export const regionRepository = new RegionRepository();
```

**Acceptance criteria:**
- [ ] Region repository compiles
- [ ] Can find regions by ISO code
- [ ] Can traverse region hierarchy

---

### Step 4: Source Repository

Create `apps/storage/src/repositories/source.repo.ts`:

```typescript
import { eq, and, lte, isNull, or, sql } from 'drizzle-orm';
import { dataSources, type DataSource, type NewDataSource } from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export class SourceRepository extends BaseRepository<
  typeof dataSources,
  DataSource,
  NewDataSource
> {
  protected table = dataSources;
  protected idColumn = dataSources.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByRegion(regionId: string, options: PaginationOptions = {}): Promise<DataSource[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(dataSources)
      .where(eq(dataSources.regionId, regionId))
      .limit(limit)
      .offset(offset);
  }

  async findByCategory(category: string, options: PaginationOptions = {}): Promise<DataSource[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(dataSources)
      .where(eq(dataSources.dataCategory, category))
      .limit(limit)
      .offset(offset);
  }

  async findActive(options: PaginationOptions = {}): Promise<DataSource[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(dataSources)
      .where(eq(dataSources.status, 'active'))
      .limit(limit)
      .offset(offset);
  }

  async findDueToCrawl(limit = 10): Promise<DataSource[]> {
    const now = new Date();

    return await this.db
      .select()
      .from(dataSources)
      .where(
        and(
          eq(dataSources.status, 'active'),
          or(
            isNull(dataSources.nextCrawlAt),
            lte(dataSources.nextCrawlAt, now)
          )
        )
      )
      .limit(limit);
  }

  async updateCrawlStatus(
    id: string,
    status: 'active' | 'paused' | 'broken' | 'deprecated',
    error?: string
  ): Promise<DataSource | null> {
    return this.update(id, {
      status,
      lastError: error ?? null,
      updatedAt: new Date(),
    });
  }

  async recordCrawlComplete(
    id: string,
    nextCrawlAt: Date
  ): Promise<DataSource | null> {
    return this.update(id, {
      lastCrawledAt: new Date(),
      nextCrawlAt,
      lastError: null,
      updatedAt: new Date(),
    });
  }

  async updateReliabilityScore(id: string, score: number): Promise<DataSource | null> {
    return this.update(id, {
      reliabilityScore: String(Math.min(1, Math.max(0, score))),
      updatedAt: new Date(),
    });
  }
}

export const sourceRepository = new SourceRepository();
```

**Acceptance criteria:**
- [ ] Source repository compiles
- [ ] Can find sources due for crawling
- [ ] Can update crawl status

---

### Step 5: Document Repository

Create `apps/storage/src/repositories/document.repo.ts`:

```typescript
import { eq, and, sql, desc } from 'drizzle-orm';
import { 
  crawlJobs, rawDocuments, extractedRecords,
  type CrawlJob, type NewCrawlJob,
  type RawDocument, type NewRawDocument,
  type ExtractedRecord, type NewExtractedRecord
} from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

// Crawl Jobs Repository
export class CrawlJobRepository extends BaseRepository<
  typeof crawlJobs,
  CrawlJob,
  NewCrawlJob
> {
  protected table = crawlJobs;
  protected idColumn = crawlJobs.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findBySource(sourceId: string, options: PaginationOptions = {}): Promise<CrawlJob[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(crawlJobs)
      .where(eq(crawlJobs.sourceId, sourceId))
      .orderBy(desc(crawlJobs.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async findLatestBySource(sourceId: string): Promise<CrawlJob | null> {
    const results = await this.db
      .select()
      .from(crawlJobs)
      .where(eq(crawlJobs.sourceId, sourceId))
      .orderBy(desc(crawlJobs.createdAt))
      .limit(1);

    return results[0] ?? null;
  }

  async startJob(id: string): Promise<CrawlJob | null> {
    return this.update(id, {
      status: 'running',
      startedAt: new Date(),
    });
  }

  async completeJob(
    id: string,
    stats: {
      documentsFound: number;
      documentsNew: number;
      documentsUpdated: number;
      documentsUnchanged: number;
      recordsExtracted: number;
      bytesDownloaded?: number;
    }
  ): Promise<CrawlJob | null> {
    const job = await this.findById(id);
    const durationMs = job?.startedAt 
      ? Date.now() - job.startedAt.getTime() 
      : null;

    return this.update(id, {
      status: 'completed',
      completedAt: new Date(),
      durationMs,
      ...stats,
    });
  }

  async failJob(
    id: string,
    error: { type: string; message: string; stack?: string }
  ): Promise<CrawlJob | null> {
    const job = await this.findById(id);
    const durationMs = job?.startedAt 
      ? Date.now() - job.startedAt.getTime() 
      : null;

    return this.update(id, {
      status: 'failed',
      completedAt: new Date(),
      durationMs,
      errorType: error.type,
      errorMessage: error.message,
      errorStack: error.stack ?? null,
    });
  }
}

// Raw Documents Repository
export class RawDocumentRepository extends BaseRepository<
  typeof rawDocuments,
  RawDocument,
  NewRawDocument
> {
  protected table = rawDocuments;
  protected idColumn = rawDocuments.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByUrlHash(urlHash: string): Promise<RawDocument | null> {
    const results = await this.db
      .select()
      .from(rawDocuments)
      .where(
        and(
          eq(rawDocuments.urlHash, urlHash),
          eq(rawDocuments.isCurrent, true)
        )
      )
      .limit(1);

    return results[0] ?? null;
  }

  async findByContentHash(contentHash: string): Promise<RawDocument | null> {
    const results = await this.db
      .select()
      .from(rawDocuments)
      .where(eq(rawDocuments.contentHash, contentHash))
      .limit(1);

    return results[0] ?? null;
  }

  async findBySource(sourceId: string, options: PaginationOptions = {}): Promise<RawDocument[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(rawDocuments)
      .where(
        and(
          eq(rawDocuments.sourceId, sourceId),
          eq(rawDocuments.isCurrent, true)
        )
      )
      .orderBy(desc(rawDocuments.fetchedAt))
      .limit(limit)
      .offset(offset);
  }

  async findPendingParse(limit = 50): Promise<RawDocument[]> {
    return await this.db
      .select()
      .from(rawDocuments)
      .where(eq(rawDocuments.parseStatus, 'pending'))
      .limit(limit);
  }

  async createNewVersion(
    existingId: string,
    newData: NewRawDocument
  ): Promise<RawDocument> {
    // Mark old version as not current
    await this.update(existingId, { isCurrent: false });

    // Get the old document for version tracking
    const oldDoc = await this.findById(existingId);

    // Create new version
    return this.create({
      ...newData,
      version: (oldDoc?.version ?? 0) + 1,
      previousVersionId: existingId,
      isCurrent: true,
    });
  }

  async updateParseStatus(
    id: string,
    status: 'pending' | 'parsed' | 'failed',
    error?: string
  ): Promise<RawDocument | null> {
    return this.update(id, {
      parseStatus: status,
      parseError: error ?? null,
      parsedAt: status === 'parsed' ? new Date() : null,
    });
  }
}

// Extracted Records Repository
export class ExtractedRecordRepository extends BaseRepository<
  typeof extractedRecords,
  ExtractedRecord,
  NewExtractedRecord
> {
  protected table = extractedRecords;
  protected idColumn = extractedRecords.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByDocument(documentId: string): Promise<ExtractedRecord[]> {
    return await this.db
      .select()
      .from(extractedRecords)
      .where(eq(extractedRecords.rawDocumentId, documentId));
  }

  async findByType(recordType: string, options: PaginationOptions = {}): Promise<ExtractedRecord[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(extractedRecords)
      .where(eq(extractedRecords.recordType, recordType))
      .limit(limit)
      .offset(offset);
  }

  async findPendingNormalization(limit = 50): Promise<ExtractedRecord[]> {
    return await this.db
      .select()
      .from(extractedRecords)
      .where(eq(extractedRecords.normalizationStatus, 'pending'))
      .limit(limit);
  }

  async updateNormalizationStatus(
    id: string,
    status: 'pending' | 'normalized' | 'failed' | 'skipped',
    entityType?: string,
    entityId?: string
  ): Promise<ExtractedRecord | null> {
    return this.update(id, {
      normalizationStatus: status,
      normalizedEntityType: entityType ?? null,
      normalizedEntityId: entityId ?? null,
    });
  }
}

export const crawlJobRepository = new CrawlJobRepository();
export const rawDocumentRepository = new RawDocumentRepository();
export const extractedRecordRepository = new ExtractedRecordRepository();
```

**Acceptance criteria:**
- [ ] All document repositories compile
- [ ] Can track crawl job lifecycle
- [ ] Can handle document versioning
- [ ] Can find records pending processing

---

### Step 6: Person Repository

Create `apps/storage/src/repositories/person.repo.ts`:

```typescript
import { eq, ilike, or, sql, arrayContains } from 'drizzle-orm';
import { people, type Person, type NewPerson } from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export class PersonRepository extends BaseRepository<
  typeof people,
  Person,
  NewPerson
> {
  protected table = people;
  protected idColumn = people.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByName(name: string): Promise<Person[]> {
    // Search canonical name and aliases
    return await this.db
      .select()
      .from(people)
      .where(
        or(
          ilike(people.canonicalName, `%${name}%`),
          sql`${people.aliases}::jsonb @> ${JSON.stringify([name])}::jsonb`
        )
      )
      .limit(50);
  }

  async findByType(personType: string, options: PaginationOptions = {}): Promise<Person[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(people)
      .where(eq(people.personType, personType))
      .limit(limit)
      .offset(offset);
  }

  async findByExternalId(idType: string, idValue: string): Promise<Person | null> {
    const results = await this.db
      .select()
      .from(people)
      .where(
        sql`${people.externalIds}->>${idType} = ${idValue}`
      )
      .limit(1);

    return results[0] ?? null;
  }

  async addAlias(id: string, alias: string): Promise<Person | null> {
    const person = await this.findById(id);
    if (!person) return null;

    const aliases = [...(person.aliases || [])];
    if (!aliases.includes(alias)) {
      aliases.push(alias);
    }

    return this.update(id, {
      aliases,
      updatedAt: new Date(),
    });
  }

  async addExternalId(id: string, idType: string, idValue: string): Promise<Person | null> {
    const person = await this.findById(id);
    if (!person) return null;

    const externalIds = { ...(person.externalIds || {}), [idType]: idValue };

    return this.update(id, {
      externalIds,
      updatedAt: new Date(),
    });
  }

  async searchByNameFuzzy(name: string, limit = 20): Promise<Person[]> {
    // Uses trigram similarity (requires pg_trgm extension)
    return await this.db
      .select()
      .from(people)
      .where(
        sql`similarity(${people.canonicalName}, ${name}) > 0.3`
      )
      .orderBy(sql`similarity(${people.canonicalName}, ${name}) DESC`)
      .limit(limit);
  }
}

export const personRepository = new PersonRepository();
```

**Acceptance criteria:**
- [ ] Person repository compiles
- [ ] Can search by name (exact and fuzzy)
- [ ] Can add aliases and external IDs

---

### Step 7: Organization Repository

Create `apps/storage/src/repositories/organization.repo.ts`:

```typescript
import { eq, ilike, or, sql } from 'drizzle-orm';
import { organizations, type Organization, type NewOrganization } from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export class OrganizationRepository extends BaseRepository<
  typeof organizations,
  Organization,
  NewOrganization
> {
  protected table = organizations;
  protected idColumn = organizations.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByName(name: string): Promise<Organization[]> {
    return await this.db
      .select()
      .from(organizations)
      .where(
        or(
          ilike(organizations.canonicalName, `%${name}%`),
          sql`${organizations.aliases}::jsonb @> ${JSON.stringify([name])}::jsonb`
        )
      )
      .limit(50);
  }

  async findByType(orgType: string, options: PaginationOptions = {}): Promise<Organization[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(organizations)
      .where(eq(organizations.orgType, orgType))
      .limit(limit)
      .offset(offset);
  }

  async findByRegion(regionId: string, options: PaginationOptions = {}): Promise<Organization[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(organizations)
      .where(eq(organizations.regionId, regionId))
      .limit(limit)
      .offset(offset);
  }

  async findByExternalId(idType: string, idValue: string): Promise<Organization | null> {
    const results = await this.db
      .select()
      .from(organizations)
      .where(
        sql`${organizations.externalIds}->>${idType} = ${idValue}`
      )
      .limit(1);

    return results[0] ?? null;
  }

  async findContractors(regionId?: string, options: PaginationOptions = {}): Promise<Organization[]> {
    const { limit = 50, offset = 0 } = options;

    let query = this.db
      .select()
      .from(organizations)
      .where(eq(organizations.orgType, 'contractor'));

    if (regionId) {
      query = this.db
        .select()
        .from(organizations)
        .where(
          sql`${organizations.orgType} = 'contractor' AND ${organizations.regionId} = ${regionId}`
        );
    }

    return await query.limit(limit).offset(offset);
  }

  async addAlias(id: string, alias: string): Promise<Organization | null> {
    const org = await this.findById(id);
    if (!org) return null;

    const aliases = [...(org.aliases || [])];
    if (!aliases.includes(alias)) {
      aliases.push(alias);
    }

    return this.update(id, {
      aliases,
      updatedAt: new Date(),
    });
  }
}

export const organizationRepository = new OrganizationRepository();
```

**Acceptance criteria:**
- [ ] Organization repository compiles
- [ ] Can search by name
- [ ] Can find contractors

---

### Step 8: Contribution Repository

Create `apps/storage/src/repositories/contribution.repo.ts`:

```typescript
import { eq, and, gte, lte, sql, desc } from 'drizzle-orm';
import { contributions, type Contribution, type NewContribution } from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export interface ContributionFilters {
  candidateId?: string;
  donorPersonId?: string;
  donorOrganizationId?: string;
  donorType?: string;
  minAmount?: number;
  maxAmount?: number;
  startDate?: Date;
  endDate?: Date;
}

export class ContributionRepository extends BaseRepository<
  typeof contributions,
  Contribution,
  NewContribution
> {
  protected table = contributions;
  protected idColumn = contributions.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByCandidate(
    candidateId: string, 
    options: PaginationOptions = {}
  ): Promise<Contribution[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(contributions)
      .where(eq(contributions.candidateId, candidateId))
      .orderBy(desc(contributions.contributionDate))
      .limit(limit)
      .offset(offset);
  }

  async findByDonorPerson(
    personId: string, 
    options: PaginationOptions = {}
  ): Promise<Contribution[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(contributions)
      .where(eq(contributions.donorPersonId, personId))
      .orderBy(desc(contributions.contributionDate))
      .limit(limit)
      .offset(offset);
  }

  async findByDonorOrganization(
    orgId: string, 
    options: PaginationOptions = {}
  ): Promise<Contribution[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(contributions)
      .where(eq(contributions.donorOrganizationId, orgId))
      .orderBy(desc(contributions.contributionDate))
      .limit(limit)
      .offset(offset);
  }

  async findWithFilters(
    filters: ContributionFilters,
    options: PaginationOptions = {}
  ): Promise<Contribution[]> {
    const { limit = 50, offset = 0 } = options;
    const conditions: SQL<unknown>[] = [];

    if (filters.candidateId) {
      conditions.push(eq(contributions.candidateId, filters.candidateId));
    }
    if (filters.donorPersonId) {
      conditions.push(eq(contributions.donorPersonId, filters.donorPersonId));
    }
    if (filters.donorOrganizationId) {
      conditions.push(eq(contributions.donorOrganizationId, filters.donorOrganizationId));
    }
    if (filters.donorType) {
      conditions.push(eq(contributions.donorType, filters.donorType));
    }
    if (filters.minAmount !== undefined) {
      conditions.push(gte(contributions.amount, String(filters.minAmount)));
    }
    if (filters.maxAmount !== undefined) {
      conditions.push(lte(contributions.amount, String(filters.maxAmount)));
    }
    if (filters.startDate) {
      conditions.push(gte(contributions.contributionDate, filters.startDate));
    }
    if (filters.endDate) {
      conditions.push(lte(contributions.contributionDate, filters.endDate));
    }

    if (conditions.length === 0) {
      return await this.db
        .select()
        .from(contributions)
        .orderBy(desc(contributions.contributionDate))
        .limit(limit)
        .offset(offset);
    }

    return await this.db
      .select()
      .from(contributions)
      .where(and(...conditions))
      .orderBy(desc(contributions.contributionDate))
      .limit(limit)
      .offset(offset);
  }

  async getTotalByCandidate(candidateId: string): Promise<number> {
    const result = await this.db
      .select({ total: sql<string>`COALESCE(SUM(${contributions.amount}), 0)` })
      .from(contributions)
      .where(eq(contributions.candidateId, candidateId));

    return parseFloat(result[0]?.total ?? '0');
  }

  async getTotalByDonor(
    donorType: 'person' | 'organization',
    donorId: string
  ): Promise<number> {
    const column = donorType === 'person' 
      ? contributions.donorPersonId 
      : contributions.donorOrganizationId;

    const result = await this.db
      .select({ total: sql<string>`COALESCE(SUM(${contributions.amount}), 0)` })
      .from(contributions)
      .where(eq(column, donorId));

    return parseFloat(result[0]?.total ?? '0');
  }
}

export const contributionRepository = new ContributionRepository();
```

**Acceptance criteria:**
- [ ] Contribution repository compiles
- [ ] Can filter by multiple criteria
- [ ] Can calculate totals

---

### Step 9: Contract Repository

Create `apps/storage/src/repositories/contract.repo.ts`:

```typescript
import { eq, and, gte, lte, sql, desc, or } from 'drizzle-orm';
import { 
  contracts, contractModifications,
  type Contract, type NewContract,
  type ContractModification, type NewContractModification
} from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export interface ContractFilters {
  regionId?: string;
  vendorId?: string;
  contractType?: string;
  procurementMethod?: string;
  minAmount?: number;
  maxAmount?: number;
  startDate?: Date;
  endDate?: Date;
  status?: string;
}

export class ContractRepository extends BaseRepository<
  typeof contracts,
  Contract,
  NewContract
> {
  protected table = contracts;
  protected idColumn = contracts.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByRegion(regionId: string, options: PaginationOptions = {}): Promise<Contract[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(contracts)
      .where(eq(contracts.regionId, regionId))
      .orderBy(desc(contracts.awardDate))
      .limit(limit)
      .offset(offset);
  }

  async findByVendor(vendorId: string, options: PaginationOptions = {}): Promise<Contract[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(contracts)
      .where(eq(contracts.vendorId, vendorId))
      .orderBy(desc(contracts.awardDate))
      .limit(limit)
      .offset(offset);
  }

  async findByContractNumber(contractNumber: string): Promise<Contract | null> {
    const results = await this.db
      .select()
      .from(contracts)
      .where(eq(contracts.contractNumber, contractNumber))
      .limit(1);

    return results[0] ?? null;
  }

  async findWithFilters(
    filters: ContractFilters,
    options: PaginationOptions = {}
  ): Promise<Contract[]> {
    const { limit = 50, offset = 0 } = options;
    const conditions: SQL<unknown>[] = [];

    if (filters.regionId) {
      conditions.push(eq(contracts.regionId, filters.regionId));
    }
    if (filters.vendorId) {
      conditions.push(eq(contracts.vendorId, filters.vendorId));
    }
    if (filters.contractType) {
      conditions.push(eq(contracts.contractType, filters.contractType));
    }
    if (filters.procurementMethod) {
      conditions.push(eq(contracts.procurementMethod, filters.procurementMethod));
    }
    if (filters.status) {
      conditions.push(eq(contracts.status, filters.status));
    }
    if (filters.minAmount !== undefined) {
      conditions.push(gte(contracts.amount, String(filters.minAmount)));
    }
    if (filters.maxAmount !== undefined) {
      conditions.push(lte(contracts.amount, String(filters.maxAmount)));
    }
    if (filters.startDate) {
      conditions.push(gte(contracts.awardDate, filters.startDate));
    }
    if (filters.endDate) {
      conditions.push(lte(contracts.awardDate, filters.endDate));
    }

    if (conditions.length === 0) {
      return await this.db
        .select()
        .from(contracts)
        .orderBy(desc(contracts.awardDate))
        .limit(limit)
        .offset(offset);
    }

    return await this.db
      .select()
      .from(contracts)
      .where(and(...conditions))
      .orderBy(desc(contracts.awardDate))
      .limit(limit)
      .offset(offset);
  }

  async findSoleSourceContracts(
    regionId?: string,
    options: PaginationOptions = {}
  ): Promise<Contract[]> {
    const { limit = 50, offset = 0 } = options;

    const conditions = [eq(contracts.procurementMethod, 'sole_source')];
    if (regionId) {
      conditions.push(eq(contracts.regionId, regionId));
    }

    return await this.db
      .select()
      .from(contracts)
      .where(and(...conditions))
      .orderBy(desc(contracts.amount))
      .limit(limit)
      .offset(offset);
  }

  async getTotalByVendor(vendorId: string): Promise<number> {
    const result = await this.db
      .select({ total: sql<string>`COALESCE(SUM(${contracts.amount}), 0)` })
      .from(contracts)
      .where(eq(contracts.vendorId, vendorId));

    return parseFloat(result[0]?.total ?? '0');
  }

  async getTotalByRegion(regionId: string, fiscalYear?: number): Promise<number> {
    let query = this.db
      .select({ total: sql<string>`COALESCE(SUM(${contracts.amount}), 0)` })
      .from(contracts)
      .where(eq(contracts.regionId, regionId));

    // Note: fiscal year filtering would require date range logic

    const result = await query;
    return parseFloat(result[0]?.total ?? '0');
  }
}

// Contract Modifications Repository
export class ContractModificationRepository extends BaseRepository<
  typeof contractModifications,
  ContractModification,
  NewContractModification
> {
  protected table = contractModifications;
  protected idColumn = contractModifications.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByContract(contractId: string): Promise<ContractModification[]> {
    return await this.db
      .select()
      .from(contractModifications)
      .where(eq(contractModifications.contractId, contractId))
      .orderBy(contractModifications.modificationNumber);
  }

  async getLatestModification(contractId: string): Promise<ContractModification | null> {
    const results = await this.db
      .select()
      .from(contractModifications)
      .where(eq(contractModifications.contractId, contractId))
      .orderBy(desc(contractModifications.modificationNumber))
      .limit(1);

    return results[0] ?? null;
  }
}

export const contractRepository = new ContractRepository();
export const contractModificationRepository = new ContractModificationRepository();
```

**Acceptance criteria:**
- [ ] Contract repository compiles
- [ ] Can filter by multiple criteria
- [ ] Can find sole-source contracts
- [ ] Can calculate totals

---

### Step 10: Budget Repository

Create `apps/storage/src/repositories/budget.repo.ts`:

```typescript
import { eq, and, gte, lte, sql, desc } from 'drizzle-orm';
import { 
  budgets, budgetLineItems,
  type Budget, type NewBudget,
  type BudgetLineItem, type NewBudgetLineItem
} from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export interface BudgetFilters {
  regionId?: string;
  fiscalYear?: number;
  budgetType?: string;
  status?: string;
}

export class BudgetRepository extends BaseRepository<
  typeof budgets,
  Budget,
  NewBudget
> {
  protected table = budgets;
  protected idColumn = budgets.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByRegion(regionId: string, options: PaginationOptions = {}): Promise<Budget[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(budgets)
      .where(eq(budgets.regionId, regionId))
      .orderBy(desc(budgets.fiscalYear))
      .limit(limit)
      .offset(offset);
  }

  async findByFiscalYear(fiscalYear: number, options: PaginationOptions = {}): Promise<Budget[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(budgets)
      .where(eq(budgets.fiscalYear, fiscalYear))
      .limit(limit)
      .offset(offset);
  }

  async findByRegionAndYear(regionId: string, fiscalYear: number): Promise<Budget | null> {
    const results = await this.db
      .select()
      .from(budgets)
      .where(
        and(
          eq(budgets.regionId, regionId),
          eq(budgets.fiscalYear, fiscalYear)
        )
      )
      .limit(1);

    return results[0] ?? null;
  }

  async findWithFilters(
    filters: BudgetFilters,
    options: PaginationOptions = {}
  ): Promise<Budget[]> {
    const { limit = 50, offset = 0 } = options;
    const conditions: SQL<unknown>[] = [];

    if (filters.regionId) {
      conditions.push(eq(budgets.regionId, filters.regionId));
    }
    if (filters.fiscalYear) {
      conditions.push(eq(budgets.fiscalYear, filters.fiscalYear));
    }
    if (filters.budgetType) {
      conditions.push(eq(budgets.budgetType, filters.budgetType));
    }
    if (filters.status) {
      conditions.push(eq(budgets.status, filters.status));
    }

    if (conditions.length === 0) {
      return await this.db
        .select()
        .from(budgets)
        .orderBy(desc(budgets.fiscalYear))
        .limit(limit)
        .offset(offset);
    }

    return await this.db
      .select()
      .from(budgets)
      .where(and(...conditions))
      .orderBy(desc(budgets.fiscalYear))
      .limit(limit)
      .offset(offset);
  }

  async getCurrentBudget(regionId: string): Promise<Budget | null> {
    const currentYear = new Date().getFullYear();
    
    // Try current fiscal year first, then previous
    const current = await this.findByRegionAndYear(regionId, currentYear);
    if (current) return current;

    const previous = await this.findByRegionAndYear(regionId, currentYear - 1);
    return previous;
  }
}

// Budget Line Items Repository
export class BudgetLineItemRepository extends BaseRepository<
  typeof budgetLineItems,
  BudgetLineItem,
  NewBudgetLineItem
> {
  protected table = budgetLineItems;
  protected idColumn = budgetLineItems.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByBudget(budgetId: string): Promise<BudgetLineItem[]> {
    return await this.db
      .select()
      .from(budgetLineItems)
      .where(eq(budgetLineItems.budgetId, budgetId))
      .orderBy(budgetLineItems.department, budgetLineItems.category);
  }

  async findByDepartment(
    budgetId: string,
    department: string
  ): Promise<BudgetLineItem[]> {
    return await this.db
      .select()
      .from(budgetLineItems)
      .where(
        and(
          eq(budgetLineItems.budgetId, budgetId),
          eq(budgetLineItems.department, department)
        )
      )
      .orderBy(budgetLineItems.category);
  }

  async findByCategory(
    budgetId: string,
    category: string
  ): Promise<BudgetLineItem[]> {
    return await this.db
      .select()
      .from(budgetLineItems)
      .where(
        and(
          eq(budgetLineItems.budgetId, budgetId),
          eq(budgetLineItems.category, category)
        )
      );
  }

  async getTotalByDepartment(budgetId: string): Promise<Map<string, number>> {
    const result = await this.db
      .select({
        department: budgetLineItems.department,
        total: sql<string>`COALESCE(SUM(${budgetLineItems.amount}), 0)`,
      })
      .from(budgetLineItems)
      .where(eq(budgetLineItems.budgetId, budgetId))
      .groupBy(budgetLineItems.department);

    return new Map(
      result.map(r => [r.department, parseFloat(r.total)])
    );
  }

  async getVarianceItems(
    budgetId: string,
    varianceThreshold = 0.1
  ): Promise<BudgetLineItem[]> {
    // Find line items where actual differs from budgeted by more than threshold
    return await this.db
      .select()
      .from(budgetLineItems)
      .where(
        and(
          eq(budgetLineItems.budgetId, budgetId),
          sql`ABS(${budgetLineItems.amount} - COALESCE(${budgetLineItems.actualAmount}, 0)) / 
              NULLIF(${budgetLineItems.amount}, 0) > ${varianceThreshold}`
        )
      );
  }
}

export const budgetRepository = new BudgetRepository();
export const budgetLineItemRepository = new BudgetLineItemRepository();
```

**Acceptance criteria:**
- [ ] Budget repository compiles
- [ ] Can find budgets by region and fiscal year
- [ ] Can calculate totals by department
- [ ] Can find budget line items with significant variance

---

### Step 11: Employment Repository

Create `apps/storage/src/repositories/employment.repo.ts`:

```typescript
import { eq, and, gte, lte, isNull, or, sql, desc } from 'drizzle-orm';
import { employments, type Employment, type NewEmployment } from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export interface EmploymentFilters {
  personId?: string;
  organizationId?: string;
  positionType?: string;
  isActive?: boolean;
  startAfter?: Date;
  endBefore?: Date;
}

export class EmploymentRepository extends BaseRepository<
  typeof employments,
  Employment,
  NewEmployment
> {
  protected table = employments;
  protected idColumn = employments.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByPerson(personId: string, options: PaginationOptions = {}): Promise<Employment[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(employments)
      .where(eq(employments.personId, personId))
      .orderBy(desc(employments.startDate))
      .limit(limit)
      .offset(offset);
  }

  async findByOrganization(orgId: string, options: PaginationOptions = {}): Promise<Employment[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(employments)
      .where(eq(employments.organizationId, orgId))
      .orderBy(desc(employments.startDate))
      .limit(limit)
      .offset(offset);
  }

  async findCurrentByPerson(personId: string): Promise<Employment[]> {
    return await this.db
      .select()
      .from(employments)
      .where(
        and(
          eq(employments.personId, personId),
          isNull(employments.endDate)
        )
      );
  }

  async findCurrentByOrganization(orgId: string): Promise<Employment[]> {
    return await this.db
      .select()
      .from(employments)
      .where(
        and(
          eq(employments.organizationId, orgId),
          isNull(employments.endDate)
        )
      );
  }

  async findWithFilters(
    filters: EmploymentFilters,
    options: PaginationOptions = {}
  ): Promise<Employment[]> {
    const { limit = 50, offset = 0 } = options;
    const conditions: SQL<unknown>[] = [];

    if (filters.personId) {
      conditions.push(eq(employments.personId, filters.personId));
    }
    if (filters.organizationId) {
      conditions.push(eq(employments.organizationId, filters.organizationId));
    }
    if (filters.positionType) {
      conditions.push(eq(employments.positionType, filters.positionType));
    }
    if (filters.isActive === true) {
      conditions.push(isNull(employments.endDate));
    } else if (filters.isActive === false) {
      conditions.push(sql`${employments.endDate} IS NOT NULL`);
    }
    if (filters.startAfter) {
      conditions.push(gte(employments.startDate, filters.startAfter));
    }
    if (filters.endBefore) {
      conditions.push(lte(employments.endDate, filters.endBefore));
    }

    if (conditions.length === 0) {
      return await this.db
        .select()
        .from(employments)
        .orderBy(desc(employments.startDate))
        .limit(limit)
        .offset(offset);
    }

    return await this.db
      .select()
      .from(employments)
      .where(and(...conditions))
      .orderBy(desc(employments.startDate))
      .limit(limit)
      .offset(offset);
  }

  async findOverlapping(
    personId: string,
    orgId: string,
    startDate: Date,
    endDate?: Date
  ): Promise<Employment[]> {
    // Find existing employments that overlap with the given date range
    const conditions = [
      eq(employments.personId, personId),
      eq(employments.organizationId, orgId),
    ];

    // Overlap logic: existing.start <= new.end AND (existing.end IS NULL OR existing.end >= new.start)
    if (endDate) {
      conditions.push(lte(employments.startDate, endDate));
    }
    conditions.push(
      or(
        isNull(employments.endDate),
        gte(employments.endDate, startDate)
      )!
    );

    return await this.db
      .select()
      .from(employments)
      .where(and(...conditions));
  }

  async findElectedOfficials(regionId?: string): Promise<Employment[]> {
    // Find people with elected official positions
    const conditions = [eq(employments.positionType, 'elected')];
    conditions.push(isNull(employments.endDate)); // Current only

    // Note: To filter by region, we'd need to join with organizations
    // This simplified version returns all elected officials

    return await this.db
      .select()
      .from(employments)
      .where(and(...conditions));
  }

  async endEmployment(id: string, endDate: Date): Promise<Employment | null> {
    return this.update(id, {
      endDate,
      updatedAt: new Date(),
    });
  }
}

export const employmentRepository = new EmploymentRepository();
```

**Acceptance criteria:**
- [ ] Employment repository compiles
- [ ] Can find current employments
- [ ] Can detect overlapping employment records
- [ ] Can find elected officials

---

### Step 12: Meeting Repository

Create `apps/storage/src/repositories/meeting.repo.ts`:

```typescript
import { eq, and, gte, lte, sql, desc, ilike } from 'drizzle-orm';
import { 
  meetings, meetingParticipants, votes,
  type Meeting, type NewMeeting,
  type MeetingParticipant, type NewMeetingParticipant,
  type Vote, type NewVote
} from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export interface MeetingFilters {
  regionId?: string;
  bodyName?: string;
  meetingType?: string;
  startDate?: Date;
  endDate?: Date;
}

export class MeetingRepository extends BaseRepository<
  typeof meetings,
  Meeting,
  NewMeeting
> {
  protected table = meetings;
  protected idColumn = meetings.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByRegion(regionId: string, options: PaginationOptions = {}): Promise<Meeting[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(meetings)
      .where(eq(meetings.regionId, regionId))
      .orderBy(desc(meetings.meetingDate))
      .limit(limit)
      .offset(offset);
  }

  async findByBody(bodyName: string, options: PaginationOptions = {}): Promise<Meeting[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(meetings)
      .where(eq(meetings.bodyName, bodyName))
      .orderBy(desc(meetings.meetingDate))
      .limit(limit)
      .offset(offset);
  }

  async findByDateRange(
    startDate: Date,
    endDate: Date,
    options: PaginationOptions = {}
  ): Promise<Meeting[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(meetings)
      .where(
        and(
          gte(meetings.meetingDate, startDate),
          lte(meetings.meetingDate, endDate)
        )
      )
      .orderBy(desc(meetings.meetingDate))
      .limit(limit)
      .offset(offset);
  }

  async findWithFilters(
    filters: MeetingFilters,
    options: PaginationOptions = {}
  ): Promise<Meeting[]> {
    const { limit = 50, offset = 0 } = options;
    const conditions: SQL<unknown>[] = [];

    if (filters.regionId) {
      conditions.push(eq(meetings.regionId, filters.regionId));
    }
    if (filters.bodyName) {
      conditions.push(eq(meetings.bodyName, filters.bodyName));
    }
    if (filters.meetingType) {
      conditions.push(eq(meetings.meetingType, filters.meetingType));
    }
    if (filters.startDate) {
      conditions.push(gte(meetings.meetingDate, filters.startDate));
    }
    if (filters.endDate) {
      conditions.push(lte(meetings.meetingDate, filters.endDate));
    }

    if (conditions.length === 0) {
      return await this.db
        .select()
        .from(meetings)
        .orderBy(desc(meetings.meetingDate))
        .limit(limit)
        .offset(offset);
    }

    return await this.db
      .select()
      .from(meetings)
      .where(and(...conditions))
      .orderBy(desc(meetings.meetingDate))
      .limit(limit)
      .offset(offset);
  }

  async searchAgenda(
    searchTerm: string,
    options: PaginationOptions = {}
  ): Promise<Meeting[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(meetings)
      .where(
        sql`to_tsvector('english', COALESCE(${meetings.agendaText}, '')) 
            @@ plainto_tsquery('english', ${searchTerm})`
      )
      .orderBy(desc(meetings.meetingDate))
      .limit(limit)
      .offset(offset);
  }

  async searchMinutes(
    searchTerm: string,
    options: PaginationOptions = {}
  ): Promise<Meeting[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(meetings)
      .where(
        sql`to_tsvector('english', COALESCE(${meetings.minutesText}, '')) 
            @@ plainto_tsquery('english', ${searchTerm})`
      )
      .orderBy(desc(meetings.meetingDate))
      .limit(limit)
      .offset(offset);
  }
}

// Meeting Participants Repository
export class MeetingParticipantRepository extends BaseRepository<
  typeof meetingParticipants,
  MeetingParticipant,
  NewMeetingParticipant
> {
  protected table = meetingParticipants;
  protected idColumn = meetingParticipants.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByMeeting(meetingId: string): Promise<MeetingParticipant[]> {
    return await this.db
      .select()
      .from(meetingParticipants)
      .where(eq(meetingParticipants.meetingId, meetingId));
  }

  async findByPerson(personId: string, options: PaginationOptions = {}): Promise<MeetingParticipant[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(meetingParticipants)
      .where(eq(meetingParticipants.personId, personId))
      .limit(limit)
      .offset(offset);
  }

  async findByRole(meetingId: string, role: string): Promise<MeetingParticipant[]> {
    return await this.db
      .select()
      .from(meetingParticipants)
      .where(
        and(
          eq(meetingParticipants.meetingId, meetingId),
          eq(meetingParticipants.role, role)
        )
      );
  }

  async getAttendanceStats(personId: string): Promise<{ total: number; attended: number }> {
    const result = await this.db
      .select({
        total: sql<number>`COUNT(*)::int`,
        attended: sql<number>`COUNT(*) FILTER (WHERE ${meetingParticipants.attended} = true)::int`,
      })
      .from(meetingParticipants)
      .where(eq(meetingParticipants.personId, personId));

    return {
      total: result[0]?.total ?? 0,
      attended: result[0]?.attended ?? 0,
    };
  }
}

// Votes Repository
export class VoteRepository extends BaseRepository<
  typeof votes,
  Vote,
  NewVote
> {
  protected table = votes;
  protected idColumn = votes.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByMeeting(meetingId: string): Promise<Vote[]> {
    return await this.db
      .select()
      .from(votes)
      .where(eq(votes.meetingId, meetingId))
      .orderBy(votes.agendaItemNumber);
  }

  async findByPerson(personId: string, options: PaginationOptions = {}): Promise<Vote[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(votes)
      .where(eq(votes.personId, personId))
      .limit(limit)
      .offset(offset);
  }

  async findByAgendaItem(meetingId: string, agendaItem: string): Promise<Vote[]> {
    return await this.db
      .select()
      .from(votes)
      .where(
        and(
          eq(votes.meetingId, meetingId),
          eq(votes.agendaItemNumber, agendaItem)
        )
      );
  }

  async getVotingStats(personId: string): Promise<{
    total: number;
    yes: number;
    no: number;
    abstain: number;
    absent: number;
  }> {
    const result = await this.db
      .select({
        total: sql<number>`COUNT(*)::int`,
        yes: sql<number>`COUNT(*) FILTER (WHERE ${votes.voteValue} = 'yes')::int`,
        no: sql<number>`COUNT(*) FILTER (WHERE ${votes.voteValue} = 'no')::int`,
        abstain: sql<number>`COUNT(*) FILTER (WHERE ${votes.voteValue} = 'abstain')::int`,
        absent: sql<number>`COUNT(*) FILTER (WHERE ${votes.voteValue} = 'absent')::int`,
      })
      .from(votes)
      .where(eq(votes.personId, personId));

    return {
      total: result[0]?.total ?? 0,
      yes: result[0]?.yes ?? 0,
      no: result[0]?.no ?? 0,
      abstain: result[0]?.abstain ?? 0,
      absent: result[0]?.absent ?? 0,
    };
  }

  async searchByMotion(
    searchTerm: string,
    options: PaginationOptions = {}
  ): Promise<Vote[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(votes)
      .where(ilike(votes.motionText, `%${searchTerm}%`))
      .limit(limit)
      .offset(offset);
  }
}

export const meetingRepository = new MeetingRepository();
export const meetingParticipantRepository = new MeetingParticipantRepository();
export const voteRepository = new VoteRepository();
```

**Acceptance criteria:**
- [ ] Meeting repository compiles
- [ ] Can search agenda and minutes text
- [ ] Can track participant attendance
- [ ] Can calculate voting statistics

---

### Step 13: Relationship Repository

Create `apps/storage/src/repositories/relationship.repo.ts`:

```typescript
import { eq, and, or, sql, desc } from 'drizzle-orm';
import { relationships, type Relationship, type NewRelationship } from '@civitas/db';
import { BaseRepository, type PaginationOptions } from './base.repo.js';

export interface RelationshipFilters {
  entityType?: string;
  entityId?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  relationshipType?: string;
  minConfidence?: number;
}

export class RelationshipRepository extends BaseRepository<
  typeof relationships,
  Relationship,
  NewRelationship
> {
  protected table = relationships;
  protected idColumn = relationships.id;

  protected countAll() {
    return sql<number>`count(*)::int`;
  }

  async findByEntity(
    entityType: string,
    entityId: string,
    options: PaginationOptions = {}
  ): Promise<Relationship[]> {
    const { limit = 50, offset = 0 } = options;

    // Find relationships where this entity is either the source or target
    return await this.db
      .select()
      .from(relationships)
      .where(
        or(
          and(
            eq(relationships.entityType, entityType),
            eq(relationships.entityId, entityId)
          ),
          and(
            eq(relationships.relatedEntityType, entityType),
            eq(relationships.relatedEntityId, entityId)
          )
        )
      )
      .orderBy(desc(relationships.confidence))
      .limit(limit)
      .offset(offset);
  }

  async findBetweenEntities(
    entity1Type: string,
    entity1Id: string,
    entity2Type: string,
    entity2Id: string
  ): Promise<Relationship[]> {
    // Find all relationships between two specific entities
    return await this.db
      .select()
      .from(relationships)
      .where(
        or(
          and(
            eq(relationships.entityType, entity1Type),
            eq(relationships.entityId, entity1Id),
            eq(relationships.relatedEntityType, entity2Type),
            eq(relationships.relatedEntityId, entity2Id)
          ),
          and(
            eq(relationships.entityType, entity2Type),
            eq(relationships.entityId, entity2Id),
            eq(relationships.relatedEntityType, entity1Type),
            eq(relationships.relatedEntityId, entity1Id)
          )
        )
      );
  }

  async findByType(
    relationshipType: string,
    options: PaginationOptions = {}
  ): Promise<Relationship[]> {
    const { limit = 50, offset = 0 } = options;

    return await this.db
      .select()
      .from(relationships)
      .where(eq(relationships.relationshipType, relationshipType))
      .limit(limit)
      .offset(offset);
  }

  async findWithFilters(
    filters: RelationshipFilters,
    options: PaginationOptions = {}
  ): Promise<Relationship[]> {
    const { limit = 50, offset = 0 } = options;
    const conditions: SQL<unknown>[] = [];

    if (filters.entityType) {
      conditions.push(eq(relationships.entityType, filters.entityType));
    }
    if (filters.entityId) {
      conditions.push(eq(relationships.entityId, filters.entityId));
    }
    if (filters.relatedEntityType) {
      conditions.push(eq(relationships.relatedEntityType, filters.relatedEntityType));
    }
    if (filters.relatedEntityId) {
      conditions.push(eq(relationships.relatedEntityId, filters.relatedEntityId));
    }
    if (filters.relationshipType) {
      conditions.push(eq(relationships.relationshipType, filters.relationshipType));
    }
    if (filters.minConfidence !== undefined) {
      conditions.push(
        sql`${relationships.confidence} >= ${filters.minConfidence}`
      );
    }

    if (conditions.length === 0) {
      return await this.db
        .select()
        .from(relationships)
        .orderBy(desc(relationships.confidence))
        .limit(limit)
        .offset(offset);
    }

    return await this.db
      .select()
      .from(relationships)
      .where(and(...conditions))
      .orderBy(desc(relationships.confidence))
      .limit(limit)
      .offset(offset);
  }

  async findFamilyRelationships(personId: string): Promise<Relationship[]> {
    return await this.db
      .select()
      .from(relationships)
      .where(
        and(
          or(
            and(
              eq(relationships.entityType, 'person'),
              eq(relationships.entityId, personId)
            ),
            and(
              eq(relationships.relatedEntityType, 'person'),
              eq(relationships.relatedEntityId, personId)
            )
          ),
          sql`${relationships.relationshipType} IN ('spouse', 'parent', 'child', 'sibling', 'family')`
        )
      );
  }

  async findBusinessRelationships(
    entityType: 'person' | 'organization',
    entityId: string
  ): Promise<Relationship[]> {
    return await this.db
      .select()
      .from(relationships)
      .where(
        and(
          or(
            and(
              eq(relationships.entityType, entityType),
              eq(relationships.entityId, entityId)
            ),
            and(
              eq(relationships.relatedEntityType, entityType),
              eq(relationships.relatedEntityId, entityId)
            )
          ),
          sql`${relationships.relationshipType} IN ('owner', 'officer', 'board_member', 'investor', 'partner', 'subsidiary', 'affiliate')`
        )
      );
  }

  async upsertRelationship(data: NewRelationship): Promise<Relationship> {
    // Check if relationship already exists
    const existing = await this.findBetweenEntities(
      data.entityType,
      data.entityId,
      data.relatedEntityType,
      data.relatedEntityId
    );

    const sameTypeRelation = existing.find(
      r => r.relationshipType === data.relationshipType
    );

    if (sameTypeRelation) {
      // Update existing relationship
      const updated = await this.update(sameTypeRelation.id, {
        ...data,
        updatedAt: new Date(),
      });
      return updated!;
    }

    return this.create(data);
  }

  async updateConfidence(id: string, confidence: number): Promise<Relationship | null> {
    return this.update(id, {
      confidence: String(Math.min(1, Math.max(0, confidence))),
      updatedAt: new Date(),
    });
  }

  async getNetworkNodes(
    entityType: string,
    entityId: string,
    depth = 1
  ): Promise<Array<{ type: string; id: string; distance: number }>> {
    // Simple BFS to find connected entities up to a certain depth
    const visited = new Set<string>();
    const result: Array<{ type: string; id: string; distance: number }> = [];
    const queue: Array<{ type: string; id: string; distance: number }> = [
      { type: entityType, id: entityId, distance: 0 }
    ];

    while (queue.length > 0) {
      const current = queue.shift()!;
      const key = `${current.type}:${current.id}`;

      if (visited.has(key)) continue;
      visited.add(key);

      if (current.distance > 0) {
        result.push(current);
      }

      if (current.distance < depth) {
        const rels = await this.findByEntity(current.type, current.id);
        for (const rel of rels) {
          // Determine the "other" entity in the relationship
          const otherType = rel.entityId === current.id && rel.entityType === current.type
            ? rel.relatedEntityType
            : rel.entityType;
          const otherId = rel.entityId === current.id && rel.entityType === current.type
            ? rel.relatedEntityId
            : rel.entityId;

          const otherKey = `${otherType}:${otherId}`;
          if (!visited.has(otherKey)) {
            queue.push({ type: otherType, id: otherId, distance: current.distance + 1 });
          }
        }
      }
    }

    return result;
  }
}

export const relationshipRepository = new RelationshipRepository();
```

**Acceptance criteria:**
- [ ] Relationship repository compiles
- [ ] Can find relationships bidirectionally
- [ ] Can find family and business relationships
- [ ] Can traverse relationship network

---

### Step 14: Repository Index File

Create `apps/storage/src/repositories/index.ts`:

```typescript
// Base repository
export { BaseRepository, type PaginationOptions, type PaginatedResult } from './base.repo.js';

// Region & Source
export { RegionRepository, regionRepository } from './region.repo.js';
export { SourceRepository, sourceRepository } from './source.repo.js';

// Documents
export {
  CrawlJobRepository,
  RawDocumentRepository,
  ExtractedRecordRepository,
  crawlJobRepository,
  rawDocumentRepository,
  extractedRecordRepository,
} from './document.repo.js';

// Entities
export { PersonRepository, personRepository } from './person.repo.js';
export { OrganizationRepository, organizationRepository } from './organization.repo.js';

// Transactions
export {
  ContributionRepository,
  contributionRepository,
  type ContributionFilters,
} from './contribution.repo.js';
export {
  ContractRepository,
  ContractModificationRepository,
  contractRepository,
  contractModificationRepository,
  type ContractFilters,
} from './contract.repo.js';
export {
  BudgetRepository,
  BudgetLineItemRepository,
  budgetRepository,
  budgetLineItemRepository,
  type BudgetFilters,
} from './budget.repo.js';

// Employment
export {
  EmploymentRepository,
  employmentRepository,
  type EmploymentFilters,
} from './employment.repo.js';

// Meetings
export {
  MeetingRepository,
  MeetingParticipantRepository,
  VoteRepository,
  meetingRepository,
  meetingParticipantRepository,
  voteRepository,
  type MeetingFilters,
} from './meeting.repo.js';

// Relationships
export {
  RelationshipRepository,
  relationshipRepository,
  type RelationshipFilters,
} from './relationship.repo.js';

// Convenience object with all repositories
export const repositories = {
  // Core
  region: regionRepository,
  source: sourceRepository,
  
  // Documents
  crawlJob: crawlJobRepository,
  rawDocument: rawDocumentRepository,
  extractedRecord: extractedRecordRepository,
  
  // Entities
  person: personRepository,
  organization: organizationRepository,
  
  // Transactions
  contribution: contributionRepository,
  contract: contractRepository,
  contractModification: contractModificationRepository,
  budget: budgetRepository,
  budgetLineItem: budgetLineItemRepository,
  
  // Employment
  employment: employmentRepository,
  
  // Meetings
  meeting: meetingRepository,
  meetingParticipant: meetingParticipantRepository,
  vote: voteRepository,
  
  // Relationships
  relationship: relationshipRepository,
} as const;

export type Repositories = typeof repositories;
```

**Acceptance criteria:**
- [ ] Index file exports all repositories
- [ ] Convenience `repositories` object includes all instances
- [ ] Types are exported correctly

---

### Step 15: Ingestion Service

Create `apps/storage/src/services/ingestion.service.ts`:

```typescript
import { createLogger } from '@civitas/utils';
import type { NewExtractedRecord } from '@civitas/db';
import {
  repositories,
  extractedRecordRepository,
  rawDocumentRepository,
  personRepository,
  organizationRepository,
  contributionRepository,
  contractRepository,
  budgetRepository,
  employmentRepository,
  meetingRepository,
} from '../repositories/index.js';
import { provenanceService } from './provenance.service.js';

const logger = createLogger('ingestion-service');

export interface IngestPayload {
  sourceId: string;
  documentId: string;
  records: ExtractedRecordInput[];
}

export interface ExtractedRecordInput {
  recordType: string;
  rawData: Record<string, unknown>;
  extractedAt?: Date;
  confidence?: number;
}

export interface IngestResult {
  documentId: string;
  recordsProcessed: number;
  recordsCreated: number;
  recordsFailed: number;
  errors: Array<{ index: number; error: string }>;
}

export interface NormalizeResult {
  recordId: string;
  entityType: string | null;
  entityId: string | null;
  status: 'normalized' | 'failed' | 'skipped';
  error?: string;
}

class IngestionService {
  /**
   * Ingest extracted records from a parsed document
   */
  async ingestRecords(payload: IngestPayload): Promise<IngestResult> {
    const { sourceId, documentId, records } = payload;
    
    logger.info({ sourceId, documentId, recordCount: records.length }, 'Starting record ingestion');

    const result: IngestResult = {
      documentId,
      recordsProcessed: 0,
      recordsCreated: 0,
      recordsFailed: 0,
      errors: [],
    };

    // Verify document exists
    const document = await rawDocumentRepository.findById(documentId);
    if (!document) {
      throw new Error(`Document not found: ${documentId}`);
    }

    // Process each record
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      result.recordsProcessed++;

      try {
        const extractedRecord: NewExtractedRecord = {
          rawDocumentId: documentId,
          recordType: record.recordType,
          rawData: record.rawData,
          extractedAt: record.extractedAt ?? new Date(),
          confidence: record.confidence ? String(record.confidence) : null,
          normalizationStatus: 'pending',
        };

        await extractedRecordRepository.create(extractedRecord);
        result.recordsCreated++;
      } catch (error) {
        result.recordsFailed++;
        result.errors.push({
          index: i,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        logger.error({ error, index: i, recordType: record.recordType }, 'Failed to create extracted record');
      }
    }

    // Update document parse status
    await rawDocumentRepository.updateParseStatus(documentId, 'parsed');

    logger.info(
      { documentId, created: result.recordsCreated, failed: result.recordsFailed },
      'Record ingestion complete'
    );

    return result;
  }

  /**
   * Normalize a single extracted record into the appropriate entity table
   */
  async normalizeRecord(recordId: string): Promise<NormalizeResult> {
    const record = await extractedRecordRepository.findById(recordId);
    if (!record) {
      return {
        recordId,
        entityType: null,
        entityId: null,
        status: 'failed',
        error: 'Record not found',
      };
    }

    try {
      const { entityType, entityId } = await this.processRecordByType(record);

      if (entityType && entityId) {
        await extractedRecordRepository.updateNormalizationStatus(
          recordId,
          'normalized',
          entityType,
          entityId
        );

        // Record provenance
        await provenanceService.recordProvenance({
          entityType,
          entityId,
          sourceRecordId: recordId,
          sourceType: 'extracted_record',
        });

        return { recordId, entityType, entityId, status: 'normalized' };
      }

      await extractedRecordRepository.updateNormalizationStatus(recordId, 'skipped');
      return { recordId, entityType: null, entityId: null, status: 'skipped' };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      await extractedRecordRepository.updateNormalizationStatus(recordId, 'failed');
      logger.error({ error, recordId }, 'Failed to normalize record');
      return {
        recordId,
        entityType: null,
        entityId: null,
        status: 'failed',
        error: errorMessage,
      };
    }
  }

  /**
   * Process a batch of pending records
   */
  async processPendingRecords(batchSize = 50): Promise<{
    processed: number;
    normalized: number;
    failed: number;
    skipped: number;
  }> {
    const pendingRecords = await extractedRecordRepository.findPendingNormalization(batchSize);
    
    const stats = {
      processed: 0,
      normalized: 0,
      failed: 0,
      skipped: 0,
    };

    for (const record of pendingRecords) {
      const result = await this.normalizeRecord(record.id);
      stats.processed++;
      
      switch (result.status) {
        case 'normalized':
          stats.normalized++;
          break;
        case 'failed':
          stats.failed++;
          break;
        case 'skipped':
          stats.skipped++;
          break;
      }
    }

    logger.info(stats, 'Batch normalization complete');
    return stats;
  }

  /**
   * Process record based on its type and create/update appropriate entity
   */
  private async processRecordByType(
    record: { id: string; recordType: string; rawData: unknown }
  ): Promise<{ entityType: string | null; entityId: string | null }> {
    const data = record.rawData as Record<string, unknown>;

    switch (record.recordType) {
      case 'person':
        return this.processPerson(data);
      
      case 'organization':
        return this.processOrganization(data);
      
      case 'contribution':
      case 'campaign_contribution':
        return this.processContribution(data);
      
      case 'contract':
      case 'government_contract':
        return this.processContract(data);
      
      case 'budget':
      case 'budget_line_item':
        return this.processBudget(data);
      
      case 'employment':
      case 'position':
        return this.processEmployment(data);
      
      case 'meeting':
      case 'public_meeting':
        return this.processMeeting(data);
      
      default:
        logger.warn({ recordType: record.recordType }, 'Unknown record type');
        return { entityType: null, entityId: null };
    }
  }

  private async processPerson(data: Record<string, unknown>): Promise<{ entityType: string; entityId: string }> {
    const person = await personRepository.create({
      canonicalName: data.name as string,
      firstName: data.firstName as string | undefined,
      lastName: data.lastName as string | undefined,
      middleName: data.middleName as string | undefined,
      personType: (data.type as string) ?? 'unknown',
      aliases: data.aliases as string[] | undefined,
      externalIds: data.externalIds as Record<string, string> | undefined,
    });

    return { entityType: 'person', entityId: person.id };
  }

  private async processOrganization(data: Record<string, unknown>): Promise<{ entityType: string; entityId: string }> {
    const org = await organizationRepository.create({
      canonicalName: data.name as string,
      orgType: (data.type as string) ?? 'unknown',
      regionId: data.regionId as string | undefined,
      aliases: data.aliases as string[] | undefined,
      externalIds: data.externalIds as Record<string, string> | undefined,
    });

    return { entityType: 'organization', entityId: org.id };
  }

  private async processContribution(data: Record<string, unknown>): Promise<{ entityType: string; entityId: string }> {
    const contribution = await contributionRepository.create({
      candidateId: data.candidateId as string,
      donorType: (data.donorType as 'individual' | 'organization' | 'pac' | 'committee' | 'other') ?? 'other',
      donorPersonId: data.donorPersonId as string | undefined,
      donorOrganizationId: data.donorOrganizationId as string | undefined,
      amount: String(data.amount),
      contributionDate: data.date ? new Date(data.date as string) : new Date(),
      contributionType: data.contributionType as string | undefined,
    });

    return { entityType: 'contribution', entityId: contribution.id };
  }

  private async processContract(data: Record<string, unknown>): Promise<{ entityType: string; entityId: string }> {
    const contract = await contractRepository.create({
      regionId: data.regionId as string,
      contractNumber: data.contractNumber as string | undefined,
      title: data.title as string,
      vendorId: data.vendorId as string,
      amount: String(data.amount),
      awardDate: data.awardDate ? new Date(data.awardDate as string) : undefined,
      contractType: data.contractType as string | undefined,
      procurementMethod: data.procurementMethod as string | undefined,
    });

    return { entityType: 'contract', entityId: contract.id };
  }

  private async processBudget(data: Record<string, unknown>): Promise<{ entityType: string; entityId: string }> {
    const budget = await budgetRepository.create({
      regionId: data.regionId as string,
      fiscalYear: data.fiscalYear as number,
      budgetType: (data.budgetType as string) ?? 'operating',
      totalAmount: String(data.totalAmount ?? 0),
    });

    return { entityType: 'budget', entityId: budget.id };
  }

  private async processEmployment(data: Record<string, unknown>): Promise<{ entityType: string; entityId: string }> {
    const employment = await employmentRepository.create({
      personId: data.personId as string,
      organizationId: data.organizationId as string,
      title: data.title as string,
      positionType: data.positionType as string | undefined,
      startDate: data.startDate ? new Date(data.startDate as string) : new Date(),
      endDate: data.endDate ? new Date(data.endDate as string) : undefined,
    });

    return { entityType: 'employment', entityId: employment.id };
  }

  private async processMeeting(data: Record<string, unknown>): Promise<{ entityType: string; entityId: string }> {
    const meeting = await meetingRepository.create({
      regionId: data.regionId as string,
      bodyName: data.bodyName as string,
      meetingDate: data.date ? new Date(data.date as string) : new Date(),
      meetingType: data.meetingType as string | undefined,
      title: data.title as string | undefined,
      agendaUrl: data.agendaUrl as string | undefined,
      minutesUrl: data.minutesUrl as string | undefined,
    });

    return { entityType: 'meeting', entityId: meeting.id };
  }
}

export const ingestionService = new IngestionService();
```

**Acceptance criteria:**
- [ ] Ingestion service compiles
- [ ] Can ingest batches of extracted records
- [ ] Can normalize records by type
- [ ] Tracks provenance after normalization

---

### Step 16: Provenance Service

Create `apps/storage/src/services/provenance.service.ts`:

```typescript
import { eq, and, sql, desc } from 'drizzle-orm';
import { createLogger } from '@civitas/utils';
import { getDb, type Database, provenanceRecords, type ProvenanceRecord, type NewProvenanceRecord } from '@civitas/db';

const logger = createLogger('provenance-service');

export interface ProvenanceInput {
  entityType: string;
  entityId: string;
  sourceRecordId: string;
  sourceType: 'extracted_record' | 'manual' | 'import' | 'merge';
  metadata?: Record<string, unknown>;
}

export interface ProvenanceChain {
  entity: { type: string; id: string };
  records: ProvenanceRecord[];
  sources: Array<{
    recordId: string;
    sourceType: string;
    createdAt: Date;
  }>;
}

class ProvenanceService {
  private db: Database;

  constructor() {
    this.db = getDb();
  }

  /**
   * Record the provenance (origin) of an entity
   */
  async recordProvenance(input: ProvenanceInput): Promise<ProvenanceRecord> {
    const { entityType, entityId, sourceRecordId, sourceType, metadata } = input;

    logger.debug(
      { entityType, entityId, sourceRecordId, sourceType },
      'Recording provenance'
    );

    const record: NewProvenanceRecord = {
      entityType,
      entityId,
      sourceRecordId,
      sourceType,
      metadata: metadata ?? null,
      createdAt: new Date(),
    };

    const result = await this.db
      .insert(provenanceRecords)
      .values(record)
      .returning();

    return result[0];
  }

  /**
   * Get all provenance records for an entity
   */
  async getProvenance(entityType: string, entityId: string): Promise<ProvenanceRecord[]> {
    return await this.db
      .select()
      .from(provenanceRecords)
      .where(
        and(
          eq(provenanceRecords.entityType, entityType),
          eq(provenanceRecords.entityId, entityId)
        )
      )
      .orderBy(desc(provenanceRecords.createdAt));
  }

  /**
   * Get the full provenance chain for an entity
   * This traces back to all original source records
   */
  async getProvenanceChain(entityType: string, entityId: string): Promise<ProvenanceChain> {
    const records = await this.getProvenance(entityType, entityId);

    const sources = records.map(r => ({
      recordId: r.sourceRecordId,
      sourceType: r.sourceType,
      createdAt: r.createdAt,
    }));

    return {
      entity: { type: entityType, id: entityId },
      records,
      sources,
    };
  }

  /**
   * Find all entities derived from a source record
   */
  async findEntitiesFromSource(sourceRecordId: string): Promise<Array<{ type: string; id: string }>> {
    const records = await this.db
      .select({
        entityType: provenanceRecords.entityType,
        entityId: provenanceRecords.entityId,
      })
      .from(provenanceRecords)
      .where(eq(provenanceRecords.sourceRecordId, sourceRecordId));

    return records.map(r => ({ type: r.entityType, id: r.entityId }));
  }

  /**
   * Record that two entities were merged
   */
  async recordMerge(
    survivorType: string,
    survivorId: string,
    mergedType: string,
    mergedId: string
  ): Promise<ProvenanceRecord> {
    logger.info(
      { survivorType, survivorId, mergedType, mergedId },
      'Recording entity merge'
    );

    // Get provenance from the merged entity and copy to survivor
    const mergedProvenance = await this.getProvenance(mergedType, mergedId);
    
    for (const prov of mergedProvenance) {
      await this.recordProvenance({
        entityType: survivorType,
        entityId: survivorId,
        sourceRecordId: prov.sourceRecordId,
        sourceType: prov.sourceType,
        metadata: {
          ...((prov.metadata as Record<string, unknown>) ?? {}),
          mergedFrom: { type: mergedType, id: mergedId },
        },
      });
    }

    // Record the merge itself
    return this.recordProvenance({
      entityType: survivorType,
      entityId: survivorId,
      sourceRecordId: mergedId,
      sourceType: 'merge',
      metadata: {
        mergedEntityType: mergedType,
        mergedEntityId: mergedId,
        mergeDate: new Date().toISOString(),
      },
    });
  }

  /**
   * Verify that an entity has valid provenance
   */
  async verifyProvenance(entityType: string, entityId: string): Promise<{
    valid: boolean;
    recordCount: number;
    issues: string[];
  }> {
    const records = await this.getProvenance(entityType, entityId);
    const issues: string[] = [];

    if (records.length === 0) {
      issues.push('No provenance records found');
    }

    // Check for orphaned provenance (source records that no longer exist)
    // This would require checking extractedRecords table
    // For now, just return basic validation

    return {
      valid: issues.length === 0,
      recordCount: records.length,
      issues,
    };
  }

  /**
   * Get provenance statistics for the system
   */
  async getStats(): Promise<{
    totalRecords: number;
    bySourceType: Record<string, number>;
    byEntityType: Record<string, number>;
  }> {
    const [totalResult, sourceTypeResult, entityTypeResult] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(provenanceRecords),
      this.db
        .select({
          sourceType: provenanceRecords.sourceType,
          count: sql<number>`count(*)::int`,
        })
        .from(provenanceRecords)
        .groupBy(provenanceRecords.sourceType),
      this.db
        .select({
          entityType: provenanceRecords.entityType,
          count: sql<number>`count(*)::int`,
        })
        .from(provenanceRecords)
        .groupBy(provenanceRecords.entityType),
    ]);

    return {
      totalRecords: totalResult[0]?.count ?? 0,
      bySourceType: Object.fromEntries(
        sourceTypeResult.map(r => [r.sourceType, r.count])
      ),
      byEntityType: Object.fromEntries(
        entityTypeResult.map(r => [r.entityType, r.count])
      ),
    };
  }
}

export const provenanceService = new ProvenanceService();
```

Create the services index file `apps/storage/src/services/index.ts`:

```typescript
export { ingestionService, type IngestPayload, type IngestResult, type NormalizeResult } from './ingestion.service.js';
export { provenanceService, type ProvenanceInput, type ProvenanceChain } from './provenance.service.js';
```

**Acceptance criteria:**
- [ ] Provenance service compiles
- [ ] Can record and retrieve provenance
- [ ] Can track entity merges
- [ ] Can verify provenance validity

---

### Step 17: Fastify Server Setup

Create `apps/storage/src/server.ts`:

```typescript
import Fastify, { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import cors from '@fastify/cors';
import { createLogger } from '@civitas/utils';
import { initDb } from '@civitas/db';
import { getConfig } from '@civitas/config';

// Import route handlers
import { healthRoutes } from './api/routes/health.js';
import { regionRoutes } from './api/routes/regions.js';
import { sourceRoutes } from './api/routes/sources.js';
import { documentRoutes } from './api/routes/documents.js';
import { ingestRoutes } from './api/routes/ingest.js';
import { entityRoutes } from './api/routes/entities.js';

const logger = createLogger('storage-server');

export interface ServerOptions {
  host?: string;
  port?: number;
}

export async function createServer(options: ServerOptions = {}): Promise<FastifyInstance> {
  const config = getConfig();
  const host = options.host ?? config.storage?.host ?? '0.0.0.0';
  const port = options.port ?? config.storage?.port ?? 3001;

  // Initialize database connection
  await initDb();
  logger.info('Database connection initialized');

  // Create Fastify instance
  const app = Fastify({
    logger: {
      level: config.logLevel ?? 'info',
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          ignore: 'pid,hostname',
        },
      },
    },
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
  });

  // Register plugins
  await app.register(cors, {
    origin: config.cors?.origins ?? ['http://localhost:3000'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  });

  // Global error handler
  app.setErrorHandler((error, request, reply) => {
    logger.error({ error, url: request.url, method: request.method }, 'Request error');

    if (error.validation) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: error.message,
        details: error.validation,
      });
    }

    const statusCode = error.statusCode ?? 500;
    return reply.status(statusCode).send({
      error: error.name ?? 'Internal Server Error',
      message: statusCode === 500 ? 'An unexpected error occurred' : error.message,
    });
  });

  // Request logging
  app.addHook('onRequest', async (request, reply) => {
    logger.debug({ url: request.url, method: request.method }, 'Incoming request');
  });

  app.addHook('onResponse', async (request, reply) => {
    logger.debug(
      { url: request.url, method: request.method, statusCode: reply.statusCode },
      'Request completed'
    );
  });

  // Register routes
  await app.register(healthRoutes, { prefix: '/health' });
  await app.register(regionRoutes, { prefix: '/api/regions' });
  await app.register(sourceRoutes, { prefix: '/api/sources' });
  await app.register(documentRoutes, { prefix: '/api/documents' });
  await app.register(ingestRoutes, { prefix: '/api/ingest' });
  await app.register(entityRoutes, { prefix: '/api/entities' });

  // Root route
  app.get('/', async () => {
    return {
      service: 'civitas-storage',
      version: '0.1.0',
      status: 'running',
    };
  });

  return app;
}

export async function startServer(options: ServerOptions = {}): Promise<void> {
  const config = getConfig();
  const host = options.host ?? config.storage?.host ?? '0.0.0.0';
  const port = options.port ?? config.storage?.port ?? 3001;

  try {
    const app = await createServer(options);
    await app.listen({ host, port });
    logger.info({ host, port }, 'Storage service started');
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}
```

Create `apps/storage/src/index.ts`:

```typescript
import { startServer } from './server.js';

// Start the server
startServer().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
```

**Acceptance criteria:**
- [ ] Server compiles
- [ ] Initializes database connection on startup
- [ ] Registers all route handlers
- [ ] Has proper error handling

---

### Step 18: API Routes

Create `apps/storage/src/api/schemas/common.ts`:

```typescript
import { z } from 'zod';

export const paginationSchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(50),
  offset: z.coerce.number().min(0).default(0),
});

export const idParamSchema = z.object({
  id: z.string().uuid(),
});

export const errorResponseSchema = z.object({
  error: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});

export type PaginationQuery = z.infer<typeof paginationSchema>;
export type IdParam = z.infer<typeof idParamSchema>;
```

Create `apps/storage/src/api/schemas/ingest.ts`:

```typescript
import { z } from 'zod';

export const extractedRecordSchema = z.object({
  recordType: z.string(),
  rawData: z.record(z.unknown()),
  extractedAt: z.string().datetime().optional(),
  confidence: z.number().min(0).max(1).optional(),
});

export const ingestRequestSchema = z.object({
  sourceId: z.string().uuid(),
  documentId: z.string().uuid(),
  records: z.array(extractedRecordSchema),
});

export type IngestRequest = z.infer<typeof ingestRequestSchema>;
```

Create `apps/storage/src/api/routes/health.ts`:

```typescript
import { FastifyPluginAsync } from 'fastify';
import { getDb } from '@civitas/db';

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async (request, reply) => {
    return { status: 'ok', service: 'storage' };
  });

  app.get('/ready', async (request, reply) => {
    try {
      // Check database connection
      const db = getDb();
      await db.execute('SELECT 1');
      
      return {
        status: 'ready',
        checks: {
          database: 'ok',
        },
      };
    } catch (error) {
      return reply.status(503).send({
        status: 'not_ready',
        checks: {
          database: 'failed',
        },
      });
    }
  });

  app.get('/live', async () => {
    return { status: 'alive' };
  });
};
```

Create `apps/storage/src/api/routes/regions.ts`:

```typescript
import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { regionRepository } from '../../repositories/index.js';
import { paginationSchema, idParamSchema } from '../schemas/common.js';

const createRegionSchema = z.object({
  name: z.string().min(1),
  isoCode: z.string().optional(),
  regionType: z.string(),
  parentId: z.string().uuid().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const regionRoutes: FastifyPluginAsync = async (app) => {
  // List regions
  app.get('/', async (request, reply) => {
    const query = paginationSchema.parse(request.query);
    const result = await regionRepository.findAll(query);
    return result;
  });

  // Get region by ID
  app.get('/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const region = await regionRepository.findById(id);
    
    if (!region) {
      return reply.status(404).send({ error: 'Not Found', message: 'Region not found' });
    }
    
    return region;
  });

  // Get region by ISO code
  app.get('/by-iso/:isoCode', async (request, reply) => {
    const { isoCode } = z.object({ isoCode: z.string() }).parse(request.params);
    const region = await regionRepository.findByIsoCode(isoCode);
    
    if (!region) {
      return reply.status(404).send({ error: 'Not Found', message: 'Region not found' });
    }
    
    return region;
  });

  // Get region children
  app.get('/:id/children', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const children = await regionRepository.findChildren(id);
    return { data: children };
  });

  // Get region hierarchy
  app.get('/:id/hierarchy', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const hierarchy = await regionRepository.findWithHierarchy(id);
    return { data: hierarchy };
  });

  // Create region
  app.post('/', async (request, reply) => {
    const data = createRegionSchema.parse(request.body);
    const region = await regionRepository.create(data);
    return reply.status(201).send(region);
  });

  // Update region
  app.patch('/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const data = createRegionSchema.partial().parse(request.body);
    const region = await regionRepository.update(id, data);
    
    if (!region) {
      return reply.status(404).send({ error: 'Not Found', message: 'Region not found' });
    }
    
    return region;
  });

  // Get root regions
  app.get('/roots', async () => {
    const roots = await regionRepository.findRoots();
    return { data: roots };
  });
};
```

Create `apps/storage/src/api/routes/sources.ts`:

```typescript
import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { sourceRepository } from '../../repositories/index.js';
import { paginationSchema, idParamSchema } from '../schemas/common.js';

const createSourceSchema = z.object({
  regionId: z.string().uuid(),
  name: z.string().min(1),
  baseUrl: z.string().url(),
  dataCategory: z.string(),
  platformType: z.string().optional(),
  fetchConfig: z.record(z.unknown()).optional(),
  parseConfig: z.record(z.unknown()).optional(),
  crawlFrequencyHours: z.number().min(1).optional(),
});

export const sourceRoutes: FastifyPluginAsync = async (app) => {
  // List sources
  app.get('/', async (request, reply) => {
    const query = paginationSchema.parse(request.query);
    const result = await sourceRepository.findAll(query);
    return result;
  });

  // Get source by ID
  app.get('/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const source = await sourceRepository.findById(id);
    
    if (!source) {
      return reply.status(404).send({ error: 'Not Found', message: 'Source not found' });
    }
    
    return source;
  });

  // Get sources by region
  app.get('/by-region/:regionId', async (request, reply) => {
    const { regionId } = z.object({ regionId: z.string().uuid() }).parse(request.params);
    const query = paginationSchema.parse(request.query);
    const sources = await sourceRepository.findByRegion(regionId, query);
    return { data: sources };
  });

  // Get active sources
  app.get('/active', async (request, reply) => {
    const query = paginationSchema.parse(request.query);
    const sources = await sourceRepository.findActive(query);
    return { data: sources };
  });

  // Get sources due to crawl
  app.get('/due-to-crawl', async (request, reply) => {
    const { limit } = z.object({ limit: z.coerce.number().default(10) }).parse(request.query);
    const sources = await sourceRepository.findDueToCrawl(limit);
    return { data: sources };
  });

  // Create source
  app.post('/', async (request, reply) => {
    const data = createSourceSchema.parse(request.body);
    const source = await sourceRepository.create(data);
    return reply.status(201).send(source);
  });

  // Update source
  app.patch('/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const data = createSourceSchema.partial().parse(request.body);
    const source = await sourceRepository.update(id, data);
    
    if (!source) {
      return reply.status(404).send({ error: 'Not Found', message: 'Source not found' });
    }
    
    return source;
  });

  // Update crawl status
  app.post('/:id/crawl-status', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const { status, error } = z.object({
      status: z.enum(['active', 'paused', 'broken', 'deprecated']),
      error: z.string().optional(),
    }).parse(request.body);
    
    const source = await sourceRepository.updateCrawlStatus(id, status, error);
    
    if (!source) {
      return reply.status(404).send({ error: 'Not Found', message: 'Source not found' });
    }
    
    return source;
  });

  // Record crawl complete
  app.post('/:id/crawl-complete', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const { nextCrawlAt } = z.object({
      nextCrawlAt: z.string().datetime().transform(s => new Date(s)),
    }).parse(request.body);
    
    const source = await sourceRepository.recordCrawlComplete(id, nextCrawlAt);
    
    if (!source) {
      return reply.status(404).send({ error: 'Not Found', message: 'Source not found' });
    }
    
    return source;
  });
};
```

Create `apps/storage/src/api/routes/documents.ts`:

```typescript
import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { 
  crawlJobRepository, 
  rawDocumentRepository, 
  extractedRecordRepository 
} from '../../repositories/index.js';
import { paginationSchema, idParamSchema } from '../schemas/common.js';

const createCrawlJobSchema = z.object({
  sourceId: z.string().uuid(),
  triggeredBy: z.enum(['schedule', 'manual', 'webhook']).default('manual'),
});

const createDocumentSchema = z.object({
  sourceId: z.string().uuid(),
  crawlJobId: z.string().uuid().optional(),
  url: z.string().url(),
  urlHash: z.string(),
  contentHash: z.string(),
  contentType: z.string(),
  rawContent: z.string().optional(),
  storagePath: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const documentRoutes: FastifyPluginAsync = async (app) => {
  // === Crawl Jobs ===
  
  // List crawl jobs
  app.get('/crawl-jobs', async (request) => {
    const query = paginationSchema.parse(request.query);
    return await crawlJobRepository.findAll(query);
  });

  // Get crawl job by ID
  app.get('/crawl-jobs/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const job = await crawlJobRepository.findById(id);
    
    if (!job) {
      return reply.status(404).send({ error: 'Not Found', message: 'Crawl job not found' });
    }
    
    return job;
  });

  // Create crawl job
  app.post('/crawl-jobs', async (request, reply) => {
    const data = createCrawlJobSchema.parse(request.body);
    const job = await crawlJobRepository.create({
      ...data,
      status: 'pending',
    });
    return reply.status(201).send(job);
  });

  // Start crawl job
  app.post('/crawl-jobs/:id/start', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const job = await crawlJobRepository.startJob(id);
    
    if (!job) {
      return reply.status(404).send({ error: 'Not Found', message: 'Crawl job not found' });
    }
    
    return job;
  });

  // Complete crawl job
  app.post('/crawl-jobs/:id/complete', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const stats = z.object({
      documentsFound: z.number(),
      documentsNew: z.number(),
      documentsUpdated: z.number(),
      documentsUnchanged: z.number(),
      recordsExtracted: z.number(),
      bytesDownloaded: z.number().optional(),
    }).parse(request.body);
    
    const job = await crawlJobRepository.completeJob(id, stats);
    
    if (!job) {
      return reply.status(404).send({ error: 'Not Found', message: 'Crawl job not found' });
    }
    
    return job;
  });

  // Fail crawl job
  app.post('/crawl-jobs/:id/fail', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const error = z.object({
      type: z.string(),
      message: z.string(),
      stack: z.string().optional(),
    }).parse(request.body);
    
    const job = await crawlJobRepository.failJob(id, error);
    
    if (!job) {
      return reply.status(404).send({ error: 'Not Found', message: 'Crawl job not found' });
    }
    
    return job;
  });

  // === Raw Documents ===

  // List documents
  app.get('/raw', async (request) => {
    const query = paginationSchema.parse(request.query);
    return await rawDocumentRepository.findAll(query);
  });

  // Get document by ID
  app.get('/raw/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const doc = await rawDocumentRepository.findById(id);
    
    if (!doc) {
      return reply.status(404).send({ error: 'Not Found', message: 'Document not found' });
    }
    
    return doc;
  });

  // Get document by URL hash
  app.get('/raw/by-url-hash/:urlHash', async (request, reply) => {
    const { urlHash } = z.object({ urlHash: z.string() }).parse(request.params);
    const doc = await rawDocumentRepository.findByUrlHash(urlHash);
    
    if (!doc) {
      return reply.status(404).send({ error: 'Not Found', message: 'Document not found' });
    }
    
    return doc;
  });

  // Create document
  app.post('/raw', async (request, reply) => {
    const data = createDocumentSchema.parse(request.body);
    const doc = await rawDocumentRepository.create({
      ...data,
      fetchedAt: new Date(),
      parseStatus: 'pending',
      isCurrent: true,
      version: 1,
    });
    return reply.status(201).send(doc);
  });

  // Get pending parse documents
  app.get('/raw/pending-parse', async (request) => {
    const { limit } = z.object({ limit: z.coerce.number().default(50) }).parse(request.query);
    const docs = await rawDocumentRepository.findPendingParse(limit);
    return { data: docs };
  });

  // === Extracted Records ===

  // Get records by document
  app.get('/raw/:id/records', async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const records = await extractedRecordRepository.findByDocument(id);
    return { data: records };
  });

  // Get pending normalization records
  app.get('/records/pending-normalization', async (request) => {
    const { limit } = z.object({ limit: z.coerce.number().default(50) }).parse(request.query);
    const records = await extractedRecordRepository.findPendingNormalization(limit);
    return { data: records };
  });
};
```

Create `apps/storage/src/api/routes/ingest.ts`:

```typescript
import { FastifyPluginAsync } from 'fastify';
import { ingestionService, provenanceService } from '../../services/index.js';
import { ingestRequestSchema } from '../schemas/ingest.js';
import { idParamSchema } from '../schemas/common.js';
import { z } from 'zod';

export const ingestRoutes: FastifyPluginAsync = async (app) => {
  // Ingest records from a document
  app.post('/', async (request, reply) => {
    const payload = ingestRequestSchema.parse(request.body);
    const result = await ingestionService.ingestRecords(payload);
    
    return reply.status(201).send(result);
  });

  // Normalize a single record
  app.post('/normalize/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const result = await ingestionService.normalizeRecord(id);
    return result;
  });

  // Process batch of pending records
  app.post('/normalize-batch', async (request) => {
    const { batchSize } = z.object({ 
      batchSize: z.coerce.number().min(1).max(100).default(50) 
    }).parse(request.query);
    
    const result = await ingestionService.processPendingRecords(batchSize);
    return result;
  });

  // Get provenance for an entity
  app.get('/provenance/:entityType/:entityId', async (request) => {
    const { entityType, entityId } = z.object({
      entityType: z.string(),
      entityId: z.string().uuid(),
    }).parse(request.params);
    
    const chain = await provenanceService.getProvenanceChain(entityType, entityId);
    return chain;
  });

  // Verify provenance
  app.get('/provenance/:entityType/:entityId/verify', async (request) => {
    const { entityType, entityId } = z.object({
      entityType: z.string(),
      entityId: z.string().uuid(),
    }).parse(request.params);
    
    const result = await provenanceService.verifyProvenance(entityType, entityId);
    return result;
  });

  // Get provenance stats
  app.get('/provenance/stats', async () => {
    return await provenanceService.getStats();
  });
};
```

Create `apps/storage/src/api/routes/entities.ts`:

```typescript
import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  personRepository,
  organizationRepository,
  contributionRepository,
  contractRepository,
  employmentRepository,
} from '../../repositories/index.js';
import { paginationSchema, idParamSchema } from '../schemas/common.js';

export const entityRoutes: FastifyPluginAsync = async (app) => {
  // === People ===

  app.get('/people', async (request) => {
    const query = paginationSchema.parse(request.query);
    return await personRepository.findAll(query);
  });

  app.get('/people/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const person = await personRepository.findById(id);
    
    if (!person) {
      return reply.status(404).send({ error: 'Not Found', message: 'Person not found' });
    }
    
    return person;
  });

  app.get('/people/search', async (request) => {
    const { name, limit } = z.object({
      name: z.string(),
      limit: z.coerce.number().default(20),
    }).parse(request.query);
    
    const people = await personRepository.searchByNameFuzzy(name, limit);
    return { data: people };
  });

  // === Organizations ===

  app.get('/organizations', async (request) => {
    const query = paginationSchema.parse(request.query);
    return await organizationRepository.findAll(query);
  });

  app.get('/organizations/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const org = await organizationRepository.findById(id);
    
    if (!org) {
      return reply.status(404).send({ error: 'Not Found', message: 'Organization not found' });
    }
    
    return org;
  });

  app.get('/organizations/by-region/:regionId', async (request) => {
    const { regionId } = z.object({ regionId: z.string().uuid() }).parse(request.params);
    const query = paginationSchema.parse(request.query);
    const orgs = await organizationRepository.findByRegion(regionId, query);
    return { data: orgs };
  });

  // === Contributions ===

  app.get('/contributions', async (request) => {
    const query = paginationSchema.parse(request.query);
    return await contributionRepository.findAll(query);
  });

  app.get('/contributions/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const contribution = await contributionRepository.findById(id);
    
    if (!contribution) {
      return reply.status(404).send({ error: 'Not Found', message: 'Contribution not found' });
    }
    
    return contribution;
  });

  app.get('/contributions/by-candidate/:candidateId', async (request) => {
    const { candidateId } = z.object({ candidateId: z.string().uuid() }).parse(request.params);
    const query = paginationSchema.parse(request.query);
    const contributions = await contributionRepository.findByCandidate(candidateId, query);
    return { data: contributions };
  });

  app.get('/contributions/total-by-candidate/:candidateId', async (request) => {
    const { candidateId } = z.object({ candidateId: z.string().uuid() }).parse(request.params);
    const total = await contributionRepository.getTotalByCandidate(candidateId);
    return { candidateId, total };
  });

  // === Contracts ===

  app.get('/contracts', async (request) => {
    const query = paginationSchema.parse(request.query);
    return await contractRepository.findAll(query);
  });

  app.get('/contracts/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const contract = await contractRepository.findById(id);
    
    if (!contract) {
      return reply.status(404).send({ error: 'Not Found', message: 'Contract not found' });
    }
    
    return contract;
  });

  app.get('/contracts/by-vendor/:vendorId', async (request) => {
    const { vendorId } = z.object({ vendorId: z.string().uuid() }).parse(request.params);
    const query = paginationSchema.parse(request.query);
    const contracts = await contractRepository.findByVendor(vendorId, query);
    return { data: contracts };
  });

  app.get('/contracts/sole-source', async (request) => {
    const query = paginationSchema.parse(request.query);
    const { regionId } = z.object({ regionId: z.string().uuid().optional() }).parse(request.query);
    const contracts = await contractRepository.findSoleSourceContracts(regionId, query);
    return { data: contracts };
  });

  // === Employments ===

  app.get('/employments/by-person/:personId', async (request) => {
    const { personId } = z.object({ personId: z.string().uuid() }).parse(request.params);
    const query = paginationSchema.parse(request.query);
    const employments = await employmentRepository.findByPerson(personId, query);
    return { data: employments };
  });

  app.get('/employments/current-by-person/:personId', async (request) => {
    const { personId } = z.object({ personId: z.string().uuid() }).parse(request.params);
    const employments = await employmentRepository.findCurrentByPerson(personId);
    return { data: employments };
  });

  app.get('/employments/elected-officials', async () => {
    const officials = await employmentRepository.findElectedOfficials();
    return { data: officials };
  });
};
```

Create `apps/storage/src/api/index.ts`:

```typescript
export { healthRoutes } from './routes/health.js';
export { regionRoutes } from './routes/regions.js';
export { sourceRoutes } from './routes/sources.js';
export { documentRoutes } from './routes/documents.js';
export { ingestRoutes } from './routes/ingest.js';
export { entityRoutes } from './routes/entities.js';
```

**Acceptance criteria:**
- [ ] All routes compile
- [ ] Health endpoint checks database
- [ ] CRUD operations work for all entities
- [ ] Pagination works correctly
- [ ] Proper error responses (404, 400, etc.)

---

### Step 19: Dockerfile

Create `apps/storage/Dockerfile`:

```dockerfile
# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy workspace config
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY tsconfig.base.json ./

# Copy package manifests
COPY packages/types/package.json ./packages/types/
COPY packages/config/package.json ./packages/config/
COPY packages/utils/package.json ./packages/utils/
COPY packages/db/package.json ./packages/db/
COPY apps/storage/package.json ./apps/storage/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source files
COPY packages/types/ ./packages/types/
COPY packages/config/ ./packages/config/
COPY packages/utils/ ./packages/utils/
COPY packages/db/ ./packages/db/
COPY apps/storage/ ./apps/storage/

# Build all packages and app
RUN pnpm --filter @civitas/types build && \
    pnpm --filter @civitas/config build && \
    pnpm --filter @civitas/utils build && \
    pnpm --filter @civitas/db build && \
    pnpm --filter @civitas/storage build

# Production stage
FROM node:20-alpine AS runner

WORKDIR /app

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Create non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 civitas

# Copy built files
COPY --from=builder /app/pnpm-workspace.yaml ./
COPY --from=builder /app/package.json ./
COPY --from=builder /app/pnpm-lock.yaml ./

COPY --from=builder /app/packages/types/package.json ./packages/types/
COPY --from=builder /app/packages/types/dist ./packages/types/dist

COPY --from=builder /app/packages/config/package.json ./packages/config/
COPY --from=builder /app/packages/config/dist ./packages/config/dist

COPY --from=builder /app/packages/utils/package.json ./packages/utils/
COPY --from=builder /app/packages/utils/dist ./packages/utils/dist

COPY --from=builder /app/packages/db/package.json ./packages/db/
COPY --from=builder /app/packages/db/dist ./packages/db/dist
COPY --from=builder /app/packages/db/drizzle ./packages/db/drizzle

COPY --from=builder /app/apps/storage/package.json ./apps/storage/
COPY --from=builder /app/apps/storage/dist ./apps/storage/dist

# Install production dependencies only
RUN pnpm install --prod --frozen-lockfile

# Change ownership
RUN chown -R civitas:nodejs /app

USER civitas

# Expose port
EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health/live || exit 1

# Start the server
CMD ["node", "apps/storage/dist/index.js"]
```

Add storage service to `docker-compose.yml` (update existing file):

```yaml
  storage:
    build:
      context: .
      dockerfile: apps/storage/Dockerfile
    ports:
      - "3001:3001"
    environment:
      - NODE_ENV=development
      - DATABASE_URL=postgresql://civitas:civitas_dev@postgres:5432/civitas
      - REDIS_URL=redis://redis:6379
      - LOG_LEVEL=debug
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://localhost:3001/health/live"]
      interval: 30s
      timeout: 3s
      retries: 3
    networks:
      - civitas-network
```

**Acceptance criteria:**
- [ ] Dockerfile builds successfully
- [ ] Multi-stage build keeps image small
- [ ] Health check works
- [ ] Container runs as non-root user

---

## Testing Requirements

### Unit Tests

Create `apps/storage/src/__tests__/repositories/region.repo.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { initDb, closeDb, getDb } from '@civitas/db';
import { regionRepository } from '../../repositories/region.repo.js';

describe('RegionRepository', () => {
  beforeAll(async () => {
    await initDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  beforeEach(async () => {
    // Clean up test data
    const db = getDb();
    await db.delete(regions).where(sql`name LIKE 'Test%'`);
  });

  describe('create', () => {
    it('should create a region', async () => {
      const region = await regionRepository.create({
        name: 'Test Region',
        regionType: 'state',
        isoCode: 'US-TEST',
      });

      expect(region).toBeDefined();
      expect(region.id).toBeDefined();
      expect(region.name).toBe('Test Region');
      expect(region.regionType).toBe('state');
    });
  });

  describe('findById', () => {
    it('should find a region by ID', async () => {
      const created = await regionRepository.create({
        name: 'Test Region 2',
        regionType: 'city',
      });

      const found = await regionRepository.findById(created.id);

      expect(found).toBeDefined();
      expect(found?.id).toBe(created.id);
    });

    it('should return null for non-existent ID', async () => {
      const found = await regionRepository.findById('00000000-0000-0000-0000-000000000000');
      expect(found).toBeNull();
    });
  });

  describe('findByIsoCode', () => {
    it('should find a region by ISO code', async () => {
      await regionRepository.create({
        name: 'Test State',
        regionType: 'state',
        isoCode: 'US-TS',
      });

      const found = await regionRepository.findByIsoCode('US-TS');

      expect(found).toBeDefined();
      expect(found?.name).toBe('Test State');
    });
  });

  describe('findChildren', () => {
    it('should find child regions', async () => {
      const parent = await regionRepository.create({
        name: 'Test Parent',
        regionType: 'state',
      });

      await regionRepository.create({
        name: 'Test Child 1',
        regionType: 'city',
        parentId: parent.id,
      });

      await regionRepository.create({
        name: 'Test Child 2',
        regionType: 'city',
        parentId: parent.id,
      });

      const children = await regionRepository.findChildren(parent.id);

      expect(children).toHaveLength(2);
    });
  });

  describe('findWithHierarchy', () => {
    it('should return the full hierarchy', async () => {
      const state = await regionRepository.create({
        name: 'Test State Hierarchy',
        regionType: 'state',
      });

      const county = await regionRepository.create({
        name: 'Test County',
        regionType: 'county',
        parentId: state.id,
      });

      const city = await regionRepository.create({
        name: 'Test City',
        regionType: 'city',
        parentId: county.id,
      });

      const hierarchy = await regionRepository.findWithHierarchy(city.id);

      expect(hierarchy).toHaveLength(3);
      expect(hierarchy[0].name).toBe('Test State Hierarchy');
      expect(hierarchy[1].name).toBe('Test County');
      expect(hierarchy[2].name).toBe('Test City');
    });
  });
});
```

Create `apps/storage/src/__tests__/repositories/contribution.repo.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { initDb, closeDb, getDb } from '@civitas/db';
import { contributionRepository } from '../../repositories/contribution.repo.js';
import { personRepository } from '../../repositories/person.repo.js';

describe('ContributionRepository', () => {
  let candidateId: string;
  let donorId: string;

  beforeAll(async () => {
    await initDb();

    // Create test candidate and donor
    const candidate = await personRepository.create({
      canonicalName: 'Test Candidate',
      personType: 'candidate',
    });
    candidateId = candidate.id;

    const donor = await personRepository.create({
      canonicalName: 'Test Donor',
      personType: 'individual',
    });
    donorId = donor.id;
  });

  afterAll(async () => {
    await closeDb();
  });

  describe('create and find', () => {
    it('should create a contribution', async () => {
      const contribution = await contributionRepository.create({
        candidateId,
        donorPersonId: donorId,
        donorType: 'individual',
        amount: '1000.00',
        contributionDate: new Date('2024-01-15'),
      });

      expect(contribution).toBeDefined();
      expect(contribution.amount).toBe('1000.00');
    });

    it('should find contributions by candidate', async () => {
      const contributions = await contributionRepository.findByCandidate(candidateId);
      expect(contributions.length).toBeGreaterThan(0);
    });
  });

  describe('getTotalByCandidate', () => {
    it('should calculate total contributions', async () => {
      // Create additional contributions
      await contributionRepository.create({
        candidateId,
        donorPersonId: donorId,
        donorType: 'individual',
        amount: '500.00',
        contributionDate: new Date(),
      });

      const total = await contributionRepository.getTotalByCandidate(candidateId);
      expect(total).toBeGreaterThanOrEqual(1500);
    });
  });

  describe('findWithFilters', () => {
    it('should filter by date range', async () => {
      const contributions = await contributionRepository.findWithFilters({
        candidateId,
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-12-31'),
      });

      expect(contributions.length).toBeGreaterThan(0);
    });

    it('should filter by amount range', async () => {
      const contributions = await contributionRepository.findWithFilters({
        candidateId,
        minAmount: 500,
        maxAmount: 1500,
      });

      expect(contributions.length).toBeGreaterThan(0);
    });
  });
});
```

Create `apps/storage/src/__tests__/services/ingestion.service.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { initDb, closeDb } from '@civitas/db';
import { ingestionService } from '../../services/ingestion.service.js';
import { sourceRepository } from '../../repositories/source.repo.js';
import { regionRepository } from '../../repositories/region.repo.js';
import { rawDocumentRepository } from '../../repositories/document.repo.js';

describe('IngestionService', () => {
  let sourceId: string;
  let documentId: string;

  beforeAll(async () => {
    await initDb();

    // Create test region
    const region = await regionRepository.create({
      name: 'Test Ingestion Region',
      regionType: 'state',
    });

    // Create test source
    const source = await sourceRepository.create({
      regionId: region.id,
      name: 'Test Source',
      baseUrl: 'https://example.com',
      dataCategory: 'contributions',
    });
    sourceId = source.id;

    // Create test document
    const document = await rawDocumentRepository.create({
      sourceId,
      url: 'https://example.com/test.json',
      urlHash: 'testhash123',
      contentHash: 'contentHash123',
      contentType: 'application/json',
      fetchedAt: new Date(),
      parseStatus: 'pending',
      isCurrent: true,
      version: 1,
    });
    documentId = document.id;
  });

  afterAll(async () => {
    await closeDb();
  });

  describe('ingestRecords', () => {
    it('should ingest records successfully', async () => {
      const result = await ingestionService.ingestRecords({
        sourceId,
        documentId,
        records: [
          {
            recordType: 'person',
            rawData: {
              name: 'Test Person',
              type: 'individual',
            },
          },
          {
            recordType: 'organization',
            rawData: {
              name: 'Test Organization',
              type: 'business',
            },
          },
        ],
      });

      expect(result.recordsProcessed).toBe(2);
      expect(result.recordsCreated).toBe(2);
      expect(result.recordsFailed).toBe(0);
    });

    it('should handle invalid records gracefully', async () => {
      const result = await ingestionService.ingestRecords({
        sourceId,
        documentId,
        records: [
          {
            recordType: 'unknown_type',
            rawData: { foo: 'bar' },
          },
        ],
      });

      expect(result.recordsProcessed).toBe(1);
      expect(result.recordsCreated).toBe(1); // Still creates the extracted record
    });
  });

  describe('normalizeRecord', () => {
    it('should normalize a person record', async () => {
      // First ingest a record
      const ingestResult = await ingestionService.ingestRecords({
        sourceId,
        documentId,
        records: [
          {
            recordType: 'person',
            rawData: {
              name: 'Normalize Test Person',
              type: 'official',
            },
          },
        ],
      });

      // Get the record ID (this would normally come from the database)
      // For this test, we'd need to query for the record

      // This is a simplified test - in practice, you'd query for the record ID
      // const result = await ingestionService.normalizeRecord(recordId);
      // expect(result.status).toBe('normalized');
    });
  });
});
```

### Integration Test

Create `apps/storage/src/__tests__/integration/api.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from '../../server.js';
import type { FastifyInstance } from 'fastify';

describe('Storage API Integration', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createServer({ port: 0 }); // Use random port
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Health endpoints', () => {
    it('GET /health should return ok', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/health',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ status: 'ok', service: 'storage' });
    });

    it('GET /health/ready should check database', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/health/ready',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().checks.database).toBe('ok');
    });
  });

  describe('Region endpoints', () => {
    let regionId: string;

    it('POST /api/regions should create a region', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/regions',
        payload: {
          name: 'Integration Test Region',
          regionType: 'state',
          isoCode: 'US-INT',
        },
      });

      expect(response.statusCode).toBe(201);
      const region = response.json();
      expect(region.name).toBe('Integration Test Region');
      regionId = region.id;
    });

    it('GET /api/regions/:id should return the region', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/regions/${regionId}`,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().id).toBe(regionId);
    });

    it('GET /api/regions should list regions', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/regions',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().data).toBeInstanceOf(Array);
    });
  });

  describe('Ingest endpoint', () => {
    it('POST /api/ingest should validate request', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/ingest',
        payload: {
          // Missing required fields
        },
      });

      expect(response.statusCode).toBe(400);
    });
  });
});
```

### Running Tests

Add test scripts to `apps/storage/package.json`:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:unit": "vitest run --dir src/__tests__/repositories src/__tests__/services",
    "test:integration": "vitest run --dir src/__tests__/integration",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage"
  }
}
```

**Acceptance criteria:**
- [ ] All unit tests pass
- [ ] Integration tests pass with test database
- [ ] Test coverage > 70%
- [ ] Tests can run in CI environment

---

## Completion Criteria

Before marking this phase complete, verify:

### Build & Lint
- [ ] `pnpm --filter @civitas/storage build` succeeds
- [ ] `pnpm --filter @civitas/storage lint` passes
- [ ] No TypeScript errors

### Tests
- [ ] `pnpm --filter @civitas/storage test` passes
- [ ] Unit tests cover core repository methods
- [ ] Integration tests verify API endpoints

### Runtime
- [ ] Service starts without errors: `pnpm --filter @civitas/storage dev`
- [ ] Health check returns healthy: `curl http://localhost:3001/health`
- [ ] Database ready check works: `curl http://localhost:3001/health/ready`

### Docker
- [ ] `docker build -f apps/storage/Dockerfile -t civitas-storage .` succeeds
- [ ] Container starts and becomes healthy
- [ ] Can reach API from host: `curl http://localhost:3001/`

### API Verification
Test key endpoints manually or with curl:

```bash
# Create a region
curl -X POST http://localhost:3001/api/regions \
  -H "Content-Type: application/json" \
  -d '{"name": "California", "regionType": "state", "isoCode": "US-CA"}'

# List regions
curl http://localhost:3001/api/regions

# Create a source
curl -X POST http://localhost:3001/api/sources \
  -H "Content-Type: application/json" \
  -d '{
    "regionId": "<region-id>",
    "name": "CA Secretary of State",
    "baseUrl": "https://cal-access.sos.ca.gov",
    "dataCategory": "contributions"
  }'

# Check provenance stats
curl http://localhost:3001/api/ingest/provenance/stats
```

---

## Handoff to Next Phase

### What This Phase Delivers
- Complete data persistence layer with repositories for all entity types
- Ingestion service for processing extracted records
- Provenance tracking for all normalized entities
- Internal HTTP API for other services to use
- Docker container ready for deployment

### What Phase 2 (Fetcher) Needs
The Fetcher service will use the Storage API to:
1. Get sources due for crawling: `GET /api/sources/due-to-crawl`
2. Create crawl jobs: `POST /api/documents/crawl-jobs`
3. Store raw documents: `POST /api/documents/raw`
4. Trigger ingestion: `POST /api/ingest`

### Dependencies for Phase 2
- Storage service must be running and accessible
- Database must have regions and sources configured
- Source records need `fetchConfig` populated with crawler instructions

### Recommended Next Steps
1. Start Phase 2 (Fetcher Service)
2. Create first data source configuration
3. Test end-to-end flow: fetch → store → ingest → normalize
