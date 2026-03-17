# BookAction Backend — Documentation Index

Last updated: 2026-03-12

---

## How This Folder Works

**Active documents** live directly in this root folder. They are the current source of truth and should be updated as the project evolves.

**Archived documents** live in `archive/` and should not be edited. They capture historical decisions and completed implementation plans.

**Naming convention:** `kebab-case` with lowercase letters and hyphens. No spaces, no underscores (except version suffixes like `-v4`).

---

## Active Documents (Root)

| File | What it is |
|---|---|
| `BookAction_PRD.md` | Product Requirements Document — defines features, user stories, and acceptance criteria for the full product |
| `BookAction_Technical_Design_v4.md` | Current technical architecture — the authoritative reference for system design, data models, and service structure |
| `BookAction_Technical_Refactor_Plan.md` | Active refactor plan — tracks ongoing architectural improvements and technical debt resolution |
| `api-reference.md` | REST API reference — all endpoints, request/response shapes, and auth requirements for frontend integration |

---

## Archive

### `archive/ai-implementation-plans/`

Completed or historical implementation plans for the AI and phased development work. Ordered by project phase.

| File | What it is |
|---|---|
| `phase-0-setup-notes.md` | Setup notes from Phase 0 — deferred items and error handling patterns for future phases |
| `phase-3-ai-layer-tdd-plan.md` | TDD plan for Phase 3 — AI layer, learning style profiling, and personalized practice |
| `phase-3-ai-layer-design-reference.md` | Reference guide for the AI layer design — interview prep + hands-on testing notes |
| `phase-3.1-rag-practice-generation-plan.md` | RAG implementation plan — pgvector-based retrieval for AI-personalized practice questions |
| `phase-4-course-generation-plan.md` | TDD plan for Phase 4 — teacher course generation pipeline |
| `phase-4-test-guide.md` | Manual testing guide for Phase 4 endpoints |
| `phase-4.1-course-generation-redesign-plan.md` | Redesign plan for the course generation pipeline (follow-up to Phase 4) |
| `phase-5-code-cleanup-plan.md` | Post-phase code review and cleanup plan — N+1 fixes, deduplication, and efficiency improvements |

### `archive/mvp/`

Documents from the MVP phase (completed Q4 2025). Kept for historical reference and resume/interview use.

| File | What it is |
|---|---|
| `api-reference-v1.md` | MVP-era API reference (superseded by root `api-reference.md`) |
| `postgres-setup.md` | Local PostgreSQL + Prisma setup guide using Docker |
| `resume-extraction-template.md` | Template for AI to extract project info for resume and interview prep |
| `codebase-learning-guide.md` | Guide on what to study in the codebase — learning priorities and release notes |
| `architecture/architecture-design-v2.md` | MVP backend architecture design v2.0 |
| `architecture/oop-refactor-plan.md` | Plan for the OOP refactor from the MVP phase |
| `architecture/api-design-v1.md` | MVP API design — detailed endpoint documentation with sample payloads |
| `personal-logs/development-log.md` | Chronological development log across all phases |
| `personal-logs/interview-prep-guide.md` | Interview preparation notes — data modelling, architecture, and technical concepts |
| `implementation-details/` | Granular implementation guides (auth, OOP refactor, global context injection, merge instructions) |

---

## When to Create a New Document

- **New feature or product requirement** → update `BookAction_PRD.md`
- **Architecture change** → update `BookAction_Technical_Design_v4.md` (bump version in header if major)
- **Active refactor or tech debt work** → update `BookAction_Technical_Refactor_Plan.md`
- **API changes** → update `api-reference.md`
- **New implementation plan** → create `archive/ai-implementation-plans/phase-X-description.md` and add a row to this index
