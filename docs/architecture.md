# Civitas Records - Complete Architecture Plan

> **Tagline:** "The civic record."  
> **One-liner:** "Public records for public interest."  
> **Twitter bio:** "Tracking money in local politics. Campaign donors, city contracts, budget anomalies. Open data for informed voters."

*Civitas* is Latin for "the citizen body" — the community of people who make up a city. We track public records — campaign donations, contracts, budgets — so citizens can see how their government actually works.

---

A multi-service platform for collecting, normalizing, and analyzing public civic data to identify anomalies and potential corruption patterns.

## Table of Contents

1. [Overview](#overview)
2. [Technology Stack](#technology-stack)
3. [Project Structure](#project-structure)
4. [Database Schema](#database-schema)
5. [Source Configuration Format](#source-configuration-format)
6. [Crawler Implementation](#crawler-implementation)
7. [Entity Resolution](#entity-resolution)
8. [Anomaly Detection](#anomaly-detection)
9. [Docker Configuration](#docker-configuration)
10. [Data Flow](#data-flow)
11. [Implementation Timeline](#implementation-timeline)

---

## Overview

### Goals

- Fetch public information about city budgets, campaign donors, contracts, and personnel
- Support any geographic region (state-agnostic design)
- Track full provenance of all data (where it came from)
- Resolve entities across sources (same person/org appearing differently)
- Detect anomalies indicating potential corruption
- Store data locally with Docker-based deployment

### MVP Scope

- Start with one state (Florida) to prove the concept
- All 5 data categories: Elections, Budget, Contracts, Meetings, Personnel
- State-level sources first, city-level as fallback

---

## Technology Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| **Language** | TypeScript (Node.js 20) | Your expertise, Puppeteer/Playwright native, excellent async I/O |
| **Database** | PostgreSQL 16 + JSONB | Relational queries for connections, flexible schema for raw data |
| **Queue** | Redis 7 + BullMQ | Free, fast, simple, excellent retry/scheduling |
| **Browser** | Playwright (Chromium) | Better than Puppeteer (multi-browser, more stable) |
| **HTTP Client** | undici or got | Fast, modern HTTP clients |
| **ORM** | Drizzle | Type-safe database access, lightweight |
| **Monorepo** | Turborepo + pnpm | Fast builds, great caching, TypeScript-native |
| **Container** | Docker + Docker Compose | Local dev + cloud-ready |
| **Cloud Target** | DigitalOcean (local-first) | Cost-effective, simple Docker deployments |

---

## Project Structure

```
civitas-records/
│
├── .github/
│   └── workflows/
│       ├── ci.yml                    # Lint, test, build
│       └── deploy.yml                # Deploy to DigitalOcean
│
├── docker-compose.yml                # Local development
├── docker-compose.prod.yml           # Production overrides
├── turbo.json                        # Turborepo configuration
├── package.json                      # Root workspace config
├── pnpm-workspace.yaml               # pnpm workspace definition
├── .env.example                      # Environment template
├── .gitignore
├── tsconfig.base.json                # Base TypeScript config
│
├── apps/
│   │
│   ├── fetcher/                      # DATA FETCHING SERVICE
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts              # Service entry point
│   │       ├── queue/                # Job queue management
│   │       │   ├── client.ts         # BullMQ connection
│   │       │   ├── queues.ts         # Queue definitions
│   │       │   └── scheduler.ts      # Cron-based job scheduling
│   │       ├── workers/              # Job processors
│   │       │   ├── base.worker.ts    # Abstract base worker
│   │       │   ├── http.worker.ts    # Simple HTTP fetching
│   │       │   ├── browser.worker.ts # Playwright-based fetching
│   │       │   └── api.worker.ts     # API integration worker
│   │       ├── crawlers/             # Crawling strategies (generic)
│   │       │   ├── base.crawler.ts   # Abstract crawler interface
│   │       │   ├── http.crawler.ts   # HTTP-based crawler
│   │       │   ├── browser.crawler.ts # Playwright crawler
│   │       │   └── platforms/        # Platform-specific (config-driven)
│   │       │       ├── generic.crawler.ts
│   │       │       ├── civicplus.crawler.ts
│   │       │       ├── granicus.crawler.ts
│   │       │       ├── opengov.crawler.ts
│   │       │       └── tyler.crawler.ts
│   │       ├── extractors/           # Data extraction
│   │       │   ├── base.extractor.ts
│   │       │   ├── html.extractor.ts
│   │       │   ├── table.extractor.ts
│   │       │   ├── pdf.extractor.ts
│   │       │   ├── csv.extractor.ts
│   │       │   └── json.extractor.ts
│   │       ├── rate-limiter/         # Per-domain rate limiting
│   │       │   ├── limiter.ts
│   │       │   └── domain-config.ts
│   │       └── utils/
│   │           ├── content-hash.ts
│   │           ├── url-utils.ts
│   │           └── retry.ts
│   │
│   ├── discovery/                    # SOURCE DISCOVERY SERVICE
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── config/               # SOURCE CONFIGURATIONS
│   │       │   ├── schemas/          # Config validation schemas
│   │       │   │   ├── source.schema.ts
│   │       │   │   └── region.schema.ts
│   │       │   ├── regions/          # Region definitions
│   │       │   │   └── us/
│   │       │   │       ├── _us.yaml
│   │       │   │       ├── florida/
│   │       │   │       │   ├── _state.yaml
│   │       │   │       │   ├── miami.yaml
│   │       │   │       │   └── ...
│   │       │   │       └── ...
│   │       │   └── platforms/        # Platform templates
│   │       │       ├── civicplus.template.yaml
│   │       │       ├── granicus.template.yaml
│   │       │       └── opengov.template.yaml
│   │       ├── finders/              # Auto-discovery
│   │       │   ├── website-finder.ts
│   │       │   ├── platform-detector.ts
│   │       │   ├── path-finder.ts
│   │       │   └── content-prober.ts
│   │       ├── validators/           # Config validation
│   │       │   ├── config-validator.ts
│   │       │   └── source-tester.ts
│   │       └── api/                  # Config management API
│   │           ├── routes/
│   │           └── server.ts
│   │
│   └── storage/                      # DATA STORAGE SERVICE
│       ├── Dockerfile
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── db/                   # Database layer
│           │   ├── client.ts
│           │   ├── migrations/
│           │   └── schema/
│           │       ├── index.ts
│           │       ├── regions.ts
│           │       ├── sources.ts
│           │       ├── documents.ts
│           │       ├── people.ts
│           │       ├── organizations.ts
│           │       ├── elections.ts
│           │       ├── contributions.ts
│           │       ├── budgets.ts
│           │       ├── contracts.ts
│           │       ├── employment.ts
│           │       ├── meetings.ts
│           │       ├── relationships.ts
│           │       └── anomalies.ts
│           ├── repositories/         # Data access layer
│           │   ├── base.repo.ts
│           │   ├── region.repo.ts
│           │   ├── source.repo.ts
│           │   ├── document.repo.ts
│           │   ├── person.repo.ts
│           │   ├── organization.repo.ts
│           │   ├── contribution.repo.ts
│           │   ├── contract.repo.ts
│           │   ├── budget.repo.ts
│           │   ├── employment.repo.ts
│           │   └── relationship.repo.ts
│           ├── services/             # Business logic
│           │   ├── ingestion.service.ts
│           │   └── provenance.service.ts
│           └── api/                  # Internal API
│               ├── routes/
│               └── server.ts
│
├── packages/                         # SHARED PACKAGES
│   │
│   ├── types/                        # Shared TypeScript types
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── regions.ts
│   │       ├── sources.ts
│   │       ├── crawl-jobs.ts
│   │       ├── extracted-records.ts
│   │       └── entities/
│   │
│   ├── config/                       # Shared configuration
│   │   ├── package.json
│   │   └── src/
│   │       ├── env.ts
│   │       ├── constants.ts
│   │       └── defaults.ts
│   │
│   ├── db/                           # Database client (shared)
│   │   ├── package.json
│   │   └── src/
│   │       ├── client.ts
│   │       └── schema/
│   │
│   ├── queue/                        # Queue utilities (shared)
│   │   ├── package.json
│   │   └── src/
│   │       ├── client.ts
│   │       ├── queues.ts
│   │       └── types.ts
│   │
│   ├── entity-resolution/            # Entity resolution package
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── resolver.ts
│   │       ├── matchers/
│   │       │   ├── name-matcher.ts
│   │       │   ├── address-matcher.ts
│   │       │   └── fuzzy-matcher.ts
│   │       ├── algorithms/
│   │       │   ├── jaro-winkler.ts
│   │       │   ├── soundex.ts
│   │       │   └── metaphone.ts
│   │       └── relationship-discovery.ts
│   │
│   ├── anomaly-detection/            # Anomaly detection package
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── detector.ts
│   │       ├── rules/
│   │       │   ├── donor-contractor-match.ts
│   │       │   ├── contract-after-donation.ts
│   │       │   ├── unusual-contract-amount.ts
│   │       │   ├── sole-source-pattern.ts
│   │       │   └── related-party-contract.ts
│   │       └── scorers/
│   │
│   └── utils/                        # Common utilities
│       ├── package.json
│       └── src/
│           ├── logger.ts
│           ├── hash.ts
│           ├── retry.ts
│           ├── date.ts
│           └── money.ts
│
├── infrastructure/
│   ├── postgres/
│   │   ├── init.sql
│   │   └── seed/
│   ├── redis/
│   │   └── redis.conf
│   └── scripts/
│       ├── seed-regions.ts
│       ├── migrate.ts
│       ├── validate-configs.ts
│       └── test-source.ts
│
└── docs/
    ├── architecture.md
    ├── source-config-format.md
    ├── adding-a-region.md
    ├── entity-resolution.md
    └── anomaly-detection.md
```

---

## Database Schema

The database is designed with these core principles:
1. **Every record traces to a source document** (full provenance)
2. **Raw data preserved separately from normalized data**
3. **All transformations are auditable**
4. **Relationships are first-class entities**

### Part 1: Provenance & Source Tracking

```sql
-- Geographic hierarchy (state-agnostic)
CREATE TABLE regions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    region_type VARCHAR(50) NOT NULL,  -- 'country', 'state', 'county', 'city', 'district'
    parent_id UUID REFERENCES regions(id),
    iso_code VARCHAR(10),              -- 'US', 'US-FL', etc.
    population INTEGER,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT valid_region_type CHECK (
        region_type IN ('country', 'state', 'province', 'county', 'city', 'district', 'township')
    )
);

CREATE INDEX idx_regions_parent ON regions(parent_id);
CREATE INDEX idx_regions_type ON regions(region_type);

-- Data source registry (where we get data from)
CREATE TABLE data_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- What region does this source cover?
    region_id UUID REFERENCES regions(id),
    coverage_scope VARCHAR(50) NOT NULL,  -- 'single_city', 'county', 'state', 'national'
    
    -- Source identification
    name VARCHAR(255) NOT NULL,
    description TEXT,
    source_type VARCHAR(50) NOT NULL,     -- 'government_portal', 'api', 'foia_response', 'manual_entry'
    data_category VARCHAR(50) NOT NULL,   -- 'elections', 'budget', 'contracts', 'salaries', 'meetings'
    
    -- Access configuration
    base_url TEXT,
    access_method VARCHAR(20) NOT NULL,   -- 'http', 'browser', 'api', 'file_upload'
    requires_auth BOOLEAN DEFAULT FALSE,
    auth_config JSONB,                    -- Encrypted credentials reference
    
    -- Crawl configuration (stored as JSONB)
    crawl_config JSONB NOT NULL DEFAULT '{}',
    
    -- Scheduling
    crawl_frequency INTERVAL DEFAULT '7 days',
    last_crawled_at TIMESTAMPTZ,
    next_crawl_at TIMESTAMPTZ,
    
    -- Status & reliability
    status VARCHAR(20) DEFAULT 'active',  -- 'active', 'paused', 'broken', 'deprecated'
    reliability_score DECIMAL(3,2),       -- 0.00-1.00, based on success rate
    last_error TEXT,
    
    -- Metadata
    discovered_at TIMESTAMPTZ DEFAULT NOW(),
    verified_by VARCHAR(255),
    notes TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_sources_region ON data_sources(region_id);
CREATE INDEX idx_sources_category ON data_sources(data_category);
CREATE INDEX idx_sources_status ON data_sources(status);

-- Crawl job history (every fetch attempt)
CREATE TABLE crawl_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id UUID NOT NULL REFERENCES data_sources(id),
    
    -- Job execution
    status VARCHAR(20) NOT NULL,          -- 'pending', 'running', 'completed', 'failed', 'cancelled'
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    duration_ms INTEGER,
    
    -- What was fetched
    url_crawled TEXT,
    search_params JSONB,
    pages_crawled INTEGER DEFAULT 0,
    
    -- Results
    documents_found INTEGER DEFAULT 0,
    documents_new INTEGER DEFAULT 0,
    documents_updated INTEGER DEFAULT 0,
    documents_unchanged INTEGER DEFAULT 0,
    records_extracted INTEGER DEFAULT 0,
    
    -- Errors
    error_type VARCHAR(50),
    error_message TEXT,
    error_stack TEXT,
    
    -- Resource usage
    bytes_downloaded BIGINT,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_crawl_jobs_source ON crawl_jobs(source_id);
CREATE INDEX idx_crawl_jobs_status ON crawl_jobs(status);
CREATE INDEX idx_crawl_jobs_started ON crawl_jobs(started_at);

-- Raw documents (original fetched content)
CREATE TABLE raw_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Source tracking
    source_id UUID NOT NULL REFERENCES data_sources(id),
    crawl_job_id UUID REFERENCES crawl_jobs(id),
    
    -- Document identification
    url TEXT NOT NULL,
    url_hash VARCHAR(64) NOT NULL,        -- SHA256 of URL for dedup
    
    -- Content
    content_type VARCHAR(100),            -- 'text/html', 'application/pdf', etc.
    content_hash VARCHAR(64) NOT NULL,    -- SHA256 of content for change detection
    raw_content BYTEA,                    -- Original bytes (compressed)
    content_size_bytes INTEGER,
    
    -- Extracted text (for searchability)
    extracted_text TEXT,
    
    -- Parsing status
    parse_status VARCHAR(20) DEFAULT 'pending',
    parse_error TEXT,
    parsed_at TIMESTAMPTZ,
    
    -- Versioning (track changes over time)
    version INTEGER DEFAULT 1,
    previous_version_id UUID REFERENCES raw_documents(id),
    is_current BOOLEAN DEFAULT TRUE,
    
    -- Timestamps
    fetched_at TIMESTAMPTZ DEFAULT NOW(),
    document_date DATE,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_raw_docs_source ON raw_documents(source_id);
CREATE INDEX idx_raw_docs_url_hash ON raw_documents(url_hash);
CREATE INDEX idx_raw_docs_content_hash ON raw_documents(content_hash);
CREATE INDEX idx_raw_docs_current ON raw_documents(is_current) WHERE is_current = TRUE;

-- Extracted records (parsed from raw documents)
CREATE TABLE extracted_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Source provenance
    raw_document_id UUID NOT NULL REFERENCES raw_documents(id),
    source_id UUID NOT NULL REFERENCES data_sources(id),
    
    -- What was extracted
    record_type VARCHAR(50) NOT NULL,     -- 'contribution', 'contract', 'salary', 'candidate', etc.
    extracted_data JSONB NOT NULL,        -- The raw extracted fields
    
    -- Location in document
    extraction_method VARCHAR(50),        -- 'css_selector', 'table_row', 'pdf_page', 'regex'
    location_in_document JSONB,           -- {"page": 3, "row": 15} or {"selector": "..."}
    
    -- Processing status
    normalization_status VARCHAR(20) DEFAULT 'pending',
    normalized_entity_type VARCHAR(50),
    normalized_entity_id UUID,
    
    -- Quality
    extraction_confidence DECIMAL(3,2),
    validation_errors JSONB,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_extracted_records_doc ON extracted_records(raw_document_id);
CREATE INDEX idx_extracted_records_type ON extracted_records(record_type);
CREATE INDEX idx_extracted_records_normalized ON extracted_records(normalized_entity_type, normalized_entity_id);
```

### Part 2: Normalized Entities

```sql
-- People (donors, candidates, officials, etc.)
CREATE TABLE people (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Canonical name
    canonical_name VARCHAR(500) NOT NULL,
    name_parts JSONB,                     -- {"first": "John", "middle": "Q", "last": "Smith", "suffix": "Jr"}
    
    -- Aliases (other names this person appears as)
    aliases JSONB DEFAULT '[]',           -- ["J Smith", "John Q. Smith", "SMITH, JOHN"]
    
    -- Identifiers
    external_ids JSONB DEFAULT '{}',      -- {"fec_id": "...", "state_voter_id": "..."}
    
    -- Contact info (when public)
    addresses JSONB DEFAULT '[]',
    
    -- Classification
    person_type VARCHAR(50),              -- 'candidate', 'official', 'donor', 'vendor_contact', 'employee'
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- Provenance
    first_seen_source_id UUID REFERENCES data_sources(id),
    first_seen_at TIMESTAMPTZ DEFAULT NOW(),
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_people_name ON people USING gin(to_tsvector('english', canonical_name));
CREATE INDEX idx_people_aliases ON people USING gin(aliases);
CREATE INDEX idx_people_type ON people(person_type);

-- Organizations (contractors, campaigns, committees, agencies)
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Identification
    canonical_name VARCHAR(500) NOT NULL,
    aliases JSONB DEFAULT '[]',
    
    -- Classification
    org_type VARCHAR(50) NOT NULL,        -- 'contractor', 'campaign_committee', 'pac', 'government_agency', etc.
    
    -- Location
    region_id UUID REFERENCES regions(id),
    addresses JSONB DEFAULT '[]',
    
    -- External IDs
    external_ids JSONB DEFAULT '{}',      -- {"fein": "...", "duns": "...", "sam_uei": "..."}
    
    -- Business info
    registration_date DATE,
    dissolution_date DATE,
    status VARCHAR(50),
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- Provenance
    first_seen_source_id UUID REFERENCES data_sources(id),
    first_seen_at TIMESTAMPTZ DEFAULT NOW(),
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_orgs_name ON organizations USING gin(to_tsvector('english', canonical_name));
CREATE INDEX idx_orgs_type ON organizations(org_type);
CREATE INDEX idx_orgs_region ON organizations(region_id);
```

### Part 3: Elections & Campaigns

```sql
CREATE TABLE elections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Where
    region_id UUID NOT NULL REFERENCES regions(id),
    
    -- What
    election_type VARCHAR(50) NOT NULL,   -- 'general', 'primary', 'special', 'runoff', 'recall'
    election_date DATE NOT NULL,
    
    -- Positions
    positions_available JSONB,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- Provenance
    source_extracted_record_id UUID REFERENCES extracted_records(id),
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(region_id, election_type, election_date)
);

CREATE TABLE candidates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Who
    person_id UUID NOT NULL REFERENCES people(id),
    election_id UUID NOT NULL REFERENCES elections(id),
    
    -- Campaign
    campaign_committee_id UUID REFERENCES organizations(id),
    
    -- Position
    office_sought VARCHAR(255) NOT NULL,
    party_affiliation VARCHAR(100),
    incumbent BOOLEAN,
    
    -- Outcome
    status VARCHAR(50),                   -- 'filed', 'qualified', 'withdrawn', 'disqualified', 'active'
    outcome VARCHAR(50),                  -- 'won', 'lost', 'runoff', null if election not yet held
    votes_received INTEGER,
    vote_percentage DECIMAL(5,2),
    
    -- Provenance
    source_extracted_record_id UUID REFERENCES extracted_records(id),
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_candidates_person ON candidates(person_id);
CREATE INDEX idx_candidates_election ON candidates(election_id);

-- Campaign contributions
CREATE TABLE contributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Recipient
    candidate_id UUID REFERENCES candidates(id),
    recipient_committee_id UUID REFERENCES organizations(id),
    
    -- Donor (one of these will be set)
    donor_person_id UUID REFERENCES people(id),
    donor_organization_id UUID REFERENCES organizations(id),
    donor_type VARCHAR(50) NOT NULL,      -- 'individual', 'organization', 'committee', 'self', 'anonymous'
    
    -- Contribution details
    amount DECIMAL(12,2) NOT NULL,
    contribution_date DATE,
    contribution_type VARCHAR(50),        -- 'monetary', 'in_kind', 'loan', 'refund'
    
    -- Donor info (as reported, may differ from normalized entity)
    reported_donor_name VARCHAR(500),
    reported_donor_address TEXT,
    reported_donor_employer VARCHAR(255),
    reported_donor_occupation VARCHAR(255),
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- PROVENANCE (critical!)
    source_extracted_record_id UUID NOT NULL REFERENCES extracted_records(id),
    source_document_url TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_contributions_candidate ON contributions(candidate_id);
CREATE INDEX idx_contributions_donor_person ON contributions(donor_person_id);
CREATE INDEX idx_contributions_donor_org ON contributions(donor_organization_id);
CREATE INDEX idx_contributions_date ON contributions(contribution_date);
CREATE INDEX idx_contributions_amount ON contributions(amount);
```

### Part 4: Financial Data

```sql
-- Budgets
CREATE TABLE budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Whose budget
    region_id UUID NOT NULL REFERENCES regions(id),
    department VARCHAR(255),
    
    -- Period
    fiscal_year INTEGER NOT NULL,
    fiscal_year_start DATE,
    fiscal_year_end DATE,
    budget_type VARCHAR(50),              -- 'proposed', 'adopted', 'amended', 'actual'
    
    -- Totals
    total_revenue DECIMAL(15,2),
    total_expenditure DECIMAL(15,2),
    
    -- Provenance
    source_extracted_record_id UUID REFERENCES extracted_records(id),
    source_document_url TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_budgets_region ON budgets(region_id);
CREATE INDEX idx_budgets_year ON budgets(fiscal_year);

-- Budget line items
CREATE TABLE budget_line_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    budget_id UUID NOT NULL REFERENCES budgets(id),
    
    -- Categorization
    fund VARCHAR(255),
    department VARCHAR(255),
    category VARCHAR(255),
    subcategory VARCHAR(255),
    line_item_code VARCHAR(50),
    
    -- Description
    description TEXT,
    
    -- Amounts
    amount DECIMAL(15,2) NOT NULL,
    amount_type VARCHAR(20),              -- 'revenue', 'expenditure', 'transfer'
    
    -- Year-over-year comparison
    prior_year_amount DECIMAL(15,2),
    prior_year_actual DECIMAL(15,2),
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_budget_items_budget ON budget_line_items(budget_id);
CREATE INDEX idx_budget_items_dept ON budget_line_items(department);

-- Contracts
CREATE TABLE contracts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Parties
    region_id UUID NOT NULL REFERENCES regions(id),
    vendor_id UUID REFERENCES organizations(id),
    
    -- Contract info
    contract_number VARCHAR(100),
    title TEXT,
    description TEXT,
    
    -- Type
    contract_type VARCHAR(50),            -- 'goods', 'services', 'construction', 'consulting', 'lease'
    procurement_method VARCHAR(50),       -- 'competitive_bid', 'sole_source', 'rfp', 'emergency'
    
    -- Financials
    amount DECIMAL(15,2),
    amount_type VARCHAR(20),              -- 'fixed', 'not_to_exceed', 'estimated', 'unit_price'
    
    -- Timeline
    award_date DATE,
    start_date DATE,
    end_date DATE,
    
    -- Status
    status VARCHAR(50),
    
    -- As reported
    reported_vendor_name VARCHAR(500),
    
    -- Provenance
    source_extracted_record_id UUID REFERENCES extracted_records(id),
    source_document_url TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_contracts_region ON contracts(region_id);
CREATE INDEX idx_contracts_vendor ON contracts(vendor_id);
CREATE INDEX idx_contracts_amount ON contracts(amount);
CREATE INDEX idx_contracts_dates ON contracts(award_date, start_date, end_date);

-- Contract amendments/modifications
CREATE TABLE contract_modifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL REFERENCES contracts(id),
    
    modification_number INTEGER,
    modification_type VARCHAR(50),        -- 'amendment', 'renewal', 'extension', 'change_order'
    description TEXT,
    
    amount_change DECIMAL(15,2),
    new_total DECIMAL(15,2),
    new_end_date DATE,
    
    effective_date DATE,
    
    -- Provenance
    source_extracted_record_id UUID REFERENCES extracted_records(id),
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### Part 5: Personnel Data

```sql
CREATE TABLE government_positions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Where
    region_id UUID NOT NULL REFERENCES regions(id),
    department VARCHAR(255),
    
    -- Position info
    title VARCHAR(255) NOT NULL,
    position_type VARCHAR(50),            -- 'elected', 'appointed', 'civil_service', 'contractor'
    
    -- Classification
    pay_grade VARCHAR(50),
    job_family VARCHAR(100),
    
    metadata JSONB DEFAULT '{}',
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Employee/official records (point-in-time)
CREATE TABLE employment_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Who
    person_id UUID NOT NULL REFERENCES people(id),
    position_id UUID REFERENCES government_positions(id),
    
    -- Where (denormalized for query performance)
    region_id UUID NOT NULL REFERENCES regions(id),
    department VARCHAR(255),
    job_title VARCHAR(255),
    
    -- Employment details
    employment_type VARCHAR(50),          -- 'full_time', 'part_time', 'contractor', 'elected'
    start_date DATE,
    end_date DATE,
    
    -- Compensation
    salary DECIMAL(12,2),
    salary_type VARCHAR(20),              -- 'annual', 'hourly', 'daily'
    total_compensation DECIMAL(12,2),
    
    -- Point-in-time
    as_of_date DATE,
    
    -- As reported
    reported_name VARCHAR(500),
    
    -- Provenance
    source_extracted_record_id UUID REFERENCES extracted_records(id),
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_employment_person ON employment_records(person_id);
CREATE INDEX idx_employment_region ON employment_records(region_id);
CREATE INDEX idx_employment_salary ON employment_records(salary);
```

### Part 6: Meetings & Official Actions

```sql
CREATE TABLE meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Where
    region_id UUID NOT NULL REFERENCES regions(id),
    body_name VARCHAR(255),               -- 'City Council', 'Planning Commission', etc.
    
    -- When
    meeting_date DATE NOT NULL,
    meeting_time TIME,
    
    -- Type
    meeting_type VARCHAR(50),             -- 'regular', 'special', 'emergency', 'workshop'
    
    -- Content
    agenda_url TEXT,
    minutes_url TEXT,
    video_url TEXT,
    
    -- Status
    status VARCHAR(50),
    
    -- Provenance
    source_extracted_record_id UUID REFERENCES extracted_records(id),
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Agenda items and votes
CREATE TABLE meeting_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES meetings(id),
    
    -- Item info
    item_number VARCHAR(50),
    title TEXT,
    description TEXT,
    item_type VARCHAR(50),                -- 'consent', 'action', 'discussion', 'presentation', 'public_hearing'
    
    -- Outcome
    outcome VARCHAR(50),                  -- 'approved', 'denied', 'tabled', 'withdrawn', 'no_action'
    vote_tally JSONB,                     -- {"yes": 5, "no": 2, "abstain": 1}
    
    -- Related entities
    related_contract_id UUID REFERENCES contracts(id),
    related_budget_id UUID REFERENCES budgets(id),
    
    metadata JSONB DEFAULT '{}',
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### Part 7: Entity Relationships

```sql
CREATE TABLE entity_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- The two entities being linked
    entity_a_type VARCHAR(50) NOT NULL,   -- 'person', 'organization'
    entity_a_id UUID NOT NULL,
    entity_b_type VARCHAR(50) NOT NULL,
    entity_b_id UUID NOT NULL,
    
    -- Relationship type
    relationship_type VARCHAR(50) NOT NULL,
    /*
    Relationship types:
    - 'employed_by' (person -> org)
    - 'owns' (person -> org, org -> org)
    - 'officer_of' (person -> org)
    - 'related_to' (person -> person, family)
    - 'affiliated_with' (org -> org)
    - 'subcontractor_of' (org -> org)
    - 'same_address' (person -> person, org -> org)
    - 'donated_to' (person/org -> candidate, derived)
    - 'contracted_with' (org -> region, derived)
    */
    
    -- Directionality
    is_directional BOOLEAN DEFAULT TRUE,
    
    -- Time bounds
    start_date DATE,
    end_date DATE,
    
    -- How we know
    confidence DECIMAL(3,2) NOT NULL,     -- 0.00-1.00
    discovery_method VARCHAR(50),         -- 'explicit', 'address_match', 'name_match', 'manual'
    
    -- Evidence
    evidence JSONB DEFAULT '[]',
    
    -- Who/what created this relationship
    created_by VARCHAR(50),
    verified_by VARCHAR(255),
    verified_at TIMESTAMPTZ,
    
    -- Provenance
    source_extracted_record_ids UUID[],
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(entity_a_type, entity_a_id, entity_b_type, entity_b_id, relationship_type)
);

CREATE INDEX idx_relationships_entity_a ON entity_relationships(entity_a_type, entity_a_id);
CREATE INDEX idx_relationships_entity_b ON entity_relationships(entity_b_type, entity_b_id);
CREATE INDEX idx_relationships_type ON entity_relationships(relationship_type);
CREATE INDEX idx_relationships_confidence ON entity_relationships(confidence);
```

### Part 8: Anomalies & Data Quality

```sql
CREATE TABLE anomalies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- What triggered this
    anomaly_type VARCHAR(100) NOT NULL,
    /*
    Anomaly types:
    - 'donor_contractor_match' - Donor is also a contractor
    - 'contract_after_donation' - Contract awarded after donation
    - 'unusual_contract_amount' - Statistically unusual
    - 'sole_source_pattern' - Too many sole source contracts
    - 'budget_spike' - Unusual budget change
    - 'salary_outlier' - Unusual compensation
    - 'related_party_contract' - Contract with related party
    */
    
    -- Severity
    severity VARCHAR(20) NOT NULL,        -- 'info', 'low', 'medium', 'high', 'critical'
    confidence DECIMAL(3,2) NOT NULL,
    
    -- Description
    title VARCHAR(500),
    description TEXT,
    
    -- Related entities
    region_id UUID REFERENCES regions(id),
    involved_entities JSONB NOT NULL,
    
    -- Evidence
    evidence JSONB NOT NULL,
    
    -- Status
    status VARCHAR(50) DEFAULT 'new',
    reviewed_by VARCHAR(255),
    reviewed_at TIMESTAMPTZ,
    review_notes TEXT,
    
    -- Detection
    detected_by VARCHAR(100),
    detection_params JSONB,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_anomalies_type ON anomalies(anomaly_type);
CREATE INDEX idx_anomalies_severity ON anomalies(severity);
CREATE INDEX idx_anomalies_region ON anomalies(region_id);
CREATE INDEX idx_anomalies_status ON anomalies(status);

-- Data quality issues
CREATE TABLE data_quality_issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- What has the issue
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    
    -- The issue
    issue_type VARCHAR(50) NOT NULL,
    field_name VARCHAR(100),
    description TEXT,
    
    -- Status
    status VARCHAR(20) DEFAULT 'open',
    resolution TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

-- Audit log for all changes
CREATE TABLE audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- What changed
    table_name VARCHAR(100) NOT NULL,
    record_id UUID NOT NULL,
    action VARCHAR(20) NOT NULL,          -- 'INSERT', 'UPDATE', 'DELETE'
    
    -- Changes
    old_values JSONB,
    new_values JSONB,
    changed_fields TEXT[],
    
    -- Who/what made the change
    changed_by VARCHAR(100),
    change_reason TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_table ON audit_log(table_name, record_id);
CREATE INDEX idx_audit_time ON audit_log(created_at);
```

### Provenance View

```sql
-- View showing full provenance chain for contributions
CREATE VIEW contribution_details AS
SELECT 
    c.id,
    c.amount,
    c.contribution_date,
    c.contribution_type,
    
    -- Recipient
    cand.id as candidate_id,
    p_cand.canonical_name as candidate_name,
    e.election_date,
    r_election.name as election_region,
    
    -- Donor
    c.donor_type,
    COALESCE(p_donor.canonical_name, o_donor.canonical_name) as donor_name,
    c.reported_donor_employer,
    c.reported_donor_occupation,
    
    -- Provenance chain
    er.id as extracted_record_id,
    rd.url as source_url,
    rd.fetched_at,
    ds.name as source_name,
    ds.data_category
    
FROM contributions c
LEFT JOIN candidates cand ON c.candidate_id = cand.id
LEFT JOIN people p_cand ON cand.person_id = p_cand.id
LEFT JOIN elections e ON cand.election_id = e.id
LEFT JOIN regions r_election ON e.region_id = r_election.id
LEFT JOIN people p_donor ON c.donor_person_id = p_donor.id
LEFT JOIN organizations o_donor ON c.donor_organization_id = o_donor.id
LEFT JOIN extracted_records er ON c.source_extracted_record_id = er.id
LEFT JOIN raw_documents rd ON er.raw_document_id = rd.id
LEFT JOIN data_sources ds ON rd.source_id = ds.id;
```

---

## Source Configuration Format

The key to being state-agnostic is **configuration-driven crawling**. All crawling logic is generic; only the configuration is specific to a source.

### State-Level Source Example

```yaml
# apps/discovery/src/config/regions/us/florida/_state.yaml

region:
  name: Florida
  type: state
  iso_code: US-FL
  parent: US

# State-wide sources that cover all cities
sources:
  - id: state-elections-contributions
    name: "State Division of Elections - Campaign Finance"
    description: "Campaign contributions for all candidates"
    data_category: elections
    coverage_scope: state
    
    access:
      base_url: "https://elections.example.gov/campaign-finance/"
      method: browser  # Needs JavaScript rendering
      
    crawl:
      schedule: "0 0 * * 0"  # Weekly on Sunday
      rate_limit:
        requests: 10
        per_seconds: 60
        
    extraction:
      type: search_form
      form:
        selectors:
          form: "#search-form"
          submit: "#search-button"
          results: ".results-table"
        search_fields:
          - name: city
            selector: "#city-input"
            iterate_values: "${cities}"  # Will iterate over all cities
            
      result_extraction:
        row_selector: ".results-table tbody tr"
        pagination:
          type: click
          next_button: ".pagination .next:not(.disabled)"
          max_pages: 100
          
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
        method: search_param
        field: city
```

### City-Level Source Example

```yaml
# apps/discovery/src/config/regions/us/florida/miami.yaml

region:
  name: Miami
  type: city
  parent: US-FL
  population: 442241
  county: Miami-Dade
  website: "https://www.miamigov.com"

sources:
  - id: miami-budget
    name: "City Annual Budget"
    description: "Annual budget documents"
    data_category: budget
    coverage_scope: single_city
    
    access:
      base_url: "https://www.miamigov.com/budget"
      method: browser
      
    crawl:
      schedule: "0 0 1 * *"  # Monthly
      rate_limit:
        requests: 5
        per_seconds: 60
        
    extraction:
      type: document_list
      
      document_discovery:
        container_selector: ".budget-documents"
        link_selector: "a[href$='.pdf']"
        title_selector: "a"
        date_extraction:
          method: regex
          pattern: "FY\\s*(\\d{4})"
          
      document_extraction:
        type: pdf
        extraction_rules:
          - name: budget_summary
            page_pattern: "Budget Summary|Executive Summary"
            table_extraction:
              header_row: 1
              columns:
                - name: category
                  index: 0
                - name: amount
                  index: 1
                  type: currency

    normalization:
      record_type: budget
      mapping:
        fiscal_year: document.date.year
        category: category
        amount: amount

  - id: miami-contracts
    name: "City Procurement"
    description: "City contracts and RFPs"
    data_category: contracts
    coverage_scope: single_city
    
    access:
      base_url: "https://www.miamigov.com/procurement"
      method: browser
      
    crawl:
      schedule: "0 0 * * *"  # Daily
      
    extraction:
      type: table
      table_selector: ".contracts-table"
      
      result_extraction:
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

    normalization:
      record_type: contract
      mapping:
        contract_number: contract_number
        vendor_name: vendor.name
        title: title
        amount: amount
        start_date: start_date
        end_date: end_date

  - id: miami-meetings
    name: "City Council Meetings"
    data_category: meetings
    coverage_scope: single_city
    
    # Platform detection - use template if detected
    platform:
      detected: civicplus
      template: civicplus-meetings
      overrides:
        selectors:
          meeting_list: "#meeting-archive"
```

### Platform Templates

```yaml
# apps/discovery/src/config/platforms/civicplus.template.yaml

name: CivicPlus
detection:
  indicators:
    - url_contains: ".civicplus.com"
    - html_contains: "civicplus"
    - html_contains: "/civicax/"
    - css_class_exists: "cp-"

templates:
  civicplus-meetings:
    extraction:
      type: table
      table_selector: "#AgendaCenter table, .agenda-list"
      
      result_extraction:
        row_selector: "tbody tr, .agenda-item"
        fields:
          - name: meeting_date
            selector: ".meeting-date, td:nth-child(1)"
            type: date
          - name: meeting_type
            selector: ".meeting-type, td:nth-child(2)"
            type: text
          - name: agenda_url
            selector: "a[href*='agenda'], a:contains('Agenda')"
            type: url
            attribute: href
          - name: minutes_url
            selector: "a[href*='minute'], a:contains('Minutes')"
            type: url
            attribute: href
          - name: video_url
            selector: "a[href*='video'], a:contains('Video')"
            type: url
            attribute: href

  civicplus-documents:
    extraction:
      type: document_list
      container_selector: ".DocumentList, #DocumentCenter"
      link_selector: "a.document-link, a[href$='.pdf']"
      
  civicplus-budget:
    extraction:
      type: document_list
      container_selector: ".financial-transparency, #BudgetDocuments"
      link_selector: "a[href$='.pdf']"
      title_selector: ".doc-title, a"
```

```yaml
# apps/discovery/src/config/platforms/granicus.template.yaml

name: Granicus/Legistar
detection:
  indicators:
    - url_contains: "legistar.com"
    - url_contains: "granicus.com"
    - html_contains: "legistar"

templates:
  granicus-meetings:
    extraction:
      type: calendar
      calendar_selector: "#CalendarGrid, .calendar-view"
      
      result_extraction:
        event_selector: ".calendar-event, .meeting-row"
        fields:
          - name: meeting_date
            selector: ".event-date"
            type: date
          - name: body_name
            selector: ".event-body, .committee"
            type: text
          - name: agenda_url
            selector: "a[title='Agenda']"
            type: url
            attribute: href
          - name: minutes_url
            selector: "a[title='Minutes']"
            type: url
            attribute: href
```

---

## Crawler Implementation

The crawler reads configurations and executes them generically. No state-specific code.

### Base Crawler

```typescript
// apps/fetcher/src/crawlers/base.crawler.ts

import { Page, Browser } from 'playwright';
import { SourceConfig, ExtractedRecord, CrawlResult } from '@civitas/types';

export abstract class BaseCrawler {
  protected browser: Browser;
  protected config: SourceConfig;
  
  constructor(browser: Browser, config: SourceConfig) {
    this.browser = browser;
    this.config = config;
  }

  abstract crawl(): Promise<CrawlResult>;
  
  protected async extractFields(
    page: Page, 
    rowElement: any, 
    fields: FieldConfig[]
  ): Promise<Record<string, any>> {
    const data: Record<string, any> = {};
    
    for (const field of fields) {
      const element = await rowElement.$(field.selector);
      
      if (!element) {
        data[field.name] = null;
        continue;
      }
      
      let value: any;
      
      if (field.attribute) {
        value = await element.getAttribute(field.attribute);
      } else {
        value = await element.textContent();
      }
      
      data[field.name] = this.convertValue(value, field.type, field);
    }
    
    return data;
  }
  
  protected convertValue(value: string | null, type: FieldType, config: FieldConfig): any {
    if (value === null) return null;
    
    value = value.trim();
    
    switch (type) {
      case 'text':
        return value;
        
      case 'currency':
        const cleaned = value.replace(/[$,]/g, '');
        const num = parseFloat(cleaned);
        return isNaN(num) ? null : num;
        
      case 'date':
        return this.parseDate(value, config.format);
        
      case 'integer':
        return parseInt(value.replace(/,/g, ''), 10);
        
      case 'url':
        if (value.startsWith('/')) {
          const baseUrl = new URL(this.config.access.base_url);
          return `${baseUrl.origin}${value}`;
        }
        return value;
        
      default:
        return value;
    }
  }
}
```

### Generic Crawler

```typescript
// apps/fetcher/src/crawlers/generic.crawler.ts

import { BaseCrawler } from './base.crawler';
import { Page } from 'playwright';

export class GenericCrawler extends BaseCrawler {
  
  async crawl(): Promise<CrawlResult> {
    const page = await this.browser.newPage();
    const extractedRecords: ExtractedRecord[] = [];
    
    try {
      await page.goto(this.config.access.base_url, {
        waitUntil: 'networkidle'
      });
      
      const extractionConfig = this.config.extraction;
      
      switch (extractionConfig.type) {
        case 'table':
          return await this.crawlTable(page, extractedRecords);
          
        case 'search_form':
          return await this.crawlSearchForm(page, extractedRecords);
          
        case 'document_list':
          return await this.crawlDocumentList(page, extractedRecords);
          
        case 'api':
          return await this.crawlApi(extractedRecords);
          
        default:
          throw new Error(`Unknown extraction type: ${extractionConfig.type}`);
      }
      
    } finally {
      await page.close();
    }
  }
  
  private async crawlTable(page: Page, records: ExtractedRecord[]): Promise<CrawlResult> {
    const config = this.config.extraction;
    
    await page.waitForSelector(config.table_selector);
    
    const rows = await page.$$(config.result_extraction.row_selector);
    
    for (let i = 0; i < rows.length; i++) {
      const rowData = await this.extractFields(
        page, 
        rows[i], 
        config.result_extraction.fields
      );
      
      records.push({
        id: crypto.randomUUID(),
        sourceId: this.config.id,
        recordType: this.config.normalization.record_type,
        extractedData: rowData,
        extractionMethod: 'css_selector',
        locationInDocument: { row: i },
        extractionConfidence: 1.0
      });
    }
    
    if (config.result_extraction.pagination) {
      await this.handlePagination(page, records, config.result_extraction.pagination);
    }
    
    return {
      success: true,
      documentsFound: 1,
      recordsExtracted: records.length,
      records
    };
  }
  
  private async crawlSearchForm(page: Page, records: ExtractedRecord[]): Promise<CrawlResult> {
    const config = this.config.extraction;
    const formConfig = config.form;
    
    const searchField = formConfig.search_fields[0];
    const valuesToSearch = await this.resolveIterateValues(searchField.iterate_values);
    
    for (const searchValue of valuesToSearch) {
      await page.fill(searchField.selector, searchValue);
      await page.click(formConfig.selectors.submit);
      
      await page.waitForSelector(formConfig.selectors.results, {
        state: 'visible',
        timeout: 30000
      }).catch(() => null);
      
      const rows = await page.$$(config.result_extraction.row_selector);
      
      for (let i = 0; i < rows.length; i++) {
        const rowData = await this.extractFields(
          page,
          rows[i],
          config.result_extraction.fields
        );
        
        rowData._search_value = searchValue;
        
        records.push({
          id: crypto.randomUUID(),
          sourceId: this.config.id,
          recordType: this.config.normalization.record_type,
          extractedData: rowData,
          extractionMethod: 'search_form',
          locationInDocument: { searchValue, row: i },
          extractionConfidence: 1.0
        });
      }
      
      if (config.result_extraction.pagination) {
        await this.handlePagination(page, records, config.result_extraction.pagination);
      }
      
      await this.rateLimiter.wait(this.config.access.base_url);
    }
    
    return {
      success: true,
      documentsFound: valuesToSearch.length,
      recordsExtracted: records.length,
      records
    };
  }
  
  private async handlePagination(
    page: Page,
    records: ExtractedRecord[],
    paginationConfig: PaginationConfig
  ): Promise<void> {
    let currentPage = 1;
    
    while (currentPage < paginationConfig.max_pages) {
      const nextButton = await page.$(paginationConfig.next_button);
      
      if (!nextButton) break;
      
      const isDisabled = await nextButton.evaluate(
        el => el.classList.contains('disabled') || el.hasAttribute('disabled')
      );
      
      if (isDisabled) break;
      
      await nextButton.click();
      await page.waitForLoadState('networkidle');
      
      const rows = await page.$$(this.config.extraction.result_extraction.row_selector);
      
      for (let i = 0; i < rows.length; i++) {
        const rowData = await this.extractFields(
          page,
          rows[i],
          this.config.extraction.result_extraction.fields
        );
        
        records.push({
          id: crypto.randomUUID(),
          sourceId: this.config.id,
          recordType: this.config.normalization.record_type,
          extractedData: rowData,
          extractionMethod: 'css_selector',
          locationInDocument: { page: currentPage + 1, row: i },
          extractionConfidence: 1.0
        });
      }
      
      currentPage++;
      await this.rateLimiter.wait(this.config.access.base_url);
    }
  }
  
  private async resolveIterateValues(template: string): Promise<string[]> {
    if (template === '${cities}') {
      const cities = await this.db.query(`
        SELECT name FROM regions 
        WHERE parent_id = $1 AND region_type = 'city'
        ORDER BY population DESC
      `, [this.config.region_id]);
      
      return cities.map(c => c.name);
    }
    
    return [template];
  }
}
```

---

## Entity Resolution

Entity resolution determines that "John Smith", "SMITH, JOHN Q", and "J. Q. Smith" are the same person.

### Resolution Pipeline

```
┌─────────────────────────────────────────────────────────────────┐
│                   ENTITY RESOLUTION PIPELINE                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  EXTRACTED RECORD                                               │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ {                                                           ││
│  │   "donor_name": "John Q. Smith",                            ││
│  │   "donor_address": "123 Main St, Miami FL",                 ││
│  │   "donor_employer": "Smith Construction LLC"                ││
│  │ }                                                           ││
│  └──────────────────────────┬──────────────────────────────────┘│
│                             ▼                                    │
│  STEP 1: CANDIDATE GENERATION                                   │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Find potential matches using blocking strategies:           ││
│  │   - First 3 chars of last name                              ││
│  │   - Phonetic encoding (Soundex/Metaphone)                   ││
│  │   - First initial + last name                               ││
│  │   - Address ZIP code                                        ││
│  └──────────────────────────┬──────────────────────────────────┘│
│                             ▼                                    │
│  STEP 2: SIMILARITY SCORING                                     │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Compare against potential matches:                          ││
│  │   - Name similarity (Jaro-Winkler): 0.0 - 1.0              ││
│  │   - Address match: +0.3 if same                            ││
│  │   - Employer match: +0.2 if same                           ││
│  │   - Historical co-occurrence: +0.1                         ││
│  └──────────────────────────┬──────────────────────────────────┘│
│                             ▼                                    │
│  STEP 3: DECISION                                               │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Score > 0.95  →  AUTO-MERGE (same entity)                  ││
│  │ Score 0.7-0.95 →  FLAG FOR REVIEW                          ││
│  │ Score < 0.7   →  CREATE NEW ENTITY                         ││
│  └──────────────────────────┬──────────────────────────────────┘│
│                             ▼                                    │
│  STEP 4: RECORD DECISION                                        │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ - Link extracted_record to entity                          ││
│  │ - Store match confidence                                   ││
│  │ - Record evidence for audit                                ││
│  │ - Add aliases if new variation found                       ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Entity Resolver Implementation

```typescript
// packages/entity-resolution/src/resolver.ts

export interface MatchScore {
  candidateId: string;
  totalScore: number;
  breakdown: {
    nameScore: number;
    addressScore: number;
    employerScore: number;
  };
  confidence: 'high' | 'medium' | 'low';
}

export interface ResolutionResult {
  decision: 'match' | 'new' | 'review';
  matchedEntityId?: string;
  newEntity?: EntityCandidate;
  confidence: number;
  evidence: Evidence[];
}

export class EntityResolver {
  constructor(
    private readonly db: Database,
    private readonly config: ResolverConfig
  ) {}

  async resolvePerson(extracted: ExtractedPersonData): Promise<ResolutionResult> {
    // Step 1: Generate candidates
    const candidates = await this.findCandidates(extracted, 'person');
    
    if (candidates.length === 0) {
      return this.createNewPerson(extracted);
    }
    
    // Step 2: Score each candidate
    const scores = candidates.map(candidate => 
      this.scorePerson(extracted, candidate)
    );
    
    // Step 3: Make decision
    const bestMatch = scores.sort((a, b) => b.totalScore - a.totalScore)[0];
    
    if (bestMatch.totalScore >= this.config.autoMergeThreshold) {
      return {
        decision: 'match',
        matchedEntityId: bestMatch.candidateId,
        confidence: bestMatch.totalScore,
        evidence: this.buildEvidence(extracted, bestMatch)
      };
    }
    
    if (bestMatch.totalScore >= this.config.reviewThreshold) {
      return {
        decision: 'review',
        matchedEntityId: bestMatch.candidateId,
        confidence: bestMatch.totalScore,
        evidence: this.buildEvidence(extracted, bestMatch)
      };
    }
    
    return this.createNewPerson(extracted);
  }

  private async findCandidates(
    extracted: ExtractedPersonData, 
    type: 'person' | 'organization'
  ): Promise<EntityCandidate[]> {
    const blocks = this.generateBlocks(extracted);
    
    // Query using blocking keys (don't compare against every entity)
    const candidates = await this.db.query(`
      SELECT * FROM ${type === 'person' ? 'people' : 'organizations'}
      WHERE 
        soundex(canonical_name) = soundex($1)
        OR canonical_name ILIKE $2
        OR EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(aliases) alias
          WHERE soundex(alias) = soundex($1)
        )
      LIMIT 100
    `, [extracted.name, `%${blocks.lastNamePattern}%`]);
    
    return candidates;
  }

  private scorePerson(extracted: ExtractedPersonData, candidate: EntityCandidate): MatchScore {
    // Name similarity using Jaro-Winkler
    const nameScore = this.jaroWinkler(
      this.normalizeName(extracted.name),
      this.normalizeName(candidate.canonicalName)
    );
    
    // Check aliases too
    const aliasScores = candidate.aliases.map(alias =>
      this.jaroWinkler(this.normalizeName(extracted.name), this.normalizeName(alias))
    );
    const bestNameScore = Math.max(nameScore, ...aliasScores);
    
    // Address matching
    let addressScore = 0;
    if (extracted.address && candidate.addresses.length > 0) {
      addressScore = this.scoreAddressMatch(extracted.address, candidate.addresses);
    }
    
    // Employer matching
    let employerScore = 0;
    if (extracted.employer) {
      employerScore = await this.scoreEmployerMatch(extracted.employer, candidate.id);
    }
    
    const totalScore = (
      bestNameScore * 0.5 +      // Name is 50% of score
      addressScore * 0.3 +       // Address is 30%
      employerScore * 0.2        // Employer is 20%
    );
    
    return {
      candidateId: candidate.id,
      totalScore,
      breakdown: { nameScore: bestNameScore, addressScore, employerScore },
      confidence: totalScore >= 0.9 ? 'high' : totalScore >= 0.7 ? 'medium' : 'low'
    };
  }

  // Jaro-Winkler string similarity (0.0 - 1.0)
  private jaroWinkler(s1: string, s2: string): number {
    // Implementation returns value between 0 (no match) and 1 (exact match)
    // Gives extra weight to common prefixes
    // ... full implementation in packages/entity-resolution/src/algorithms/jaro-winkler.ts
  }

  private normalizeName(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^\w\s]/g, '')           // Remove punctuation
      .replace(/\s+/g, ' ')               // Normalize whitespace
      .replace(/\b(jr|sr|ii|iii|iv)\b/gi, '')  // Remove suffixes
      .trim();
  }
}
```

### Relationship Discovery

```typescript
// packages/entity-resolution/src/relationship-discovery.ts

export class RelationshipDiscoverer {
  
  async discoverRelationships(entityId: string, entityType: 'person' | 'organization'): Promise<void> {
    
    // 1. Employer relationships (from contribution records)
    if (entityType === 'person') {
      await this.discoverEmployerRelationships(entityId);
    }
    
    // 2. Address-based relationships
    await this.discoverAddressRelationships(entityId, entityType);
    
    // 3. Donation relationships
    await this.discoverDonationRelationships(entityId, entityType);
    
    // 4. Contract relationships
    await this.discoverContractRelationships(entityId, entityType);
  }

  private async discoverEmployerRelationships(personId: string): Promise<void> {
    // Find all employers mentioned in contributions for this person
    const employers = await this.db.query(`
      SELECT DISTINCT reported_donor_employer, COUNT(*) as mention_count
      FROM contributions
      WHERE donor_person_id = $1
        AND reported_donor_employer IS NOT NULL
      GROUP BY reported_donor_employer
    `, [personId]);
    
    for (const employer of employers) {
      // Try to resolve employer to organization
      const org = await this.entityResolver.resolveOrganization({
        name: employer.reported_donor_employer
      });
      
      if (org.decision === 'match' || org.decision === 'new') {
        await this.createRelationship({
          entityAType: 'person',
          entityAId: personId,
          entityBType: 'organization',
          entityBId: org.matchedEntityId || org.newEntity!.id,
          relationshipType: 'employed_by',
          confidence: org.confidence,
          evidence: [{
            type: 'contribution_record',
            mentionCount: employer.mention_count
          }]
        });
      }
    }
  }

  private async discoverAddressRelationships(
    entityId: string, 
    entityType: 'person' | 'organization'
  ): Promise<void> {
    const entity = await this.getEntity(entityId, entityType);
    
    for (const address of entity.addresses) {
      const normalizedAddress = this.normalizeAddress(address);
      
      // Find other entities at same address
      const matches = await this.db.query(`
        SELECT id, 'person' as type, canonical_name
        FROM people
        WHERE id != $1 AND addresses @> $2::jsonb
        UNION
        SELECT id, 'organization' as type, canonical_name
        FROM organizations  
        WHERE id != $1 AND addresses @> $2::jsonb
      `, [entityId, JSON.stringify([normalizedAddress])]);
      
      for (const match of matches) {
        await this.createRelationship({
          entityAType: entityType,
          entityAId: entityId,
          entityBType: match.type,
          entityBId: match.id,
          relationshipType: 'same_address',
          confidence: 0.8,
          evidence: [{ type: 'address_match', address: normalizedAddress }]
        });
      }
    }
  }
}
```

---

## Anomaly Detection

Rules analyze normalized data to find patterns indicating potential corruption.

### Donor-Contractor Match Rule

```typescript
// packages/anomaly-detection/src/rules/donor-contractor-match.ts

/**
 * Detects when a campaign donor also has contracts with the same government.
 * Key indicator of potential pay-to-play corruption.
 */
export class DonorContractorMatchRule implements AnomalyRule {
  readonly id = 'donor-contractor-match';
  readonly name = 'Donor is also a Contractor';
  
  async detect(regionId: string, db: Database): Promise<AnomalyResult[]> {
    const anomalies: AnomalyResult[] = [];
    
    // Find organizations who are both donors and contractors
    const matches = await db.query(`
      WITH org_donors AS (
        SELECT DISTINCT
          c.donor_organization_id,
          c.candidate_id,
          o.canonical_name as donor_name,
          SUM(c.amount) as total_donated,
          array_agg(DISTINCT c.id) as contribution_ids
        FROM contributions c
        JOIN candidates cand ON c.candidate_id = cand.id
        JOIN elections e ON cand.election_id = e.id
        JOIN organizations o ON c.donor_organization_id = o.id
        WHERE e.region_id = $1
          AND c.donor_organization_id IS NOT NULL
        GROUP BY c.donor_organization_id, c.candidate_id, o.canonical_name
      ),
      org_contracts AS (
        SELECT
          con.vendor_id,
          con.id as contract_id,
          con.title,
          con.amount,
          con.award_date
        FROM contracts con
        WHERE con.region_id = $1
      )
      SELECT
        od.donor_organization_id,
        od.donor_name,
        od.candidate_id,
        od.total_donated,
        od.contribution_ids,
        oc.contract_id,
        oc.title as contract_title,
        oc.amount as contract_amount,
        oc.award_date
      FROM org_donors od
      JOIN org_contracts oc ON od.donor_organization_id = oc.vendor_id
    `, [regionId]);
    
    for (const match of matches) {
      const severity = this.calculateSeverity(match);
      
      anomalies.push({
        id: crypto.randomUUID(),
        anomalyType: this.id,
        severity,
        confidence: 0.9,
        
        title: `${match.donor_name} donated $${match.total_donated.toLocaleString()} and received $${match.contract_amount.toLocaleString()} contract`,
        
        description: `${match.donor_name} made campaign contributions totaling $${match.total_donated.toLocaleString()} ` +
          `and received a contract worth $${match.contract_amount.toLocaleString()} ` +
          `("${match.contract_title}") awarded on ${match.award_date}.`,
        
        regionId,
        
        involvedEntities: [
          { type: 'organization', id: match.donor_organization_id, role: 'donor' },
          { type: 'organization', id: match.donor_organization_id, role: 'contractor' },
          { type: 'contract', id: match.contract_id, role: 'subject' }
        ],
        
        evidence: {
          contributions: match.contribution_ids.map((id: string) => ({
            id,
            amount: match.total_donated
          })),
          contracts: [{
            id: match.contract_id,
            amount: match.contract_amount,
            title: match.contract_title,
            awardDate: match.award_date
          }]
        },
        
        status: 'new',
        detectedBy: this.id
      });
    }
    
    return anomalies;
  }
  
  private calculateSeverity(match: any): string {
    const ratio = match.contract_amount / match.total_donated;
    
    if (ratio > 100 && match.contract_amount > 1000000) return 'critical';
    if (ratio > 50 && match.contract_amount > 500000) return 'high';
    if (ratio > 20 && match.contract_amount > 100000) return 'medium';
    if (ratio > 10) return 'low';
    return 'info';
  }
}
```

### Contract After Donation Rule

```typescript
// packages/anomaly-detection/src/rules/contract-after-donation.ts

/**
 * Detects when a contract is awarded shortly after a campaign donation.
 * Time proximity is a key indicator of potential quid pro quo.
 */
export class ContractAfterDonationRule implements AnomalyRule {
  readonly id = 'contract-after-donation';
  
  private readonly suspiciousWindowDays = 180;  // 6 months
  private readonly highAlertWindowDays = 90;    // 3 months
  private readonly criticalWindowDays = 30;     // 1 month
  
  async detect(regionId: string, db: Database): Promise<AnomalyResult[]> {
    const matches = await db.query(`
      WITH donation_contract_pairs AS (
        SELECT
          c.id as contribution_id,
          c.amount as donation_amount,
          c.contribution_date,
          COALESCE(p_donor.canonical_name, o_donor.canonical_name) as donor_name,
          c.donor_person_id,
          c.donor_organization_id,
          
          cand.id as candidate_id,
          p_cand.canonical_name as candidate_name,
          cand.outcome as election_outcome,
          e.election_date,
          
          con.id as contract_id,
          con.title as contract_title,
          con.amount as contract_amount,
          con.award_date,
          con.vendor_id,
          
          con.award_date - c.contribution_date as days_between
          
        FROM contributions c
        JOIN candidates cand ON c.candidate_id = cand.id
        JOIN people p_cand ON cand.person_id = p_cand.id
        JOIN elections e ON cand.election_id = e.id
        LEFT JOIN people p_donor ON c.donor_person_id = p_donor.id
        LEFT JOIN organizations o_donor ON c.donor_organization_id = o_donor.id
        JOIN contracts con ON con.region_id = e.region_id
        LEFT JOIN entity_relationships er ON (
          er.entity_a_type = 'person' 
          AND er.entity_a_id = c.donor_person_id
          AND er.entity_b_type = 'organization'
          AND er.entity_b_id = con.vendor_id
          AND er.relationship_type = 'employed_by'
        )
        WHERE e.region_id = $1
          AND con.award_date > c.contribution_date
          AND con.award_date - c.contribution_date <= $2
          AND (c.donor_organization_id = con.vendor_id OR er.id IS NOT NULL)
          AND cand.outcome = 'won'
        ORDER BY days_between ASC
      )
      SELECT * FROM donation_contract_pairs
    `, [regionId, this.suspiciousWindowDays]);
    
    return matches.map(match => this.createAnomaly(match, regionId));
  }
  
  private createAnomaly(match: any, regionId: string): AnomalyResult {
    const days = match.days_between;
    
    let severity: string;
    if (days <= this.criticalWindowDays && match.contract_amount > 500000) {
      severity = 'critical';
    } else if (days <= this.highAlertWindowDays && match.contract_amount > 100000) {
      severity = 'high';
    } else if (days <= this.suspiciousWindowDays && match.contract_amount > 50000) {
      severity = 'medium';
    } else {
      severity = 'low';
    }
    
    return {
      id: crypto.randomUUID(),
      anomalyType: this.id,
      severity,
      confidence: this.calculateConfidence(match),
      
      title: `Contract awarded ${match.days_between} days after $${match.donation_amount.toLocaleString()} donation`,
      
      description: `${match.donor_name} donated $${match.donation_amount.toLocaleString()} to ` +
        `${match.candidate_name}'s campaign. ${match.days_between} days later, ` +
        `a $${match.contract_amount.toLocaleString()} contract ("${match.contract_title}") was awarded.`,
      
      regionId,
      
      involvedEntities: [
        { type: match.donor_person_id ? 'person' : 'organization', 
          id: match.donor_person_id || match.donor_organization_id, 
          role: 'donor' },
        { type: 'organization', id: match.vendor_id, role: 'contractor' },
        { type: 'candidate', id: match.candidate_id, role: 'recipient' },
        { type: 'contract', id: match.contract_id, role: 'subject' }
      ],
      
      evidence: {
        contribution: {
          id: match.contribution_id,
          amount: match.donation_amount,
          date: match.contribution_date
        },
        contract: {
          id: match.contract_id,
          amount: match.contract_amount,
          awardDate: match.award_date
        },
        timeline: {
          daysBetween: match.days_between,
          electionDate: match.election_date,
          electionOutcome: match.election_outcome
        }
      },
      
      status: 'new',
      detectedBy: this.id
    };
  }
  
  private calculateConfidence(match: any): number {
    let confidence = 0.5;
    
    if (match.donor_organization_id === match.vendor_id) confidence += 0.3;
    if (match.days_between <= 30) confidence += 0.15;
    else if (match.days_between <= 90) confidence += 0.1;
    
    return Math.min(confidence, 1.0);
  }
}
```

---

## Docker Configuration

### docker-compose.yml (Local Development)

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: civitas-postgres
    environment:
      POSTGRES_DB: civitas_data
      POSTGRES_USER: civitas
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-localdevpassword}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./infrastructure/postgres/init.sql:/docker-entrypoint-initdb.d/01-init.sql
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U civitas -d civitas_data"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: civitas-redis
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

  storage:
    build:
      context: .
      dockerfile: apps/storage/Dockerfile
      target: development
    container_name: civitas-storage
    environment:
      NODE_ENV: development
      DATABASE_URL: postgres://civitas:${POSTGRES_PASSWORD:-localdevpassword}@postgres:5432/civitas_data
      REDIS_URL: redis://redis:6379
      PORT: 3001
    volumes:
      - ./apps/storage/src:/app/apps/storage/src
      - ./packages:/app/packages
    ports:
      - "3001:3001"
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy

  discovery:
    build:
      context: .
      dockerfile: apps/discovery/Dockerfile
      target: development
    container_name: civitas-discovery
    environment:
      NODE_ENV: development
      DATABASE_URL: postgres://civitas:${POSTGRES_PASSWORD:-localdevpassword}@postgres:5432/civitas_data
      REDIS_URL: redis://redis:6379
      STORAGE_API_URL: http://storage:3001
      PORT: 3002
    volumes:
      - ./apps/discovery/src:/app/apps/discovery/src
      - ./packages:/app/packages
    ports:
      - "3002:3002"
    depends_on:
      - storage

  fetcher:
    build:
      context: .
      dockerfile: apps/fetcher/Dockerfile
      target: development
    container_name: civitas-fetcher
    environment:
      NODE_ENV: development
      DATABASE_URL: postgres://civitas:${POSTGRES_PASSWORD:-localdevpassword}@postgres:5432/civitas_data
      REDIS_URL: redis://redis:6379
      STORAGE_API_URL: http://storage:3001
      BROWSER_POOL_SIZE: 3
      PORT: 3003
    volumes:
      - ./apps/fetcher/src:/app/apps/fetcher/src
      - ./packages:/app/packages
    ports:
      - "3003:3003"
    depends_on:
      - storage
      - redis
    shm_size: '2gb'  # Needed for Playwright

  bull-board:
    image: deadly0/bull-board
    container_name: civitas-bull-board
    environment:
      REDIS_HOST: redis
      REDIS_PORT: 6379
    ports:
      - "3005:3000"
    depends_on:
      - redis

volumes:
  postgres_data:
  redis_data:
```

### Fetcher Dockerfile

```dockerfile
# apps/fetcher/Dockerfile

FROM node:20-slim AS base
RUN corepack enable pnpm

# Install Playwright system dependencies
RUN apt-get update && apt-get install -y \
    libnss3 \
    libnspr4 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libdbus-1-3 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libpango-1.0-0 \
    libcairo2 \
    libatspi2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Development stage
FROM base AS development

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./

COPY apps/fetcher/package.json ./apps/fetcher/
COPY packages/types/package.json ./packages/types/
COPY packages/config/package.json ./packages/config/
COPY packages/queue/package.json ./packages/queue/
COPY packages/utils/package.json ./packages/utils/
COPY packages/entity-resolution/package.json ./packages/entity-resolution/

RUN pnpm install

RUN pnpm --filter @civitas/fetcher exec playwright install chromium

COPY . .

RUN pnpm turbo run build --filter=@civitas/types --filter=@civitas/config --filter=@civitas/queue --filter=@civitas/utils

CMD ["pnpm", "--filter", "@civitas/fetcher", "dev"]

# Production stage
FROM base AS production

WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./
COPY apps/fetcher/package.json ./apps/fetcher/
COPY packages/*/package.json ./packages/

RUN pnpm install --frozen-lockfile --prod

RUN pnpm --filter @civitas/fetcher exec playwright install chromium

COPY --from=development /app/apps/fetcher/dist ./apps/fetcher/dist
COPY --from=development /app/packages/*/dist ./packages/

USER node

CMD ["node", "apps/fetcher/dist/index.js"]
```

---

## Data Flow

### Complete Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           COMPLETE DATA FLOW                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  1. CONFIGURATION                                                            │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ YAML source configs define:                                           │  │
│  │   • Where to crawl (URLs)                                             │  │
│  │   • How to crawl (HTTP/browser)                                       │  │
│  │   • What to extract (selectors)                                       │  │
│  │   • How to normalize (mappings)                                       │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                         │
│                                    ▼                                         │
│  2. SCHEDULING                                                               │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Scheduler creates jobs based on:                                      │  │
│  │   • Cron schedules from config                                        │  │
│  │   • Manual triggers                                                   │  │
│  │   • Priority (state sources first)                                    │  │
│  │                                                                       │  │
│  │ Jobs queued in Redis via BullMQ                                       │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                         │
│                                    ▼                                         │
│  3. FETCHING                                                                 │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Workers process jobs:                                                 │  │
│  │   • HTTP worker for simple pages                                      │  │
│  │   • Browser worker for JavaScript-heavy sites                         │  │
│  │                                                                       │  │
│  │ Output: Raw HTML/PDF/JSON content                                     │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                         │
│                                    ▼                                         │
│  4. RAW STORAGE + PROVENANCE                                                 │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ raw_documents table stores:                                           │  │
│  │   • Original content (compressed)                                     │  │
│  │   • Content hash (for change detection)                               │  │
│  │   • URL where fetched                                                 │  │
│  │   • Timestamp                                                         │  │
│  │   • Link to source config                                             │  │
│  │   • Link to crawl job                                                 │  │
│  │                                                                       │  │
│  │ crawl_jobs table tracks:                                              │  │
│  │   • Every fetch attempt                                               │  │
│  │   • Success/failure                                                   │  │
│  │   • Duration                                                          │  │
│  │   • Errors                                                            │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                         │
│                                    ▼                                         │
│  5. EXTRACTION                                                               │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Extractors parse raw content:                                         │  │
│  │   • HTML table extractor                                              │  │
│  │   • PDF text extractor                                                │  │
│  │   • CSS selector extractor                                            │  │
│  │                                                                       │  │
│  │ extracted_records table stores:                                       │  │
│  │   • Raw extracted fields (JSONB)                                      │  │
│  │   • Location in document (page, row, selector)                        │  │
│  │   • Link to raw_document                                              │  │
│  │   • Extraction confidence                                             │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                         │
│                                    ▼                                         │
│  6. ENTITY RESOLUTION                                                        │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ For each extracted record:                                            │  │
│  │   • Find candidate matches (blocking)                                 │  │
│  │   • Score matches (Jaro-Winkler, address, etc.)                       │  │
│  │   • Decide: match existing, create new, or flag for review            │  │
│  │                                                                       │  │
│  │ Creates/updates:                                                      │  │
│  │   • people table                                                      │  │
│  │   • organizations table                                               │  │
│  │   • entity_relationships table                                        │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                         │
│                                    ▼                                         │
│  7. NORMALIZATION                                                            │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Map extracted fields to normalized tables:                            │  │
│  │   • contributions (links to people, candidates)                       │  │
│  │   • contracts (links to organizations, regions)                       │  │
│  │   • budgets, budget_line_items                                        │  │
│  │   • employment_records                                                │  │
│  │                                                                       │  │
│  │ Each record maintains:                                                │  │
│  │   • source_extracted_record_id (provenance)                           │  │
│  │   • source_document_url (direct link if available)                    │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                         │
│                                    ▼                                         │
│  8. ANOMALY DETECTION                                                        │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Rules analyze normalized data:                                        │  │
│  │   • Donor-contractor matches                                          │  │
│  │   • Contract timing after donations                                   │  │
│  │   • Unusual amounts                                                   │  │
│  │   • Related party transactions                                        │  │
│  │                                                                       │  │
│  │ anomalies table stores:                                               │  │
│  │   • Detected pattern                                                  │  │
│  │   • Severity & confidence                                             │  │
│  │   • Involved entities (with IDs)                                      │  │
│  │   • Evidence (contributions, contracts, timeline)                     │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Provenance Chain Example

From any contribution record, you can trace back to the original source:

```
Contribution record: "John Smith donated $5,000 to Mayor Jones"

┌─────────────────┐
│  contributions  │
│  id: abc-123    │
│  amount: $5000  │
└────────┬────────┘
         │ source_extracted_record_id
         ▼
┌─────────────────────────┐
│   extracted_records     │
│   id: def-456           │
│   extracted_data: {...} │
│   location: {row: 15}   │
└────────┬────────────────┘
         │ raw_document_id
         ▼
┌─────────────────────────┐
│     raw_documents       │
│     id: ghi-789         │
│     url: https://...    │
│     content_hash: ...   │
│     fetched_at: ...     │
└────────┬────────────────┘
         │ source_id, crawl_job_id
         ▼
┌─────────────────────────┐     ┌─────────────────────────┐
│     data_sources        │     │      crawl_jobs         │
│     id: jkl-012         │     │      id: mno-345        │
│     name: "Elections"   │     │      started_at: ...    │
│     base_url: ...       │     │      status: completed  │
└─────────────────────────┘     └─────────────────────────┘

From any contribution, you can trace:
1. What record was extracted → extracted_records
2. What document it came from → raw_documents  
3. What URL was fetched → raw_documents.url
4. When it was fetched → raw_documents.fetched_at
5. What source config was used → data_sources
6. What crawl job fetched it → crawl_jobs
```

---

## Implementation Timeline

| Phase | Duration | Deliverables |
|-------|----------|--------------|
| **Phase 1: Foundation** | Week 1-2 | Monorepo setup, Docker, database schema, shared types |
| **Phase 2: Storage Service** | Week 2-3 | Database client, repositories, internal API, migrations |
| **Phase 3: Fetcher MVP** | Week 3-5 | BullMQ setup, HTTP crawler, browser crawler, extractors |
| **Phase 4: Discovery Service** | Week 5-6 | Config parser, validator, 10 source configs |
| **Phase 5: Entity Resolution** | Week 6-7 | Name matching, relationship discovery |
| **Phase 6: Normalization Pipeline** | Week 7-8 | Full data pipeline, provenance tracking |
| **Phase 7: Anomaly Detection** | Week 8-9 | Detection rules, scoring |
| **Phase 8: Testing & Hardening** | Week 9-10 | Integration tests, error handling, monitoring |

### Phase 1 Details: Foundation

```bash
# Initialize monorepo
pnpm init
pnpm add -D turbo typescript @types/node

# Create workspace structure
mkdir -p apps/{fetcher,discovery,storage}/src
mkdir -p packages/{types,config,db,queue,utils,entity-resolution,anomaly-detection}/src
mkdir -p infrastructure/{postgres,redis,scripts}

# Initialize each package
# ... package.json files with proper dependencies

# Start infrastructure
docker compose up postgres redis -d

# Run migrations
pnpm db:migrate

# Seed initial data
pnpm db:seed
```

### Development Workflow

```bash
# Start all services in dev mode
pnpm dev

# Run specific service
pnpm --filter @civitas/fetcher dev

# Build all packages
pnpm build

# Run tests
pnpm test

# Lint
pnpm lint

# Type check
pnpm typecheck

# Full stack with Docker
docker compose up --build
```

---

## Summary

This architecture provides:

| Requirement | Solution |
|-------------|----------|
| **State-agnostic** | Configuration-driven crawling, no hardcoded logic |
| **Provenance tracking** | Full chain: normalized → extracted → raw → source → job |
| **Entity resolution** | Jaro-Winkler matching, blocking strategies, relationship discovery |
| **Anomaly detection** | Rule-based detection with confidence scoring |
| **Scalable** | BullMQ for job distribution, rate limiting, browser pooling |
| **Maintainable** | Monorepo with shared packages, TypeScript throughout |
| **Debuggable locally** | Docker Compose, hot reloading, BullMQ dashboard |
| **Cloud-ready** | Containerized services, environment-based configuration |

### Key Design Decisions

1. **Configuration over code**: All source-specific logic is in YAML configs, not TypeScript
2. **Provenance first**: Every piece of data traces back to its origin
3. **Entity resolution built-in**: Names/addresses are normalized and deduplicated
4. **Relationship graphs**: Connections between entities are first-class data
5. **Anomaly detection as rules**: Easy to add new detection patterns
6. **Platform templates**: Common government platforms (CivicPlus, Granicus) have reusable configs

---

## Appendix A: PDF & Heterogeneous Format Handling

### The Problem

Government data comes in wildly inconsistent formats:
- HTML tables (easy)
- JSON APIs (easy)
- Text-based PDFs with tables (medium)
- Scanned PDFs (hard)
- Excel/CSV downloads (easy)
- Complex multi-page PDF reports (hard)

### Solution: Hybrid Layered Approach

#### Layer 1: Deterministic Extraction (Free)

For structured data that can be parsed programmatically:

```typescript
// apps/fetcher/src/extractors/pdf.extractor.ts

import pdfParse from 'pdf-parse';
import Tabula from 'tabula-js';

export class PDFExtractor {
  
  async extract(buffer: Buffer, config: PDFExtractionConfig): Promise<ExtractedData> {
    // Step 1: Extract raw text
    const parsed = await pdfParse(buffer);
    const text = parsed.text;
    
    // Step 2: Try table extraction with Tabula
    const tables = await this.extractTables(buffer, config);
    
    // Step 3: Apply template rules
    return this.applyTemplate(text, tables, config.template);
  }
  
  private async extractTables(buffer: Buffer, config: PDFExtractionConfig): Promise<Table[]> {
    // Tabula-js extracts tables from PDFs
    const tabula = new Tabula(buffer);
    
    if (config.template?.tablePages) {
      // Extract specific pages
      return tabula.extractTables({ pages: config.template.tablePages });
    }
    
    // Extract all tables
    return tabula.extractTables({ pages: 'all' });
  }
  
  private applyTemplate(text: string, tables: Table[], template: ExtractionTemplate): ExtractedData {
    const records: ExtractedRecord[] = [];
    
    // Template defines how to find and extract data
    for (const rule of template.rules) {
      switch (rule.type) {
        case 'table':
          // Find table by header pattern
          const table = tables.find(t => 
            t.headers.some(h => rule.headerPattern.test(h))
          );
          if (table) {
            records.push(...this.extractFromTable(table, rule));
          }
          break;
          
        case 'regex':
          // Extract using regex patterns
          const matches = text.matchAll(rule.pattern);
          for (const match of matches) {
            records.push(this.extractFromRegex(match, rule));
          }
          break;
          
        case 'section':
          // Find section by header, extract until next header
          const section = this.findSection(text, rule.startPattern, rule.endPattern);
          if (section) {
            records.push(...this.extractFromSection(section, rule));
          }
          break;
      }
    }
    
    return { records, confidence: this.calculateConfidence(records, template) };
  }
}
```

#### Layer 2: Template-Based Extraction

Templates define how to extract data from specific document formats:

```yaml
# apps/discovery/src/config/templates/budget-template-standard.yaml

name: "Standard Municipal Budget PDF"
description: "Common format for city budget documents"
document_type: pdf
confidence_threshold: 0.8

# Patterns to identify this template applies
identification:
  title_patterns:
    - "Annual Budget"
    - "Adopted Budget"
    - "Fiscal Year \\d{4}"
  required_sections:
    - "Revenue"
    - "Expenditure"

rules:
  - name: fiscal_year
    type: regex
    pattern: "Fiscal Year (\\d{4})(?:-(\\d{2,4}))?"
    output:
      fiscal_year: "$1"
      
  - name: total_budget
    type: regex
    pattern: "Total Budget[:\\s]+\\$?([\\d,]+)"
    output:
      total_amount: "$1"
      amount_type: currency
      
  - name: revenue_table
    type: table
    headerPattern: "^(Source|Revenue|Category)"
    columns:
      - name: category
        index: 0
      - name: amount
        index: 1
        type: currency
      - name: prior_year
        index: 2
        type: currency
        optional: true
    output:
      record_type: budget_line_item
      amount_type: revenue
      
  - name: expenditure_table  
    type: table
    headerPattern: "^(Department|Expenditure|Program)"
    columns:
      - name: department
        index: 0
      - name: category
        index: 1
      - name: amount
        index: 2
        type: currency
    output:
      record_type: budget_line_item
      amount_type: expenditure
```

#### Layer 3: AI-Assisted Template Generation (One-Time Per Format)

When encountering a new document format, use LLM to generate a template:

```typescript
// apps/discovery/src/template-generator.ts

import Anthropic from '@anthropic-ai/sdk';

export class TemplateGenerator {
  private client: Anthropic;
  
  async generateTemplate(
    documentText: string, 
    documentType: 'budget' | 'contract' | 'contribution'
  ): Promise<ExtractionTemplate> {
    
    // Send sample to LLM (one-time cost per new format)
    const response = await this.client.messages.create({
      model: 'claude-3-haiku-20240307',  // Cheap model for structure detection
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: `Analyze this ${documentType} document and generate extraction rules.

Document text (first 5000 chars):
${documentText.substring(0, 5000)}

Generate a YAML template with:
1. Patterns to identify this document type
2. Regex rules for key fields (fiscal year, total amounts)
3. Table detection rules (column headers, data types)
4. Section patterns

Output YAML only, no explanation.`
      }]
    });
    
    // Parse and validate the generated template
    const template = yaml.parse(response.content[0].text);
    
    // Test template against document
    const testResult = await this.testTemplate(documentText, template);
    
    if (testResult.confidence < 0.7) {
      // Flag for human review
      await this.flagForReview(template, documentText, testResult);
    }
    
    return template;
  }
  
  // Cost estimate: ~$0.01-0.05 per document (one-time)
}
```

#### Layer 4: OCR for Scanned Documents

```typescript
// apps/fetcher/src/extractors/ocr.extractor.ts

import Tesseract from 'tesseract.js';
import { fromPath } from 'pdf2pic';

export class OCRExtractor {
  
  async extractFromScannedPDF(buffer: Buffer): Promise<string> {
    // Convert PDF pages to images
    const converter = fromPath(buffer, {
      density: 300,
      format: 'png'
    });
    
    const pages = await converter.bulk(-1);  // All pages
    
    // OCR each page
    const texts: string[] = [];
    
    for (const page of pages) {
      const result = await Tesseract.recognize(page.path, 'eng', {
        logger: m => console.log(m)
      });
      texts.push(result.data.text);
    }
    
    return texts.join('\n\n--- PAGE BREAK ---\n\n');
  }
}
```

### Document Processing Pipeline

```
┌─────────────────────────────────────────────────────────────────┐
│                 DOCUMENT PROCESSING PIPELINE                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. FETCH DOCUMENT                                              │
│     ↓                                                           │
│  2. CLASSIFY FORMAT                                             │
│     ├─ HTML → HTML Extractor                                    │
│     ├─ JSON → JSON Extractor                                    │
│     ├─ CSV/Excel → Tabular Extractor                            │
│     └─ PDF → PDF Pipeline ↓                                     │
│                                                                  │
│  3. PDF PIPELINE                                                │
│     ↓                                                           │
│     ├─ Is text-based? ──YES──→ Extract text                     │
│     │                          ↓                                │
│     │                    Has known template? ──YES──→ Apply     │
│     │                          ↓ NO                             │
│     │                    Generate template (LLM) ←──────────┐   │
│     │                          ↓                            │   │
│     │                    Human review? ──YES──→ Review ─────┘   │
│     │                          ↓ NO                             │
│     │                    Save template                          │
│     │                          ↓                                │
│     │                    Extract with template                  │
│     │                                                           │
│     └─ Is scanned? ──YES──→ OCR                                │
│                              ↓                                  │
│                         (Same as text-based)                    │
│                                                                  │
│  4. VALIDATE EXTRACTION                                         │
│     ├─ Check required fields present                            │
│     ├─ Validate data types (amounts are numbers)                │
│     ├─ Cross-reference totals                                   │
│     └─ Flag low-confidence extractions                          │
│                                                                  │
│  5. STORE WITH PROVENANCE                                       │
│     ├─ raw_documents: original PDF                              │
│     ├─ extracted_records: parsed data + confidence              │
│     └─ Link to template used                                    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Cost Analysis

| Scenario | Cost |
|----------|------|
| **Text-based PDF with existing template** | $0 |
| **New document format (LLM template generation)** | $0.01-0.05 per document type |
| **Scanned PDF with OCR (Tesseract)** | $0 (self-hosted) |
| **Scanned PDF with OCR (AWS Textract)** | $1.50 per 1000 pages |
| **Full RAG query** | $0.10-0.50 per query |

**Estimated total for Florida MVP:**
- 500 cities × average 3 document types = 1,500 template generations
- 1,500 × $0.03 = **$45 one-time cost**
- Ongoing extraction = **$0** (templates are reused)

### Database Schema Addition

```sql
-- Document templates
CREATE TABLE extraction_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Template identification
    name VARCHAR(255) NOT NULL,
    document_type VARCHAR(50) NOT NULL,  -- 'budget', 'contract', 'contribution'
    
    -- The template definition
    template_yaml TEXT NOT NULL,
    
    -- How it was created
    created_method VARCHAR(50),  -- 'manual', 'llm_generated', 'derived'
    base_template_id UUID REFERENCES extraction_templates(id),
    
    -- Quality metrics
    times_used INTEGER DEFAULT 0,
    success_rate DECIMAL(3,2),
    avg_confidence DECIMAL(3,2),
    
    -- Review status
    review_status VARCHAR(20) DEFAULT 'pending',  -- 'pending', 'approved', 'rejected'
    reviewed_by VARCHAR(255),
    reviewed_at TIMESTAMPTZ,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Link sources to templates
ALTER TABLE data_sources ADD COLUMN extraction_template_id UUID REFERENCES extraction_templates(id);

-- Track template usage per extraction
ALTER TABLE extracted_records ADD COLUMN template_id UUID REFERENCES extraction_templates(id);
ALTER TABLE extracted_records ADD COLUMN template_version INTEGER;
```
```

---

## Appendix B: Next Steps & Continuation Guide

### Current Status

The architecture plan is **complete**. All major decisions have been made:
- Technology stack finalized
- Database schema designed
- Crawler strategy defined
- Entity resolution approach chosen
- Anomaly detection rules outlined
- PDF/format handling strategy documented

### What To Do Next

When ready to implement, follow this order:

#### Step 1: Scaffold the Project

Create the monorepo structure:

```bash
# Initialize project
mkdir civitas-records && cd civitas-records
pnpm init
pnpm add -D turbo typescript @types/node prettier

# Create workspace structure
mkdir -p apps/{fetcher,discovery,storage}/src
mkdir -p packages/{types,config,utils}/src
mkdir -p sources/templates
```

Create these configuration files:
- `pnpm-workspace.yaml` - Define workspace packages
- `turbo.json` - Define build pipeline
- `tsconfig.base.json` - Shared TypeScript config
- `.prettierrc` - Code formatting
- `.gitignore` - Ignore node_modules, dist, .env

#### Step 2: Docker Infrastructure

Create `docker-compose.yml` with:
- PostgreSQL 16 (port 5432)
- Redis 7 (port 6379)
- Optional: BullMQ dashboard (port 3000)

#### Step 3: Shared Packages

1. **@civitas/types** - All TypeScript interfaces (sources, records, entities, anomalies)
2. **@civitas/config** - Environment loading, YAML parser, validation
3. **@civitas/utils** - Common utilities (logging, hashing, date formatting)

#### Step 4: Database Setup

1. Initialize Drizzle ORM in `@civitas/storage`
2. Create schema from this document's SQL definitions
3. Run initial migration
4. Create seed data for testing

#### Step 5: Fetcher MVP

Build in this order:
1. BullMQ job queue setup
2. Base crawler class
3. HTTP crawler (simple fetch)
4. Browser crawler (Playwright)
5. HTML extractor (Cheerio)
6. PDF extractor (pdf-parse + Tabula)

#### Step 6: First Data Source

Create your first source config (start with Florida Division of Elections - it's a clean JSON API):

```yaml
# sources/florida/state/elections.yaml
source_id: fl-elections
name: "Florida Division of Elections"
state: FL
level: state
category: elections
# ... full config
```

### Key Context for Future Sessions

| Topic | Decision |
|-------|----------|
| **Language** | TypeScript/Node.js 20 |
| **Database** | PostgreSQL 16 + JSONB |
| **Queue** | Redis + BullMQ |
| **Browser automation** | Playwright |
| **Monorepo** | Turborepo + pnpm |
| **Deployment** | Docker Compose (local), DigitalOcean (cloud) |
| **MVP scope** | Florida only, all 5 data categories |
| **Config approach** | YAML files, not UI |
| **PDF strategy** | Templates + one-time LLM generation |

### Questions Answered

1. **How does the crawler fetch information?**  
   Via method-specific crawlers (HTTP, Browser, API) driven by YAML configuration.

2. **How do we handle heterogeneous PDF formats?**  
   Layered approach: deterministic extraction → templates → LLM-assisted template generation → OCR fallback. Cost: ~$45 for Florida MVP.

3. **How do we track data provenance?**  
   Full chain: `normalized_* → extracted_records → raw_documents → crawl_jobs → data_sources`

4. **How do we detect anomalies?**  
   Rule-based detection with configurable patterns (donor-contractor match, contract-after-donation timing, etc.)

### Open Questions (For Future)

- UI framework choice (when we build the dashboard)
- Authentication approach (if needed)
- API design (REST vs GraphQL vs tRPC)
- Hosting specifics on DigitalOcean (App Platform vs Droplets)
- Alerting/notification system for anomalies

---

*Document last updated: January 2026*
