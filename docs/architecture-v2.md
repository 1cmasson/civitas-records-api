# Civitas Records - V2 Architecture Plan

> **Tagline:** "The civic record."  
> **One-liner:** "Public records for public interest."  
> **Twitter bio:** "Tracking money in local politics. Campaign donors, city contracts, budget anomalies. Open data for informed voters."

*Civitas* is Latin for "the citizen body" — the community of people who make up a city. We track public records — campaign donations, contracts, budgets — so citizens can see how their government actually works.

---

## V2 Evolution: From Crawlers to Collaborative Research

### The Problem with V1

The V1 architecture assumed civic data could be fetched deterministically:
- YAML configurations defining CSS selectors, form fields, pagination rules
- Generic crawlers interpreting these configs
- Automated pipelines from fetch → extract → normalize

**Reality check:** Civic data sources are:
- Highly variable (every city is different)
- Frequently broken or restructured
- Often require human judgment to navigate
- Sometimes behind CAPTCHAs, login walls, or complex workflows
- In formats that resist automation (scanned PDFs, inconsistent tables)

### The V2 Paradigm: Bounty-Based Research

Instead of pretending we can automate everything, V2 embraces **human-AI collaboration**:

1. **Schema Bounties** — The system knows what data it needs and posts bounties
2. **Research CLI** — Contributors use an AI-powered terminal tool (like Claude Code) to research
3. **Grounded Evidence** — All contributions include source URLs, screenshots, document excerpts
4. **Human Validation** — Data is reviewed before being committed to the database

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         V1 vs V2 COMPARISON                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  V1: Automated Crawling                V2: Bounty-Based Research            │
│  ─────────────────────                 ─────────────────────────             │
│                                                                              │
│  YAML Config                           Schema Bounty                         │
│      ↓                                     ↓                                 │
│  Generic Crawler                       Research CLI (human + AI)             │
│      ↓                                     ↓                                 │
│  Extract by Selectors                  Browse, Click, Navigate (computer use)│
│      ↓                                     ↓                                 │
│  Normalize                             Contribution Document + Evidence      │
│      ↓                                     ↓                                 │
│  Store                                 Human Review → Store                  │
│                                                                              │
│  Problems:                             Benefits:                             │
│  • Configs break constantly            • Adapts to any source format         │
│  • Can't handle complex sites          • Human judgment where needed         │
│  • No validation of correctness        • Full provenance with evidence       │
│  • Maintenance nightmare               • Community-driven, scalable          │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Table of Contents

1. [Overview](#overview)
2. [Technology Stack](#technology-stack)
3. [Project Structure](#project-structure)
4. [Schema Bounty System](#schema-bounty-system)
5. [Contribution Document Format](#contribution-document-format)
6. [Research CLI](#research-cli)
7. [Chat UI Integrations](#chat-ui-integrations) *(Claude MCP, ChatGPT Actions, Gemini)*
8. [Multi-Agent Research System](#multi-agent-research-system)
9. [Contributor & Reputation Model](#contributor--reputation-model)
10. [Database Schema](#database-schema) *(unchanged from V1)*
11. [Entity Resolution](#entity-resolution) *(unchanged from V1)*
12. [Anomaly Detection](#anomaly-detection) *(unchanged from V1)*
13. [Docker Configuration](#docker-configuration)
14. [Data Flow](#data-flow)
15. [Implementation Timeline](#implementation-timeline)

---

## Overview

### Goals

- Fetch public information about city budgets, campaign donors, contracts, and personnel
- Support any geographic region (state-agnostic design)
- Track full provenance of all data (where it came from, with evidence)
- Resolve entities across sources (same person/org appearing differently)
- Detect anomalies indicating potential corruption
- **NEW: Enable community contribution via bounty-based research**
- **NEW: Provide AI-assisted research tools (computer use)**
- **NEW: Human validation before data is committed**

### MVP Scope

- Start with one state (Florida) to prove the concept
- All 5 data categories: Elections, Budget, Contracts, Meetings, Personnel
- Research CLI for contributors to claim bounties and submit data
- Bounty board website for discovering research tasks

---

## Technology Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| **Language** | TypeScript (Node.js 20) | Your expertise, excellent async I/O |
| **Database** | PostgreSQL 16 + JSONB | Relational queries for connections, flexible schema for raw data |
| **Queue** | Redis 7 + BullMQ | Job queues for async processing |
| **Research Agent** | Anthropic Claude (computer use) | AI-powered browsing, form filling, navigation |
| **CLI Framework** | Ink (React for CLI) | Rich terminal UIs, interactive prompts |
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
│   ├── research-cli/                 # RESEARCH CLI (the product)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts              # CLI entry point
│   │       ├── commands/             # CLI commands
│   │       │   ├── research.ts       # `civitas research <bounty-id>`
│   │       │   ├── bounties.ts       # `civitas bounties list`
│   │       │   ├── submit.ts         # `civitas submit`
│   │       │   ├── status.ts         # `civitas status`
│   │       │   └── auth.ts           # `civitas login/logout`
│   │       ├── agent/                # Research agent orchestration
│   │       │   ├── orchestrator.ts   # Multi-step research flow
│   │       │   ├── browser.ts        # Computer use browser control
│   │       │   ├── reporter.ts       # Live progress reporting
│   │       │   └── evidence.ts       # Screenshot/document capture
│   │       ├── ui/                   # Terminal UI components (Ink)
│   │       │   ├── progress.tsx      # Progress display
│   │       │   ├── bounty-card.tsx   # Bounty details
│   │       │   └── evidence-list.tsx # Evidence preview
│   │       └── utils/
│   │           ├── api-client.ts     # Bounty service client
│   │           └── config.ts         # Local config management
│   │
│   ├── bounty-service/               # BOUNTY MANAGEMENT SERVICE
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts              # Service entry point
│   │       ├── api/                  # REST API
│   │       │   ├── routes/
│   │       │   │   ├── bounties.ts   # CRUD for bounties
│   │       │   │   ├── contributions.ts # Submission handling
│   │       │   │   ├── contributors.ts  # User management
│   │       │   │   └── reviews.ts    # Review queue
│   │       │   └── server.ts
│   │       ├── services/
│   │       │   ├── bounty.service.ts
│   │       │   ├── contribution.service.ts
│   │       │   ├── reputation.service.ts
│   │       │   └── review.service.ts
│   │       ├── generators/           # Bounty generation
│   │       │   ├── gap-analyzer.ts   # Find data gaps
│   │       │   └── bounty-creator.ts # Create bounty specs
│   │       └── schemas/              # Bounty schema definitions
│   │           ├── contribution.schema.ts
│   │           ├── contract.schema.ts
│   │           ├── budget.schema.ts
│   │           └── employment.schema.ts
│   │
│   └── storage/                      # DATA STORAGE SERVICE (unchanged)
│       ├── Dockerfile
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── db/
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
│           │       ├── anomalies.ts
│           │       ├── bounties.ts          # NEW
│           │       └── contributor_submissions.ts  # NEW
│           ├── repositories/
│           │   └── ...
│           ├── services/
│           │   ├── ingestion.service.ts
│           │   └── provenance.service.ts
│           └── api/
│               └── ...
│
├── packages/                         # SHARED PACKAGES
│   │
│   ├── types/                        # Shared TypeScript types
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── regions.ts
│   │       ├── sources.ts
│   │       ├── entities/
│   │       ├── bounties.ts           # NEW: Bounty types
│   │       ├── contributions.ts      # NEW: Contribution document types
│   │       └── evidence.ts           # NEW: Evidence types
│   │
│   ├── research-agent/               # NEW: Multi-agent research
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── agent.ts              # Base agent interface
│   │       ├── browser-agent.ts      # Computer use browser control
│   │       ├── document-agent.ts     # PDF/document extraction
│   │       ├── search-agent.ts       # Web search capabilities
│   │       └── orchestrator.ts       # Multi-agent coordination
│   │
│   ├── config/                       # Shared configuration
│   │   └── ...
│   │
│   ├── db/                           # Database client (shared)
│   │   └── ...
│   │
│   ├── queue/                        # Queue utilities (shared)
│   │   └── ...
│   │
│   ├── entity-resolution/            # Entity resolution (unchanged)
│   │   └── ...
│   │
│   ├── anomaly-detection/            # Anomaly detection (unchanged)
│   │   └── ...
│   │
│   └── utils/                        # Common utilities
│       └── ...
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
│       └── generate-bounties.ts      # NEW
│
└── docs/
    ├── architecture.md               # V1 (preserved)
    ├── architecture-v2.md            # V2 (this document)
    ├── research-cli-guide.md         # NEW
    ├── bounty-format.md              # NEW
    ├── entity-resolution.md
    └── anomaly-detection.md
```

### What Changed from V1

| V1 Component | V2 Replacement | Reason |
|--------------|----------------|--------|
| `apps/fetcher/` | `apps/research-cli/` | Human+AI research replaces automated crawling |
| `apps/discovery/` | `apps/bounty-service/` | Bounty management replaces source config discovery |
| `crawlers/` | `packages/research-agent/` | Computer use agents replace deterministic crawlers |
| YAML source configs | Schema bounties | Dynamic task definitions replace static configs |

### What Stays the Same

- `apps/storage/` — Database and data layer unchanged
- `packages/entity-resolution/` — Entity matching logic unchanged
- `packages/anomaly-detection/` — Anomaly rules unchanged
- All database schema — Data model unchanged
- Docker infrastructure — Same local dev setup

---

## Schema Bounty System

A **Schema Bounty** defines what data is needed and how it should be structured.

### Bounty Lifecycle

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           BOUNTY LIFECYCLE                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  1. CREATED                                                                  │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ System detects data gap:                                              │  │
│  │   • "No campaign contributions for Miami 2024 election"               │  │
│  │   • "Budget data missing for Tampa FY2025"                            │  │
│  │                                                                       │  │
│  │ Creates bounty with:                                                  │  │
│  │   • Schema (what fields are needed)                                   │  │
│  │   • Region scope                                                      │  │
│  │   • Data category                                                     │  │
│  │   • Karma reward                                                      │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  2. AVAILABLE (on bounty board)                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Bounty visible on website and via CLI:                                │  │
│  │   $ civitas bounties list --region florida --category elections       │  │
│  │                                                                       │  │
│  │   ID          Region      Category    Karma   Status                  │  │
│  │   bounty-123  Miami, FL   elections   100     available               │  │
│  │   bounty-456  Tampa, FL   budget      150     available               │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  3. CLAIMED                                                                  │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Contributor claims bounty:                                            │  │
│  │   $ civitas research bounty-123                                       │  │
│  │                                                                       │  │
│  │ Bounty locked to contributor for 24 hours                             │  │
│  │ (prevents duplicate work)                                             │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  4. IN PROGRESS                                                              │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Research agent assists contributor:                                   │  │
│  │   • Browses government websites                                       │  │
│  │   • Fills search forms                                                │  │
│  │   • Extracts data                                                     │  │
│  │   • Captures evidence (screenshots, URLs)                             │  │
│  │                                                                       │  │
│  │ Contributor can guide, correct, and validate                          │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  5. SUBMITTED                                                                │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Contributor submits contribution document:                            │  │
│  │   $ civitas submit                                                    │  │
│  │                                                                       │  │
│  │ Document includes:                                                    │  │
│  │   • Schema-compliant data                                             │  │
│  │   • Grounded evidence for each data point                             │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  6. IN REVIEW                                                                │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Validation process:                                                   │  │
│  │   • Automated schema validation                                       │  │
│  │   • Evidence verification (URLs accessible, screenshots match)        │  │
│  │   • Human review (for new/untrusted contributors)                     │  │
│  │                                                                       │  │
│  │ Trusted contributors: auto-approved if automated checks pass          │  │
│  │ New contributors: queued for human review                             │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  7. COMPLETED                                                                │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ On approval:                                                          │  │
│  │   • Data committed to database                                        │  │
│  │   • Evidence stored (screenshots, documents)                          │  │
│  │   • Contributor receives karma                                        │  │
│  │   • Bounty marked complete                                            │  │
│  │                                                                       │  │
│  │ On rejection:                                                         │  │
│  │   • Feedback provided to contributor                                  │  │
│  │   • Bounty returns to available (or stays claimed for resubmission)   │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Bounty Definition Format

```typescript
// packages/types/src/bounties.ts

export interface SchemaBounty {
  id: string;
  
  // What data is needed
  title: string;
  description: string;
  dataCategory: 'elections' | 'budget' | 'contracts' | 'meetings' | 'personnel';
  
  // Geographic scope
  region: {
    id: string;
    name: string;
    type: 'city' | 'county' | 'state';
  };
  
  // Output schema
  outputSchema: {
    type: string;  // e.g., 'Contribution', 'Contract', 'BudgetLineItem'
    fields: SchemaField[];
    minimumRecords?: number;
  };
  
  // Research hints
  hints?: {
    likelyUrls?: string[];
    knownPlatform?: string;  // e.g., 'civicplus', 'granicus'
    searchTerms?: string[];
  };
  
  // Reward
  karmaReward: number;
  
  // Status
  status: 'available' | 'claimed' | 'in_progress' | 'submitted' | 'in_review' | 'completed' | 'rejected';
  claimedBy?: string;
  claimedAt?: Date;
  expiresAt?: Date;  // Claim expiration
  
  // Metadata
  createdAt: Date;
  createdBy: 'system' | string;  // System-generated or human-requested
  priority: 'low' | 'medium' | 'high' | 'critical';
  
  // Access tier required
  requiredTier: 'anyone' | 'trusted' | 'verified';
}

export interface SchemaField {
  name: string;
  type: 'string' | 'number' | 'date' | 'currency' | 'url' | 'boolean';
  required: boolean;
  description?: string;
  format?: string;  // e.g., 'YYYY-MM-DD' for dates
  example?: any;
}
```

### Example Bounty

```yaml
# Example: Campaign Contributions Bounty

id: bounty-miami-2024-contributions
title: "Miami City Council 2024 Campaign Contributions"
description: |
  Collect all campaign contributions for candidates running for 
  Miami City Council in the 2024 election cycle.
  
  The Florida Division of Elections maintains campaign finance records
  at https://dos.elections.myflorida.com/campaign-finance/

dataCategory: elections

region:
  id: region-miami-fl
  name: "Miami, FL"
  type: city

outputSchema:
  type: Contribution
  minimumRecords: 10
  fields:
    - name: candidate_name
      type: string
      required: true
      description: "Full name of the candidate"
      example: "John Smith"
      
    - name: donor_name
      type: string
      required: true
      description: "Name of the contributor (individual or organization)"
      example: "Jane Doe" or "ABC Corporation"
      
    - name: amount
      type: currency
      required: true
      description: "Contribution amount in USD"
      example: 500.00
      
    - name: contribution_date
      type: date
      required: true
      format: "YYYY-MM-DD"
      description: "Date the contribution was made"
      example: "2024-03-15"
      
    - name: donor_address
      type: string
      required: false
      description: "Address of the contributor"
      
    - name: donor_occupation
      type: string
      required: false
      description: "Occupation of the contributor (if individual)"
      
    - name: donor_employer
      type: string
      required: false
      description: "Employer of the contributor (if individual)"
      
    - name: contribution_type
      type: string
      required: false
      description: "Type of contribution"
      example: "monetary" | "in_kind"

hints:
  likelyUrls:
    - "https://dos.elections.myflorida.com/campaign-finance/"
    - "https://www.miamigov.com/elections"
  searchTerms:
    - "Miami City Council campaign finance"
    - "Miami 2024 election contributions"

karmaReward: 100
status: available
priority: medium
requiredTier: anyone

createdAt: "2024-01-15T00:00:00Z"
createdBy: system
```

---

## Contribution Document Format

When a contributor submits research, they provide a **Contribution Document** that includes both the data and the evidence supporting it.

### Structure

```typescript
// packages/types/src/contributions.ts

export interface ContributionDocument {
  // Metadata
  id: string;
  bountyId: string;
  contributorId: string;
  submittedAt: Date;
  
  // The data (schema-compliant)
  schemaType: string;  // Must match bounty's outputSchema.type
  records: Record<string, any>[];
  
  // Evidence for the data
  evidence: Evidence[];
  
  // Research notes
  notes?: string;
  
  // Processing status
  status: 'draft' | 'submitted' | 'in_review' | 'approved' | 'rejected';
  reviewNotes?: string;
}

export interface Evidence {
  id: string;
  type: 'screenshot' | 'document' | 'url' | 'api_response';
  
  // Source information
  sourceUrl: string;
  capturedAt: Date;
  
  // Content
  content?: {
    // For screenshots
    imageBase64?: string;
    imagePath?: string;  // Path to stored image
    
    // For documents
    documentPath?: string;
    pageNumber?: number;
    excerpt?: string;
    
    // For API responses
    responseJson?: any;
  };
  
  // Which records this evidence supports
  supportsRecords: number[];  // Indices into records array
  
  // Verification
  urlAccessible?: boolean;
  verifiedAt?: Date;
}
```

### Example Contribution Document

```yaml
# Example submission for bounty-miami-2024-contributions

id: contrib-abc123
bountyId: bounty-miami-2024-contributions
contributorId: user-xyz789
submittedAt: "2024-02-05T10:30:00Z"

schemaType: Contribution

records:
  - candidate_name: "Maria Garcia"
    donor_name: "ABC Construction LLC"
    amount: 5000.00
    contribution_date: "2024-01-20"
    donor_address: "123 Main St, Miami, FL 33101"
    contribution_type: "monetary"
    
  - candidate_name: "Maria Garcia"
    donor_name: "John Smith"
    amount: 250.00
    contribution_date: "2024-01-22"
    donor_address: "456 Oak Ave, Miami, FL 33102"
    donor_occupation: "Attorney"
    donor_employer: "Smith & Associates"
    contribution_type: "monetary"
    
  - candidate_name: "Robert Johnson"
    donor_name: "Miami Restaurant Group Inc"
    amount: 1000.00
    contribution_date: "2024-02-01"
    contribution_type: "monetary"

evidence:
  - id: ev-001
    type: screenshot
    sourceUrl: "https://dos.elections.myflorida.com/campaign-finance/search?candidate=garcia"
    capturedAt: "2024-02-05T10:15:00Z"
    content:
      imagePath: "evidence/ev-001.png"
    supportsRecords: [0, 1]
    urlAccessible: true
    verifiedAt: "2024-02-05T10:16:00Z"
    
  - id: ev-002
    type: screenshot
    sourceUrl: "https://dos.elections.myflorida.com/campaign-finance/search?candidate=johnson"
    capturedAt: "2024-02-05T10:20:00Z"
    content:
      imagePath: "evidence/ev-002.png"
    supportsRecords: [2]
    urlAccessible: true
    verifiedAt: "2024-02-05T10:21:00Z"
    
  - id: ev-003
    type: document
    sourceUrl: "https://dos.elections.myflorida.com/reports/garcia-2024-q1.pdf"
    capturedAt: "2024-02-05T10:25:00Z"
    content:
      documentPath: "evidence/garcia-2024-q1.pdf"
      pageNumber: 3
      excerpt: "ABC Construction LLC... $5,000... January 20, 2024"
    supportsRecords: [0]

notes: |
  Found all contributions through the Florida Division of Elections portal.
  Maria Garcia had the most contributions. Robert Johnson's records were 
  on page 2 of search results.

status: submitted
```

---

## Research CLI

The Research CLI is a terminal application (like Claude Code or Opencode) that contributors use to claim bounties and conduct research.

### Commands

```bash
# Authentication
civitas login                    # Authenticate with the platform
civitas logout                   # Log out
civitas whoami                   # Show current user and reputation

# Browse bounties
civitas bounties list            # List available bounties
civitas bounties list --region florida --category elections
civitas bounties show bounty-123 # Show bounty details

# Research
civitas research bounty-123      # Claim and start researching a bounty
civitas research --continue      # Resume current research session

# Submission
civitas submit                   # Submit current research
civitas status                   # Check submission status

# Evidence management
civitas evidence add <url>       # Capture evidence from URL
civitas evidence list            # List captured evidence
civitas evidence preview         # Preview contribution document
```

### Research Session Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         RESEARCH SESSION FLOW                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  $ civitas research bounty-123                                              │
│                                                                              │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ 📋 BOUNTY: Miami City Council 2024 Campaign Contributions             │  │
│  │                                                                       │  │
│  │ Region: Miami, FL                                                     │  │
│  │ Category: Elections                                                   │  │
│  │ Karma: 100                                                            │  │
│  │                                                                       │  │
│  │ Required fields:                                                      │  │
│  │   • candidate_name (string, required)                                 │  │
│  │   • donor_name (string, required)                                     │  │
│  │   • amount (currency, required)                                       │  │
│  │   • contribution_date (date, required)                                │  │
│  │   • donor_address (string, optional)                                  │  │
│  │   • donor_occupation (string, optional)                               │  │
│  │   • donor_employer (string, optional)                                 │  │
│  │                                                                       │  │
│  │ Hints:                                                                │  │
│  │   • Try: https://dos.elections.myflorida.com/campaign-finance/        │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
│  Claiming bounty... ✓                                                       │
│  Starting research agent...                                                 │
│                                                                              │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ 🤖 RESEARCH AGENT                                                     │  │
│  │                                                                       │  │
│  │ > Navigating to Florida Division of Elections...                      │  │
│  │   ✓ Page loaded: dos.elections.myflorida.com/campaign-finance/        │  │
│  │                                                                       │  │
│  │ > Looking for search form...                                          │  │
│  │   ✓ Found candidate search form                                       │  │
│  │                                                                       │  │
│  │ > Searching for "Miami City Council" candidates...                    │  │
│  │   ✓ Found 12 candidates                                               │  │
│  │                                                                       │  │
│  │ > Extracting contributions for Maria Garcia...                        │  │
│  │   📸 Capturing screenshot as evidence                                 │  │
│  │   ✓ Found 45 contributions totaling $127,500                         │  │
│  │                                                                       │  │
│  │ > Extracting contributions for Robert Johnson...                      │  │
│  │   📸 Capturing screenshot as evidence                                 │  │
│  │   ✓ Found 23 contributions totaling $45,200                          │  │
│  │                                                                       │  │
│  │ ─────────────────────────────────────────────────────────────────────│  │
│  │                                                                       │  │
│  │ Progress: 68 records extracted | 5 screenshots captured              │  │
│  │                                                                       │  │
│  │ [p] Preview data  [e] View evidence  [c] Continue  [s] Submit        │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Interactive Controls

During research, the contributor can:

| Key | Action |
|-----|--------|
| `p` | Preview extracted data in a table |
| `e` | View captured evidence (screenshots, documents) |
| `c` | Continue to next candidate/page |
| `s` | Submit current research |
| `r` | Retry last action |
| `m` | Manually add/edit a record |
| `d` | Delete a record |
| `?` | Show help |
| `q` | Quit (saves draft) |

### Implementation

```typescript
// apps/research-cli/src/commands/research.ts

import { Command } from 'commander';
import { render } from 'ink';
import { ResearchSession } from '../ui/research-session';
import { Orchestrator } from '../agent/orchestrator';
import { BountyClient } from '../utils/api-client';

export const researchCommand = new Command('research')
  .description('Start researching a bounty')
  .argument('<bounty-id>', 'The bounty ID to research')
  .action(async (bountyId: string) => {
    const client = new BountyClient();
    
    // Fetch bounty details
    const bounty = await client.getBounty(bountyId);
    
    if (!bounty) {
      console.error(`Bounty ${bountyId} not found`);
      process.exit(1);
    }
    
    // Claim the bounty
    await client.claimBounty(bountyId);
    
    // Initialize the research agent
    const orchestrator = new Orchestrator({
      bounty,
      onProgress: (message) => {
        // Will be rendered by Ink UI
      },
      onEvidence: (evidence) => {
        // Store evidence
      },
      onRecordExtracted: (record) => {
        // Add to contribution document
      }
    });
    
    // Render the interactive UI
    render(
      <ResearchSession 
        bounty={bounty}
        orchestrator={orchestrator}
      />
    );
  });
```

---

## Chat UI Integrations

Not everyone wants a CLI. Contributors can also use familiar AI chat interfaces (Claude, ChatGPT, Gemini) with Civitas integrations that call the same Bounty Service API.

### Integration Options

| Platform | Integration Method | Complexity | Best For |
|----------|-------------------|------------|----------|
| **ChatGPT** | Custom GPT with Actions | Low | General public, zero setup |
| **Claude** | Claude Projects + API calling | Low | Researchers who prefer Claude |
| **Gemini** | Function Calling | Medium | Google ecosystem users |

All integrations call the same **Bounty Service API**, so submissions are identical regardless of interface.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                     CONTRIBUTOR INTERFACE OPTIONS                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐     │
│  │  Research   │   │   Claude    │   │   ChatGPT   │   │   Gemini    │     │
│  │    CLI      │   │  Projects   │   │ Custom GPT  │   │ Functions   │     │
│  └──────┬──────┘   └──────┬──────┘   └──────┬──────┘   └──────┬──────┘     │
│         │                 │                 │                 │             │
│         └─────────────────┴─────────────────┴─────────────────┘             │
│                                    │                                         │
│                                    ▼                                         │
│                    ┌───────────────────────────────┐                        │
│                    │      Bounty Service API       │                        │
│                    │  (same endpoints for all)     │                        │
│                    └───────────────────────────────┘                        │
│                                    │                                         │
│                                    ▼                                         │
│                    ┌───────────────────────────────┐                        │
│                    │   Contribution Document       │                        │
│                    │   (schema + evidence)         │                        │
│                    └───────────────────────────────┘                        │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Bounty Service API (OpenAPI)

The API that all integrations use:

```yaml
# openapi.yaml - Used by ChatGPT Actions, Claude, Gemini, CLI

openapi: 3.1.0
info:
  title: Civitas Bounty API
  version: 1.0.0
  description: API for civic data research bounties

servers:
  - url: https://api.civitasrecords.org/v1

paths:
  /bounties:
    get:
      operationId: listBounties
      summary: List available bounties
      parameters:
        - name: region
          in: query
          schema:
            type: string
          description: Filter by region (e.g., "florida", "miami")
        - name: category
          in: query
          schema:
            type: string
            enum: [elections, budget, contracts, meetings, personnel]
        - name: status
          in: query
          schema:
            type: string
            enum: [available, claimed]
            default: available
      responses:
        '200':
          description: List of bounties
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Bounty'

  /bounties/{bountyId}:
    get:
      operationId: getBounty
      summary: Get bounty details including required schema
      parameters:
        - name: bountyId
          in: path
          required: true
          schema:
            type: string
      responses:
        '200':
          description: Bounty details with output schema
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Bounty'

  /bounties/{bountyId}/claim:
    post:
      operationId: claimBounty
      summary: Claim a bounty (locks for 24 hours)
      parameters:
        - name: bountyId
          in: path
          required: true
          schema:
            type: string
      responses:
        '200':
          description: Bounty claimed successfully

  /bounties/{bountyId}/records:
    post:
      operationId: addRecord
      summary: Add a data record to contribution
      parameters:
        - name: bountyId
          in: path
          required: true
          schema:
            type: string
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              description: Record matching bounty's outputSchema
              additionalProperties: true
      responses:
        '200':
          description: Record added
          content:
            application/json:
              schema:
                type: object
                properties:
                  recordIndex:
                    type: integer
                  totalRecords:
                    type: integer

  /bounties/{bountyId}/evidence:
    post:
      operationId: addEvidence
      summary: Add evidence (URL, document reference) for records
      parameters:
        - name: bountyId
          in: path
          required: true
          schema:
            type: string
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/Evidence'
      responses:
        '200':
          description: Evidence added

  /bounties/{bountyId}/preview:
    get:
      operationId: previewContribution
      summary: Preview contribution document before submitting
      parameters:
        - name: bountyId
          in: path
          required: true
          schema:
            type: string
      responses:
        '200':
          description: Contribution preview
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/ContributionDocument'

  /bounties/{bountyId}/submit:
    post:
      operationId: submitContribution
      summary: Submit contribution for review
      parameters:
        - name: bountyId
          in: path
          required: true
          schema:
            type: string
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                notes:
                  type: string
                  description: Optional research notes
      responses:
        '200':
          description: Contribution submitted

components:
  schemas:
    Bounty:
      type: object
      properties:
        id:
          type: string
        title:
          type: string
        description:
          type: string
        dataCategory:
          type: string
          enum: [elections, budget, contracts, meetings, personnel]
        region:
          type: object
          properties:
            id:
              type: string
            name:
              type: string
            type:
              type: string
        outputSchema:
          type: object
          properties:
            type:
              type: string
            fields:
              type: array
              items:
                $ref: '#/components/schemas/SchemaField'
            minimumRecords:
              type: integer
        hints:
          type: object
          properties:
            likelyUrls:
              type: array
              items:
                type: string
            searchTerms:
              type: array
              items:
                type: string
        karmaReward:
          type: integer
        status:
          type: string
          enum: [available, claimed, in_progress, submitted, completed]
          
    SchemaField:
      type: object
      properties:
        name:
          type: string
        type:
          type: string
          enum: [string, number, date, currency, url, boolean]
        required:
          type: boolean
        description:
          type: string
        format:
          type: string
        example:
          type: string
          
    Evidence:
      type: object
      required:
        - type
        - sourceUrl
      properties:
        type:
          type: string
          enum: [url, document, excerpt]
        sourceUrl:
          type: string
        description:
          type: string
        pageNumber:
          type: integer
        excerpt:
          type: string
        supportsRecords:
          type: array
          items:
            type: integer
          description: Indices of records this evidence supports
          
    ContributionDocument:
      type: object
      properties:
        bountyId:
          type: string
        schemaType:
          type: string
        records:
          type: array
          items:
            type: object
        evidence:
          type: array
          items:
            $ref: '#/components/schemas/Evidence'
        status:
          type: string
```

### ChatGPT Custom GPT

Create a Custom GPT in ChatGPT that uses the above API as Actions.

#### GPT Instructions

```
You are a research assistant for Civitas Records, a platform tracking money 
in local politics. You help people contribute civic data (campaign contributions, 
government contracts, budgets) for public transparency.

Your workflow:
1. Help users find bounties matching their interests (use listBounties)
2. Show bounty details and explain what data is needed (use getBounty)
3. Claim the bounty when they're ready to start (use claimBounty)
4. Help format their findings to match the required schema (use addRecord)
5. Collect source URLs as evidence (use addEvidence)
6. Preview and submit when complete (use previewContribution, submitContribution)

Guidelines:
- Always explain what fields are required vs optional
- Always ask for source URLs - every record needs evidence
- Validate data types before adding (dates as YYYY-MM-DD, currency as numbers)
- Show progress (e.g., "3 records added, minimum is 10")
- Preview before submitting so they can review
```

#### Example ChatGPT Conversation

```
User: I want to help track campaign donations in Florida

GPT: Great! Let me find available bounties for Florida elections.

[Calling listBounties with region="florida", category="elections"]

I found 5 bounties for Florida election data:

1. **Miami City Council 2024 Contributions** (100 karma)
   Collect campaign contributions for Miami city council candidates
   
2. **Tampa Mayor 2024 Contributions** (120 karma)
   Campaign finance data for Tampa mayoral race
   
3. **Jacksonville Budget 2025** (80 karma)
   City budget line items for FY2025

Which interests you? Or would you like to filter by a specific city?

User: Let's do the Miami one

GPT: [Calling getBounty with bountyId="bounty-miami-2024-contributions"]

**Bounty: Miami City Council 2024 Contributions**

Here's what we need to collect:

Required fields:
✓ candidate_name (text) - Full name of candidate
✓ donor_name (text) - Name of contributor  
✓ amount (currency) - Contribution amount in USD
✓ contribution_date (date) - Format: YYYY-MM-DD

Optional fields:
○ donor_address - Contributor's address
○ donor_occupation - If individual
○ donor_employer - If individual

**Hint:** Florida Division of Elections has this data at:
https://dos.elections.myflorida.com/campaign-finance/

Minimum: 10 records | Reward: 100 karma

Ready to claim this bounty and start researching?

User: Yes, let's do it

GPT: [Calling claimBounty]

✓ Bounty claimed! You have 24 hours to submit.

Now, as you research, share what you find and I'll format it. For example:
- "Maria Garcia got $5000 from ABC Corp on Jan 20, 2024"
- Or paste a table/list and I'll extract the data

Don't forget to share the source URL so I can link it as evidence!

User: I found on the Florida elections site that Maria Garcia received 
$5,000 from ABC Construction LLC on January 20, 2024. The URL is 
https://dos.elections.myflorida.com/campaign-finance/contributions?id=12345

GPT: [Calling addRecord with record data]
[Calling addEvidence with URL]

✓ Record added:
| Field | Value |
|-------|-------|
| candidate_name | Maria Garcia |
| donor_name | ABC Construction LLC |
| amount | $5,000.00 |
| contribution_date | 2024-01-20 |

✓ Evidence: Florida Division of Elections URL linked

**Progress: 1/10 records** (minimum)

What else did you find?
```

### Claude Projects

For Claude, users can create a Project with custom instructions that guide the conversation. Claude doesn't have native "Actions" like ChatGPT, but can be instructed to format output that users manually submit, or use the API through a simple web form.

#### Claude Project Instructions

```
You are helping the user contribute to Civitas Records, a civic data 
transparency project. Guide them through researching public records.

When they want to contribute:
1. Ask what region/category interests them
2. Describe a bounty format (I'll provide available bounties)
3. Help them format data to match the required schema
4. Collect source URLs as evidence
5. Generate a contribution document they can submit

Output format for submission (JSON):
{
  "bountyId": "bounty-xxx",
  "records": [...],
  "evidence": [...],
  "notes": "..."
}
```

### Gemini Function Calling

For Gemini, define functions that map to the API:

```typescript
// Gemini function declarations
const civitasTools = {
  functionDeclarations: [
    {
      name: "listBounties",
      description: "List available civic data research bounties",
      parameters: {
        type: "object",
        properties: {
          region: { type: "string", description: "Filter by region" },
          category: { 
            type: "string", 
            enum: ["elections", "budget", "contracts", "meetings", "personnel"] 
          }
        }
      }
    },
    {
      name: "getBounty",
      description: "Get details of a specific bounty including required schema",
      parameters: {
        type: "object",
        properties: {
          bountyId: { type: "string" }
        },
        required: ["bountyId"]
      }
    },
    {
      name: "claimBounty",
      description: "Claim a bounty to start researching (24hr lock)",
      parameters: {
        type: "object",
        properties: {
          bountyId: { type: "string" }
        },
        required: ["bountyId"]
      }
    },
    {
      name: "addRecord",
      description: "Add a data record matching the bounty schema",
      parameters: {
        type: "object",
        properties: {
          bountyId: { type: "string" },
          record: { type: "object" }
        },
        required: ["bountyId", "record"]
      }
    },
    {
      name: "addEvidence",
      description: "Add source URL or document reference as evidence",
      parameters: {
        type: "object",
        properties: {
          bountyId: { type: "string" },
          evidence: {
            type: "object",
            properties: {
              type: { type: "string", enum: ["url", "document", "excerpt"] },
              sourceUrl: { type: "string" },
              description: { type: "string" }
            }
          }
        },
        required: ["bountyId", "evidence"]
      }
    },
    {
      name: "submitContribution",
      description: "Submit the contribution for review",
      parameters: {
        type: "object",
        properties: {
          bountyId: { type: "string" },
          notes: { type: "string" }
        },
        required: ["bountyId"]
      }
    }
  ]
};

// These functions call the Civitas Bounty Service API
```

### Interface Comparison

| Feature | CLI | ChatGPT GPT | Claude | Gemini |
|---------|-----|-------------|--------|--------|
| Browse bounties | ✓ | ✓ | Manual | ✓ |
| Claim bounties | ✓ | ✓ | Manual | ✓ |
| Add records | ✓ | ✓ | ✓ (format) | ✓ |
| Add evidence | ✓ | ✓ | ✓ (format) | ✓ |
| Submit | ✓ | ✓ | Manual | ✓ |
| Computer use (auto-browse) | ✓ | ✗ | ✗ | ✗ |
| Screenshot capture | ✓ | ✗ | ✗ | ✗ |
| Offline draft storage | ✓ | ✗ | ✗ | ✗ |
| No setup required | ✗ | ✓ | ✓ | ✗ |

### Recommended Interface by User Type

| User Type | Recommended | Why |
|-----------|-------------|-----|
| Developers | CLI | Full features, automation, computer use |
| Power researchers | CLI | Computer use for automated browsing |
| General public | ChatGPT GPT | Most accessible, zero setup |
| One-time contributors | ChatGPT GPT | Zero friction, familiar interface |
| Claude users | Claude Project | Guided conversation, format output |

---

## Multi-Agent Research System

The research agent uses **Claude's Computer Use API** to see and control a browser running in Docker. This gives the AI true visual understanding of web pages — it can see buttons, tables, forms, and interact just like a human would.

### Computer Use Architecture

Instead of building computer use UI from scratch, we fork and extend **[Accomplish](https://github.com/accomplish-ai/accomplish)** — an open-source desktop agent that already provides:

- ✅ Native desktop app (Electron-based, Windows/Mac/Linux)
- ✅ Multi-LLM support (Claude, OpenAI, Gemini, local models)
- ✅ Full desktop control (mouse, keyboard, screenshots)
- ✅ Action approval workflow (human-in-the-loop)
- ✅ Logging and transparency

```
┌─────────────────────────────────────────────────────────────────────────────┐
│               CIVITAS RESEARCH AGENT (Accomplish Fork)                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                      ACCOMPLISH UI (Electron)                          │ │
│  │                                                                        │ │
│  │  ┌──────────────────┐  ┌────────────────────────────────────────────┐ │ │
│  │  │  Bounty Panel    │  │          Live Browser View                 │ │ │
│  │  │                  │  │                                            │ │ │
│  │  │  ID: bounty-123  │  │  ┌────────────────────────────────────┐   │ │ │
│  │  │  Schema: Contrib │  │  │                                    │   │ │ │
│  │  │  Status: Active  │  │  │  [Florida Elections Portal]        │   │ │ │
│  │  │                  │  │  │                                    │   │ │ │
│  │  │  ─────────────── │  │  │  Campaign Finance Search           │   │ │ │
│  │  │  Progress:       │  │  │  ┌─────────────┐  ┌─────────┐     │   │ │ │
│  │  │  • Navigating... │  │  │  │ Miami       │  │ Search  │     │   │ │ │
│  │  │  • Found form    │  │  │  └─────────────┘  └─────────┘     │   │ │ │
│  │  │  • Searching...  │  │  │                                    │   │ │ │
│  │  │                  │  │  └────────────────────────────────────┘   │ │ │
│  │  │  ─────────────── │  │                                            │ │ │
│  │  │  Extracted:      │  │  Agent Status:                             │ │ │
│  │  │  45 records      │  │  "Filling search form with 'Miami'..."     │ │ │
│  │  │  3 screenshots   │  │                                            │ │ │
│  │  └──────────────────┘  └────────────────────────────────────────────┘ │ │
│  │                                                                        │ │
│  │  ┌────────────────────────────────────────────────────────────────┐   │ │
│  │  │  [Approve Action]  [Pause]  [Take Manual Control]  [Submit]    │   │ │
│  │  └────────────────────────────────────────────────────────────────┘   │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                                                                              │
│                              │ Claude API                                    │
│                              ▼                                               │
│                    ┌─────────────────────┐                                   │
│                    │  Claude computer_   │                                   │
│                    │  20241022 tool      │                                   │
│                    └─────────────────────┘                                   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Why Accomplish as Foundation?

| Feature | Accomplish | Build From Scratch |
|---------|------------|-------------------|
| Desktop UI | ✅ Ready | 🔨 3-4 weeks |
| Computer control | ✅ PyAutoGUI/native | 🔨 Build drivers |
| Human approval | ✅ Built-in | 🔨 Design workflow |
| Multi-LLM | ✅ Claude/OpenAI/Gemini | 🔨 Abstract APIs |
| Logging | ✅ Action history | 🔨 Implement |
| **Time to MVP** | **1-2 weeks** | **8-12 weeks** |

### Civitas Extensions to Accomplish

We extend Accomplish with bounty-specific features:

```typescript
// apps/research-agent/src/civitas-extensions/bounty-panel.tsx

import { useState, useEffect } from 'react';
import { SchemaBounty, Evidence, ContributionDocument } from '@civitas/types';

interface BountyPanelProps {
  bountyId: string;
  onSubmit: (contribution: ContributionDocument) => void;
}

export function BountyPanel({ bountyId, onSubmit }: BountyPanelProps) {
  const [bounty, setBounty] = useState<SchemaBounty | null>(null);
  const [records, setRecords] = useState<Record<string, any>[]>([]);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [progress, setProgress] = useState<string[]>([]);
  
  // Fetch bounty from API
  useEffect(() => {
    fetch(`${BOUNTY_API}/bounties/${bountyId}`)
      .then(r => r.json())
      .then(setBounty);
  }, [bountyId]);
  
  // Listen for extracted records from agent
  useEffect(() => {
    const handler = (event: CustomEvent) => {
      if (event.detail.type === 'record_extracted') {
        setRecords(prev => [...prev, event.detail.record]);
      } else if (event.detail.type === 'screenshot_captured') {
        setEvidence(prev => [...prev, event.detail.evidence]);
      } else if (event.detail.type === 'progress') {
        setProgress(prev => [...prev, event.detail.message]);
      }
    };
    
    window.addEventListener('civitas:agent', handler as EventListener);
    return () => window.removeEventListener('civitas:agent', handler as EventListener);
  }, []);
  
  const handleSubmit = () => {
    const contribution: ContributionDocument = {
      id: crypto.randomUUID(),
      bountyId: bounty!.id,
      contributorId: getCurrentContributor(),
      submittedAt: new Date(),
      schemaType: bounty!.outputSchema.type,
      records,
      evidence,
      status: 'submitted'
    };
    
    onSubmit(contribution);
  };
  
  return (
    <div className="bounty-panel">
      <header>
        <h2>Bounty: {bounty?.title}</h2>
        <span className="bounty-id">{bountyId}</span>
      </header>
      
      <section className="schema-info">
        <h3>Expected Schema</h3>
        <SchemaPreview schema={bounty?.outputSchema} />
      </section>
      
      <section className="progress-log">
        <h3>Progress</h3>
        {progress.map((msg, i) => <p key={i}>• {msg}</p>)}
      </section>
      
      <section className="extracted-data">
        <h3>Extracted ({records.length} records)</h3>
        <RecordPreview records={records} schema={bounty?.outputSchema} />
      </section>
      
      <section className="evidence">
        <h3>Evidence ({evidence.length} items)</h3>
        <EvidenceGallery evidence={evidence} />
      </section>
      
      <footer>
        <button onClick={handleSubmit} disabled={records.length === 0}>
          Submit Contribution
        </button>
      </footer>
    </div>
  );
}
```

### Custom Agent System Prompt

```typescript
// apps/research-agent/src/civitas-extensions/bounty-agent-prompt.ts

export function createBountyAgentPrompt(bounty: SchemaBounty): string {
  return `You are a research agent for Civitas Records, a civic transparency project.

YOUR TASK:
${bounty.title}
${bounty.description}

EXPECTED OUTPUT SCHEMA:
${JSON.stringify(bounty.outputSchema.fields, null, 2)}

LIKELY SOURCES:
${bounty.hints?.likelyUrls?.map(url => `- ${url}`).join('\n') || 'Search for appropriate government sources'}

INSTRUCTIONS:
1. Navigate to the data source
2. Search for relevant records
3. Extract data matching the schema above
4. Capture screenshots as evidence
5. Report progress as you go

IMPORTANT:
- Only extract data from official government sources
- Capture a screenshot BEFORE and AFTER each major action
- If you encounter a CAPTCHA, pause and notify the user
- If data doesn't match the schema, skip it and continue

When you find data matching the schema, use the extract_to_schema tool.`;
}
```

### Why Claude Computer Use?

| Provider | API | OSWorld Benchmark | Notes |
|----------|-----|-------------------|-------|
| **Claude** | `computer_20241022` | **66.3%** | Most accurate for web tasks |
| OpenAI | Operator (CUA) | 58.1% | Faster but less reliable |
| Gemini | Computer Use | ~44% | Still maturing |

Claude's computer use excels at:
- Understanding complex layouts (government portals)
- Navigating multi-step forms
- Extracting data from tables
- Handling CAPTCHAs with human guidance

### Integration Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                     CIVITAS RESEARCH AGENT                           │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  apps/research-agent/                                                │
│  ├── main.ts                    # Electron main process              │
│  ├── renderer/                  # UI components                      │
│  │   ├── App.tsx                # Main app shell (from Accomplish)   │
│  │   └── civitas/               # Civitas-specific UI                │
│  │       ├── BountyPanel.tsx    # Bounty info + extracted records    │
│  │       ├── EvidenceGallery.tsx                                     │
│  │       ├── SchemaValidator.tsx                                     │
│  │       └── SubmitDialog.tsx                                        │
│  ├── agent/                     # Agent logic                        │
│  │   ├── claude-computer-use.ts # Claude API integration             │
│  │   ├── bounty-prompt.ts       # Custom prompts for bounties        │
│  │   └── schema-extractor.ts    # Map scraped data → schema          │
│  └── api/                       # Bounty Service integration         │
│      ├── bounty-client.ts                                            │
│      └── contribution-client.ts                                      │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### Browser Agent with Claude API

```typescript
// apps/research-agent/src/agent/browser-agent.ts

import Anthropic from '@anthropic-ai/sdk';
import { desktopCapture, desktopControl } from 'accomplish-core';

export class BrowserAgent {
  private client: Anthropic;
  private onProgress?: (msg: string) => void;
  
  constructor(options?: { onProgress?: (msg: string) => void }) {
    this.client = new Anthropic();
    this.onProgress = options?.onProgress;
  }

  async executeTask(task: string): Promise<ComputerUseResult> {
    const messages: Anthropic.MessageParam[] = [
      { role: 'user', content: task }
    ];
    
    while (true) {
      // Capture current screen (Accomplish provides this)
      const screenshot = await desktopCapture.screenshot();
      const screenshotBase64 = screenshot.toString('base64');
      
      // Call Claude with computer use tool
      const response = await this.client.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4096,
        tools: [
          {
            type: 'computer_20241022',
            name: 'computer',
            display_width_px: 1920,
            display_height_px: 1080,
            display_number: 1,
          },
          {
            // Custom tool for data extraction
            name: 'extract_to_schema',
            description: 'Extract visible data and format to bounty schema',
            input_schema: {
              type: 'object',
              properties: {
                records: { type: 'array', items: { type: 'object' } }
              }
            }
          }
        ],
        messages: [
          ...messages,
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: { type: 'base64', media_type: 'image/png', data: screenshotBase64 }
              },
              { type: 'text', text: 'Here is the current screen. Continue with the task.' }
            ]
          }
        ]
      });
      
      // Process response
      for (const block of response.content) {
        if (block.type === 'tool_use') {
          if (block.name === 'computer') {
            // Execute computer action via Accomplish
            await this.executeComputerAction(block.input);
          } else if (block.name === 'extract_to_schema') {
            return { success: true, records: block.input.records, screenshot: screenshotBase64 };
          }
        } else if (block.type === 'text') {
          this.onProgress?.(block.text);
        }
      }
      
      if (response.stop_reason === 'end_turn') {
        return { success: true, records: [], screenshot: screenshotBase64 };
      }
      
      messages.push({ role: 'assistant', content: response.content });
    }
  }

  private async executeComputerAction(action: ComputerAction): Promise<void> {
    // Accomplish provides these primitives
    switch (action.action) {
      case 'mouse_move':
        await desktopControl.moveMouse(action.coordinate[0], action.coordinate[1]);
        break;
      case 'left_click':
        await desktopControl.click(action.coordinate[0], action.coordinate[1]);
        break;
      case 'type':
        await desktopControl.type(action.text);
        break;
      case 'key':
        await desktopControl.keyPress(action.key);
        break;
      case 'scroll':
        await desktopControl.scroll(action.direction);
        break;
    }
    
    // Wait for page to update
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}

interface ComputerAction {
  action: 'mouse_move' | 'left_click' | 'right_click' | 'type' | 'key' | 'screenshot' | 'scroll';
  coordinate?: [number, number];
  text?: string;
  key?: string;
  direction?: 'up' | 'down';
}

interface ComputerUseResult {
  success: boolean;
  records: Record<string, any>[];
  screenshot: string;
}
```

### Updated Project Structure

```
apps/
  └── research-agent/              # Accomplish fork with Civitas extensions
      ├── package.json
      ├── electron/                # Electron main process
      ├── src/
      │   ├── main.ts
      │   ├── agent/               # Agent logic
      │   │   ├── browser-agent.ts
      │   │   ├── bounty-prompt.ts
      │   │   └── schema-extractor.ts
      │   ├── civitas/             # Civitas-specific components
      │   │   ├── BountyPanel.tsx
      │   │   ├── EvidenceGallery.tsx
      │   │   └── SubmitDialog.tsx
      │   └── api/                 # Bounty Service client
      │       ├── bounty-client.ts
      │       └── contribution-client.ts
      └── assets/
```

### Running Research with the Desktop Agent

```bash
# Install the Civitas Research Agent
npm install -g @civitas/research-agent

# Or run directly
npx @civitas/research-agent

# The GUI opens and prompts for a bounty ID
# Enter: bounty-miami-2024-contributions

# Agent workflow:
# 1. Fetches bounty definition from API
# 2. Opens browser view with bounty panel
# 3. User clicks "Start Research"
# 4. Claude navigates, fills forms, extracts data
# 5. User can pause, approve actions, or take manual control
# 6. When complete, user reviews and clicks "Submit"
# 7. Contribution sent to API with evidence
```

The Research Agent coordinates multiple capabilities:
- **Browser Agent**: Claude computer use for visual browsing
- **Document Agent**: PDF/document extraction (for downloaded files)
- **Evidence Agent**: Screenshot capture and automatic storage

All with a polished UI inherited from Accomplish.

---

## Contributor & Reputation Model

### Contributor Tiers

| Tier | Requirements | Capabilities | Review Process |
|------|--------------|--------------|----------------|
| **Anyone** | Create account | Claim low-stakes bounties | All submissions reviewed by humans |
| **Trusted** | 10+ approved submissions, 90%+ approval rate | Claim medium-stakes bounties | Auto-approved if automated checks pass |
| **Verified** | Manual verification (ID, background) | Claim sensitive bounties, review others' submissions | Auto-approved, can review others |

### Karma System

```typescript
// apps/bounty-service/src/services/reputation.service.ts

export interface KarmaRules {
  // Earning karma
  contributionApproved: number;      // Base karma from bounty
  bonusFirstContribution: number;    // +50 for first ever
  bonusStreakWeekly: number;         // +10 per week of activity
  bonusHighQuality: number;          // +25 for exceptional work
  
  // Losing karma
  contributionRejected: number;      // -10 per rejection
  abandonedBounty: number;           // -5 for claiming and not submitting
  
  // Tier thresholds
  trustedThreshold: number;          // 500 karma
  verifiedThreshold: number;         // 2000 karma
}

export class ReputationService {
  async calculateKarma(contributorId: string): Promise<number> {
    // Sum all karma events
  }
  
  async getTier(contributorId: string): Promise<'anyone' | 'trusted' | 'verified'> {
    const karma = await this.calculateKarma(contributorId);
    const stats = await this.getContributorStats(contributorId);
    
    if (stats.isManuallyVerified && karma >= VERIFIED_THRESHOLD) {
      return 'verified';
    }
    
    if (karma >= TRUSTED_THRESHOLD && stats.approvalRate >= 0.9) {
      return 'trusted';
    }
    
    return 'anyone';
  }
  
  async canClaimBounty(contributorId: string, bounty: SchemaBounty): Promise<boolean> {
    const tier = await this.getTier(contributorId);
    const tierRank = { anyone: 0, trusted: 1, verified: 2 };
    
    return tierRank[tier] >= tierRank[bounty.requiredTier];
  }
}
```

### Database Tables for Contributors

```sql
-- Contributors
CREATE TABLE contributors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Auth
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    
    -- Profile
    display_name VARCHAR(100),
    bio TEXT,
    
    -- Verification
    tier VARCHAR(20) DEFAULT 'anyone',  -- 'anyone', 'trusted', 'verified'
    manually_verified BOOLEAN DEFAULT FALSE,
    verified_at TIMESTAMPTZ,
    verified_by UUID REFERENCES contributors(id),
    
    -- Stats (denormalized for performance)
    total_contributions INTEGER DEFAULT 0,
    approved_contributions INTEGER DEFAULT 0,
    rejected_contributions INTEGER DEFAULT 0,
    total_karma INTEGER DEFAULT 0,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_active_at TIMESTAMPTZ
);

-- Karma events
CREATE TABLE karma_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contributor_id UUID NOT NULL REFERENCES contributors(id),
    
    event_type VARCHAR(50) NOT NULL,
    karma_change INTEGER NOT NULL,
    
    -- Related entities
    bounty_id UUID,
    submission_id UUID,
    
    reason TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_karma_contributor ON karma_events(contributor_id);

-- Bounty submissions
CREATE TABLE bounty_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    bounty_id UUID NOT NULL,  -- References bounty
    contributor_id UUID NOT NULL REFERENCES contributors(id),
    
    -- Content
    contribution_document JSONB NOT NULL,
    evidence_paths TEXT[],
    
    -- Status
    status VARCHAR(20) DEFAULT 'submitted',  -- 'submitted', 'in_review', 'approved', 'rejected'
    
    -- Review
    reviewed_by UUID REFERENCES contributors(id),
    reviewed_at TIMESTAMPTZ,
    review_notes TEXT,
    
    -- Karma awarded
    karma_awarded INTEGER,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_submissions_bounty ON bounty_submissions(bounty_id);
CREATE INDEX idx_submissions_contributor ON bounty_submissions(contributor_id);
CREATE INDEX idx_submissions_status ON bounty_submissions(status);
```

---

## Database Schema

> **Note:** The core database schema remains unchanged from V1. The following tables are added for the bounty system.

### New Tables for V2

```sql
-- Schema bounties
CREATE TABLE bounties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Definition
    title VARCHAR(500) NOT NULL,
    description TEXT,
    data_category VARCHAR(50) NOT NULL,
    
    -- Scope
    region_id UUID NOT NULL REFERENCES regions(id),
    
    -- Output schema
    output_schema JSONB NOT NULL,  -- { type: string, fields: [], minimumRecords: number }
    
    -- Hints
    hints JSONB,  -- { likelyUrls: [], knownPlatform: string, searchTerms: [] }
    
    -- Reward
    karma_reward INTEGER NOT NULL DEFAULT 100,
    
    -- Status
    status VARCHAR(20) DEFAULT 'available',
    claimed_by UUID REFERENCES contributors(id),
    claimed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    
    -- Access
    required_tier VARCHAR(20) DEFAULT 'anyone',
    priority VARCHAR(20) DEFAULT 'medium',
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by VARCHAR(50) DEFAULT 'system',
    completed_at TIMESTAMPTZ,
    completed_submission_id UUID
);

CREATE INDEX idx_bounties_status ON bounties(status);
CREATE INDEX idx_bounties_region ON bounties(region_id);
CREATE INDEX idx_bounties_category ON bounties(data_category);
CREATE INDEX idx_bounties_claimed_by ON bounties(claimed_by);
```

### Preserved V1 Tables

All existing tables from V1 remain unchanged:
- `regions` — Geographic hierarchy
- `data_sources` — Where data came from (now links to bounty submissions too)
- `raw_documents` — Original fetched content
- `extracted_records` — Parsed data from documents
- `people` — Normalized people entities
- `organizations` — Normalized organization entities
- `elections`, `candidates`, `contributions` — Election data
- `budgets`, `budget_line_items` — Budget data
- `contracts`, `contract_modifications` — Contract data
- `government_positions`, `employment_records` — Personnel data
- `meetings`, `meeting_items` — Meeting data
- `entity_relationships` — Connections between entities
- `anomalies`, `data_quality_issues` — Detection results
- `audit_log` — Change tracking

---

## Entity Resolution

> **Note:** Entity resolution remains unchanged from V1. See [architecture.md](./architecture.md#entity-resolution) for details.

The entity resolution pipeline:
1. Candidate generation (blocking)
2. Similarity scoring (Jaro-Winkler, address, employer)
3. Decision (auto-merge, flag for review, create new)
4. Relationship discovery

---

## Anomaly Detection

> **Note:** Anomaly detection remains unchanged from V1. See [architecture.md](./architecture.md#anomaly-detection) for details.

Anomaly rules:
- Donor-contractor matches
- Contract timing after donations
- Unusual contract amounts
- Related party transactions

---

## Docker Configuration

### docker-compose.yml (Updated for V2)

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

  bounty-service:
    build:
      context: .
      dockerfile: apps/bounty-service/Dockerfile
      target: development
    container_name: civitas-bounty-service
    environment:
      NODE_ENV: development
      DATABASE_URL: postgres://civitas:${POSTGRES_PASSWORD:-localdevpassword}@postgres:5432/civitas_data
      REDIS_URL: redis://redis:6379
      STORAGE_API_URL: http://storage:3001
      PORT: 3002
    volumes:
      - ./apps/bounty-service/src:/app/apps/bounty-service/src
      - ./packages:/app/packages
    ports:
      - "3002:3002"
    depends_on:
      - storage

  # Evidence storage (S3-compatible)
  minio:
    image: minio/minio
    container_name: civitas-minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: civitas
      MINIO_ROOT_PASSWORD: ${MINIO_PASSWORD:-localdevpassword}
    volumes:
      - minio_data:/data
    ports:
      - "9000:9000"
      - "9001:9001"

  # Queue dashboard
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
  minio_data:
```

---

## Data Flow

### Complete V2 Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           V2 COMPLETE DATA FLOW                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  1. BOUNTY GENERATION                                                        │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Gap Analyzer detects missing data:                                    │  │
│  │   • "No contributions for Miami 2024"                                 │  │
│  │   • Creates bounty with schema, scope, hints                          │  │
│  │   • Bounty appears on board                                           │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  2. BOUNTY CLAIM                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Contributor claims via CLI:                                           │  │
│  │   $ civitas research bounty-123                                       │  │
│  │                                                                       │  │
│  │ Bounty locked for 24 hours                                            │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  3. AI-ASSISTED RESEARCH                                                     │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Research agent (computer use):                                        │  │
│  │   • Navigates to government websites                                  │  │
│  │   • Fills search forms                                                │  │
│  │   • Extracts data from tables                                         │  │
│  │   • Captures screenshots as evidence                                  │  │
│  │                                                                       │  │
│  │ Contributor guides, corrects, validates                               │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  4. CONTRIBUTION DOCUMENT                                                    │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Contributor submits:                                                  │  │
│  │   • Schema-compliant data (records[])                                 │  │
│  │   • Grounded evidence (screenshots, URLs, excerpts)                   │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  5. VALIDATION                                                               │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Automated checks:                                                     │  │
│  │   • Schema validation                                                 │  │
│  │   • Evidence URL accessibility                                        │  │
│  │   • Duplicate detection                                               │  │
│  │                                                                       │  │
│  │ Human review (for new contributors):                                  │  │
│  │   • Spot-check data accuracy                                          │  │
│  │   • Verify evidence matches claims                                    │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  6. DATA INGESTION                                                           │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ On approval:                                                          │  │
│  │   • Evidence stored (S3/MinIO)                                        │  │
│  │   • raw_documents created (links to evidence)                         │  │
│  │   • extracted_records created                                         │  │
│  │   • Entity resolution runs                                            │  │
│  │   • Normalized tables populated                                       │  │
│  │   • Full provenance chain maintained                                  │  │
│  └──────────────────────────┬────────────────────────────────────────────┘  │
│                             ▼                                                │
│  7. KARMA & COMPLETION                                                       │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │   • Contributor receives karma                                        │  │
│  │   • Bounty marked complete                                            │  │
│  │   • Stats updated                                                     │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                             │                                                │
│                             ▼                                                │
│  8. ANOMALY DETECTION (unchanged from V1)                                    │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Rules analyze normalized data:                                        │  │
│  │   • Donor-contractor matches                                          │  │
│  │   • Contract timing after donations                                   │  │
│  │   • Unusual amounts                                                   │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Provenance Chain (V2)

```
From any contribution record, trace back to source:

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
└────────┬────────────────┘
         │ raw_document_id
         ▼
┌─────────────────────────┐
│     raw_documents       │
│     id: ghi-789         │
│     url: https://...    │  ← Original source URL
│     fetched_at: ...     │
└────────┬────────────────┘
         │ submission_id (NEW)
         ▼
┌─────────────────────────┐     ┌─────────────────────────┐
│   bounty_submissions    │     │     evidence (S3)       │
│   id: jkl-012           │────►│     screenshots/        │
│   contributor_id: ...   │     │     documents/          │
│   contribution_doc: ... │     │     *.png, *.pdf        │
└─────────────────────────┘     └─────────────────────────┘
         │
         ▼
┌─────────────────────────┐
│      contributors       │
│      id: mno-345        │
│      display_name: ...  │
│      karma: 500         │
└─────────────────────────┘

From any contribution, you can trace:
1. What record was extracted → extracted_records
2. What document it came from → raw_documents  
3. What URL was accessed → raw_documents.url
4. What submission provided it → bounty_submissions
5. Visual evidence → S3 screenshots/documents
6. Who contributed it → contributors
```

---

## Implementation Timeline

| Phase | Duration | Deliverables |
|-------|----------|--------------|
| **Phase 1: Foundation** | Week 1-2 | V2 types, bounty schema, contributor tables |
| **Phase 2: Bounty Service** | Week 2-3 | Bounty CRUD, submission handling, karma system |
| **Phase 3: Research Agent** | Week 3-5 | Browser agent (computer use), evidence capture |
| **Phase 4: Research CLI** | Week 5-7 | CLI commands, interactive UI, orchestrator |
| **Phase 5: Integration** | Week 7-8 | Connect to storage, entity resolution, full pipeline |
| **Phase 6: Review System** | Week 8-9 | Human review queue, auto-approval for trusted |
| **Phase 7: Testing & Polish** | Week 9-10 | E2E tests, documentation, UX refinements |

---

## Summary

V2 evolves Civitas Records from automated crawling to collaborative research:

| V1 Approach | V2 Approach |
|-------------|-------------|
| YAML configs | Schema bounties |
| Generic crawlers | AI research agents (computer use) |
| Automated pipelines | Human+AI collaboration |
| No validation | Evidence-based validation |
| No community | Contributor ecosystem with karma |

### Key Benefits

1. **Adaptability** — Works with any data source, no matter how complex
2. **Quality** — Human validation ensures accurate data
3. **Scalability** — Community of contributors, not just automation
4. **Provenance** — Every record has grounded evidence
5. **Transparency** — Open contribution system builds trust

### V1 Sections Deprecated

The following V1 sections are replaced by V2 equivalents:
- **Source Configuration Format** → Schema Bounty System
- **Crawler Implementation** → Multi-Agent Research System
- **Platform Templates** → No longer needed (agents adapt)

### V1 Sections Preserved

- Database Schema (all tables)
- Entity Resolution (same algorithms)
- Anomaly Detection (same rules)
- Provenance tracking (enhanced with evidence)
