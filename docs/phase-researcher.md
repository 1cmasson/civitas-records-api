# Phase: Researcher — Multi-Agent Research Service

## Overview

The **Researcher** service (`apps/researcher`) is an AI-powered multi-agent system that autonomously researches public civic data. Instead of manually providing URLs, you describe what data you need in natural language, and the agent system finds, extracts, validates, and stages it for review before database insertion.

## Architecture

```
User (HTTP API)
    │
    ▼
┌─────────────────────────────────────┐
│  Researcher API (Fastify :3002)     │
│  POST /research/tasks               │
│  GET  /research/tasks/:id           │
│  GET  /research/tasks/:id/results   │
│  POST /research/tasks/:id/approve   │
│  POST /research/tasks/:id/reject    │
│  PUT  /research/tasks/:id/results   │
│  GET  /research/reviews             │
└─────────┬───────────────────────────┘
          │
          ▼
┌─────────────────────────────────────┐
│  LangGraph Workflow (State Machine) │
│                                     │
│  Planner → Web Researcher → Browser │
│              → Extractor → Validator│
└─────────────────────────────────────┘
          │ (on approve)
          ▼
┌─────────────────────────────────────┐
│  @civitas/db → PostgreSQL           │
└─────────────────────────────────────┘
```

## Agents

| Agent | Role | Model |
|-------|------|-------|
| **Planner** | Parses query, creates research plan with ordered steps | Configurable via `OPENROUTER_PLANNER_MODEL` |
| **Web Researcher** | Searches web for official data sources using Tavily | Configurable via `OPENROUTER_RESEARCHER_MODEL` |
| **Browser** | Navigates government portals with Playwright, fills forms, captures data | Uses researcher model for navigation planning |
| **Extractor** | Structures raw HTML/text into civitas schema records | Configurable via `OPENROUTER_EXTRACTOR_MODEL` |
| **Validator** | Validates data quality, flags issues, prepares review payload | Configurable via `OPENROUTER_VALIDATOR_MODEL` |

## API Usage

### Create a Research Task

```bash
curl -X POST http://localhost:3002/research/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "query": "Get campaign contributions for Miguel Angel Gabela",
    "entity": {
      "type": "person",
      "name": "Miguel Angel Gabela"
    },
    "domains": ["contributions"],
    "region": {
      "state": "FL",
      "city": "Doral"
    }
  }'
```

Response:
```json
{
  "taskId": "uuid",
  "status": "pending",
  "message": "Research task created. Use GET /research/tasks/:id to check progress."
}
```

### Check Task Status

```bash
curl http://localhost:3002/research/tasks/{taskId}
```

### View Results

```bash
curl http://localhost:3002/research/tasks/{taskId}/results
```

### Approve Results (writes to DB)

```bash
curl -X POST http://localhost:3002/research/tasks/{taskId}/approve \
  -H "Content-Type: application/json" \
  -d '{ "notes": "Verified against official records" }'
```

### Edit Results Before Approval

```bash
curl -X PUT http://localhost:3002/research/tasks/{taskId}/results \
  -H "Content-Type: application/json" \
  -d '{ "records": [ ... edited records ... ] }'
```

### Reject Results

```bash
curl -X POST http://localhost:3002/research/tasks/{taskId}/reject \
  -H "Content-Type: application/json" \
  -d '{ "notes": "Data looks incorrect" }'
```

### List Pending Reviews

```bash
curl http://localhost:3002/research/reviews
```

## Configuration

### Required Environment Variables

| Variable | Description |
|----------|-------------|
| `OPENROUTER_API_KEY` | API key from [openrouter.ai](https://openrouter.ai) |

### Optional Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | OpenRouter API base URL |
| `OPENROUTER_DEFAULT_MODEL` | `anthropic/claude-sonnet-4` | Default LLM model |
| `OPENROUTER_PLANNER_MODEL` | (uses default) | Model for planner agent |
| `OPENROUTER_RESEARCHER_MODEL` | (uses default) | Model for web researcher |
| `OPENROUTER_EXTRACTOR_MODEL` | (uses default) | Model for data extractor |
| `OPENROUTER_VALIDATOR_MODEL` | (uses default) | Model for data validator |
| `TAVILY_API_KEY` | (none) | Tavily API key for web search (recommended) |
| `PORT` | `3002` | Service port |
| `LOG_LEVEL` | `info` | Logging level |

## Running Locally

```bash
# 1. Set up environment
cp .env.example .env
# Edit .env and add OPENROUTER_API_KEY and optionally TAVILY_API_KEY

# 2. Install Playwright browsers (first time only)
npx playwright install chromium

# 3. Start dependencies
pnpm docker:up

# 4. Run the researcher service
pnpm --filter @civitas/researcher dev
```

## Data Flow

1. **User** submits a research query via `POST /research/tasks`
2. **Planner** analyzes the query and creates a step-by-step research plan
3. **Web Researcher** searches the internet for official data sources (using Tavily if configured)
4. **Browser** navigates discovered sources with Playwright, interacts with forms, captures content
5. **Extractor** parses raw content into structured records matching civitas schema
6. **Validator** checks data quality, flags issues, stages for review
7. **User** reviews results via `GET /research/tasks/:id/results`
8. **User** approves via `POST /research/tasks/:id/approve` → data inserted into PostgreSQL
9. Or edits via `PUT /research/tasks/:id/results` then approves
10. Or rejects via `POST /research/tasks/:id/reject`

## Future Improvements

- **BullMQ integration** — Use `@civitas/queue` for persistent job management
- **DB writer implementation** — Full Drizzle-based insertion with entity resolution
- **Streaming updates** — WebSocket/SSE for real-time task progress
- **Agent memory** — Remember previously discovered sources for similar queries
- **PDF extraction** — Direct PDF parsing for downloaded documents
- **Rate limiting** — Respect source rate limits during browsing
