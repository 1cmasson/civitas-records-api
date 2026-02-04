# Civitas Records

> **"The civic record."** — Public records for public interest.

Civitas Records is a platform for collecting, normalizing, and analyzing public civic data to identify anomalies and potential corruption patterns. We track campaign donations, contracts, budgets, and personnel records so citizens can see how their government actually works.

*Civitas* is Latin for "the citizen body" — the community of people who make up a city.

## Features

- 📊 **Multi-source data collection** - Fetch from government portals, APIs, and documents
- 🔗 **Entity resolution** - Match people and organizations across different data sources
- 🔍 **Anomaly detection** - Identify patterns like donor-contractor matches
- 📍 **Full provenance** - Trace any data point back to its original source
- 🏛️ **State-agnostic** - Configuration-driven design works for any jurisdiction

## Quick Start

### Prerequisites

- Node.js 20+
- pnpm 9+
- Docker & Docker Compose

### Setup

1. **Clone and install dependencies:**
   ```bash
   git clone <your-repo-url>
   cd civitas-records
   pnpm install
   ```

2. **Set up environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your settings if needed
   ```

3. **Start infrastructure:**
   ```bash
   pnpm docker:up
   ```

4. **Generate and run database migrations:**
   ```bash
   pnpm db:generate
   pnpm db:migrate
   ```

5. **Seed initial data:**
   ```bash
   pnpm db:seed
   ```

6. **Build all packages:**
   ```bash
   pnpm build
   ```

### Development

```bash
# Start all services in development mode
pnpm dev

# Start storage service only
pnpm --filter @civitas/storage dev

# Run type checking
pnpm typecheck

# Build all packages
pnpm build

# Run tests
pnpm test

# View job queue dashboard (requires --profile monitoring)
docker compose --profile monitoring up -d
# Then visit http://localhost:3005
```

## Storage Service API

The storage service provides REST endpoints for managing civic data provenance.

### Health Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Liveness probe - always 200 if running |
| `GET /ready` | Readiness probe - checks DB connection |

### Regions API

| Endpoint | Description |
|----------|-------------|
| `GET /api/regions` | List regions (filter by parentId, regionType) |
| `GET /api/regions/:id` | Get region by ID |
| `GET /api/regions/:id/children` | Get child regions |
| `GET /api/regions/:id/ancestors` | Get region hierarchy |
| `POST /api/regions` | Create new region |
| `PATCH /api/regions/:id` | Update region |
| `DELETE /api/regions/:id` | Delete region |

### Sources API

| Endpoint | Description |
|----------|-------------|
| `GET /api/sources` | List sources (filter by regionId, status) |
| `GET /api/sources/:id` | Get source by ID |
| `POST /api/sources` | Register new data source |
| `PATCH /api/sources/:id` | Update source |
| `PATCH /api/sources/:id/status` | Update source status |
| `DELETE /api/sources/:id` | Delete source |

### Documents API

| Endpoint | Description |
|----------|-------------|
| `GET /api/documents` | List documents (filter by sourceId, status) |
| `GET /api/documents/:id` | Get document by ID with content |
| `GET /api/documents/stats` | Get document statistics |
| `POST /api/documents/ingest` | Ingest document (with deduplication) |
| `DELETE /api/documents/:id` | Delete document |

### Example: Ingest a Document

```bash
curl -X POST http://localhost:3001/api/documents/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "sourceId": "550e8400-e29b-41d4-a716-446655440000",
    "url": "https://example.gov/budget-2024.pdf",
    "content": "... document content ...",
    "contentType": "application/pdf"
  }'
```

Response:
```json
{
  "data": {
    "id": "...",
    "status": "created",
    "contentHash": "sha256:..."
  },
  "message": "Document created"
}
```

## Project Structure

```
civitas-records/
├── apps/
│   ├── fetcher/      # Data fetching service (crawlers, extractors)
│   ├── discovery/    # Source discovery service (config management)
│   └── storage/      # Data storage service (database API)
│
├── packages/
│   ├── types/              # Shared TypeScript types
│   ├── config/             # Environment & constants
│   ├── utils/              # Common utilities
│   ├── db/                 # Database client & schema
│   ├── queue/              # Job queue utilities
│   ├── entity-resolution/  # Entity matching algorithms
│   └── anomaly-detection/  # Anomaly detection rules
│
├── infrastructure/
│   ├── postgres/     # Database initialization
│   └── redis/        # Redis configuration
│
└── docs/
    └── architecture.md   # Full architecture documentation
```

## Data Categories

Civitas Records tracks five categories of public data:

| Category | Description |
|----------|-------------|
| **Elections** | Candidates, campaign contributions, election results |
| **Budget** | Annual budgets, line items, revenue/expenditure |
| **Contracts** | Government contracts, vendors, amendments |
| **Personnel** | Employee salaries, positions, compensation |
| **Meetings** | Council meetings, agendas, votes |

## Current Coverage

**South East Florida** (MVP region):
- Miami-Dade County (19 cities)
- Broward County (20 cities)
- Palm Beach County (18 cities)

## Technology Stack

| Layer | Technology |
|-------|------------|
| Language | TypeScript (Node.js 20) |
| Database | PostgreSQL 16 + JSONB |
| Queue | Redis 7 + BullMQ |
| Browser | Playwright |
| ORM | Drizzle |
| Monorepo | Turborepo + pnpm |
| Container | Docker Compose |

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | Required |
| `REDIS_URL` | Redis connection string | Required |
| `NODE_ENV` | Environment (development/production) | development |
| `LOG_LEVEL` | Logging level | info |
| `BROWSER_POOL_SIZE` | Playwright browser pool size | 3 |

## Documentation

- [Architecture](./docs/architecture.md) - Complete system design

## License

MIT

---

*Tracking money in local politics. Open data for informed voters.*
