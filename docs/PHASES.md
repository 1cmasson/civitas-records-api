# Civitas Records - Implementation Phases

This document tracks the phased implementation of the Civitas Records platform. Each phase is designed to be self-contained and executable by an agent working independently.

## How to Use This Document

1. **Work one phase at a time** - Complete all tasks in a phase before moving to the next
2. **Each phase has its own document** - Contains everything needed to implement that phase
3. **Completion criteria are mandatory** - All checkboxes must pass before a phase is complete
4. **Tests must pass** - Each phase includes specific unit and integration tests

## Phase Overview

| Phase | Name | Status | Description |
|-------|------|--------|-------------|
| 0 | [Foundation](./phase-0-foundation.md) | **Documented** | Monorepo setup, Docker, database schema, shared packages |
| 1 | [Storage Service](./phase-1-storage.md) | **Documented** | Data storage service with repositories and ingestion |
| 2 | [Fetcher Service](./phase-2-fetcher.md) | **Documented** | Data fetching with crawlers, workers, and extractors |
| 3 | [Discovery Service](./phase-3-discovery.md) | **Documented** | Source configuration and platform templates |
| 4 | [Entity Resolution](./phase-4-entity-resolution.md) | Not Started | Name matching, deduplication, relationship discovery |
| 5 | [Anomaly Detection](./phase-5-anomaly-detection.md) | Not Started | Corruption pattern detection and scoring |
| 6 | [Integration](./phase-6-integration.md) | Not Started | Full system integration and production readiness |

## Phase Dependencies

```
Phase 0 (Foundation)
    │
    ├── Phase 1 (Storage) ──────────────────┐
    │                                       │
    └── Phase 2 (Fetcher) ──┐               │
                            │               │
                            v               │
                    Phase 3 (Discovery)     │
                            │               │
                            v               v
                    Phase 4 (Entity Resolution)
                            │
                            v
                    Phase 5 (Anomaly Detection)
                            │
                            v
                    Phase 6 (Integration)
```

## Status Legend

- **Not Started** - Phase has not begun
- **In Progress** - Agent is actively working on this phase
- **Testing** - Implementation complete, running tests
- **Complete** - All completion criteria met, tests passing
- **Blocked** - Waiting on prerequisite phase

## Completion Log

| Phase | Started | Completed | Agent Notes |
|-------|---------|-----------|-------------|
| 0 | - | - | - |
| 1 | - | - | - |
| 2 | - | - | - |
| 3 | - | - | - |
| 4 | - | - | - |
| 5 | - | - | - |
| 6 | - | - | - |

---

## Reference Documents

- [Complete Architecture](./architecture.md) - Full system architecture reference
- Phase-specific documents contain self-contained instructions

## Quick Start for Agents

When starting a phase:

1. Read the phase document completely before beginning
2. Verify all prerequisites are met
3. Follow implementation steps in order
4. Run tests after each major step
5. Complete ALL items in the completion criteria checklist
6. Update this document's status table and completion log
