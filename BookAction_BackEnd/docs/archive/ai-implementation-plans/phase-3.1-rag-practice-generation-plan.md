# RAG Practice Generation — Implementation Plan

**Feature:** Retrieval-Augmented Generation for AI-personalized practice questions
**Phase:** Phase 3 (remaining work)
**Status:** Planning

---

## Overview

The current practice generation system sends only `concept.title`, `concept.definition`, and `concept.why_it_works` to the AI. This produces generic questions with no grounding in the actual course material (tutorial stories, summaries) that students have already studied.

This plan implements a RAG system using PostgreSQL's `pgvector` extension. When a student requests practice for a concept, the system retrieves the most semantically relevant content chunks from that concept and injects them into the AI prompt — replacing the current thin context with rich, course-grounded material.

**Resume alignment:** "Delivered AI-personalized practice system at $0.02/student/month, by implementing RAG with vector database, learning style classification, PostgreSQL-backed response caching."

---

## Architecture Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Vector database | PostgreSQL + pgvector | Already on PostgreSQL (Render); avoids adding a new infrastructure dependency |
| Embedding model | `openai/text-embedding-3-small` via OpenRouter | Consistent with existing OpenRouter routing; 1536 dimensions; ~$0.02/million tokens |
| Embedding dimensions | 1536 | Matches `text-embedding-3-small` output |
| Chunk types | 5 per concept (see below) | Covers all meaningful content; excludes quiz questions to avoid practice duplication |
| Retrieval scope | Within-concept only | Each practice request is for a specific concept; cross-concept retrieval not needed |
| top-k | 4 | Out of 5 possible chunks; ranking by cosine similarity gives learning-style-aware retrieval for free |
| Prompt strategy | Replace (not augment) | Retrieved chunks replace current `definition + why_it_works` context entirely |
| Embedding trigger | Publish-time (auto) + backfill script (manual) | Auto ensures new courses are always ready; script enables testing without republishing |
| Publish failure handling | Silent log, continue | Embedding failure must not roll back a successful publish |
| Prisma + pgvector | `Unsupported("vector(1536)")` + `$queryRaw` | Prisma has no native pgvector support; raw SQL used only in EmbeddingRepository |

### Chunk Types Embedded Per Concept

| Chunk type | Source field | Learning style affinity |
|---|---|---|
| `definition` | `Concept.definition` | VERBAL |
| `why_it_works` | `Concept.why_it_works` | VERBAL |
| `tutorial_good` | `Tutorial.good_story` | SCENARIO / VISUAL |
| `tutorial_bad` | `Tutorial.bad_story` | SCENARIO / VISUAL |
| `summary` | `Summary.content` | VERBAL |

Quiz questions and explanations are intentionally excluded to avoid generating practice questions that duplicate existing quizzes.

### Retrieval Query

The query vector is built from: `"{LEARNING_STYLE} practice questions for {concept.title}"`

This means VISUAL/SCENARIO learners naturally retrieve story-heavy chunks; VERBAL learners retrieve definition/summary chunks — without any explicit conditional logic.

---

## Sessions

### Session 1 — Foundation (Phases A + B)

**Scope:** Infrastructure + AI embedding capability. No business logic, no DB queries. Fast, low risk.
**Deliverable:** A working `generateEmbedding()` call verifiable in isolation.

---

#### Phase A: Infrastructure

**Feature:** Upgrade the local PostgreSQL container to support the `vector` type and activate the extension in the database schema.

**Changes:**

| File | Change |
|---|---|
| `docker-compose.yml` | Swap image `postgres:16-alpine` → `pgvector/pgvector:pg16` |
| `prisma/schema.prisma` | Add `Concept_embedding` model (see below) |
| New Prisma migration | `CREATE EXTENSION IF NOT EXISTS vector` + create `concept_embeddings` table |

**`Concept_embedding` schema:**

```
model Concept_embedding {
  id         Int                    @id @default(autoincrement())
  concept_id Int
  chunk_type String                 // "definition" | "why_it_works" | "tutorial_good" | "tutorial_bad" | "summary"
  content    String                 // raw text that was embedded
  embedding  Unsupported("vector(1536)")
  created_at DateTime               @default(now())
  updated_at DateTime               @updatedAt
  concept    Concept                @relation(fields: [concept_id], references: [id], onDelete: Cascade)

  @@unique([concept_id, chunk_type])
  @@index([concept_id])
}
```

**Notes:**
- Render PostgreSQL ships with pgvector available — `CREATE EXTENSION` activates it
- The `@@unique([concept_id, chunk_type])` constraint enables upsert semantics (re-embedding a concept replaces existing chunks cleanly)
- `onDelete: Cascade` ensures embeddings are cleaned up if a concept is deleted

---

#### Phase B: Embedding Capability in AI Layer

**Feature:** Extend the AI provider abstraction to support generating vector embeddings, routed through OpenRouter using `openai/text-embedding-3-small`.

**Changes:**

| File | Change |
|---|---|
| `src/services/ai/AIProvider.ts` | Add `generateEmbedding(text: string): Promise<number[]>` to interface |
| `src/services/ai/OpenRouterProvider.ts` | Implement `generateEmbedding()` using OpenAI embeddings endpoint via OpenRouter |
| `src/services/ai/AIProviderFactory.ts` | Add `generateEmbedding` stub to `MockProvider` (returns fixed 1536-dim zero vector) |

**Notes:**
- `AnthropicProvider` and `OpenAIProvider` do not need changes — embeddings are OpenRouter-only
- `MockProvider` stub is essential for all downstream tests to work without hitting the API
- Environment variable: `OPENROUTER_EMBEDDING_MODEL` (default: `openai/text-embedding-3-small`)

---

### Session 2 — Core RAG Engine (Phases C + D)

**Scope:** Embedding storage, retrieval, and the backfill script. The meaty technical session — raw SQL cosine queries, chunk building, full test coverage.
**Deliverable:** `npm run embed:backfill -- --moduleId 1` runs successfully and stores vectors in the DB.

---

#### Phase C: Embedding Storage & Retrieval

**Feature:** Persist concept content as labelled vector chunks and retrieve the most semantically relevant ones for a given concept + learning-style query.

**New files:**

| File | Responsibility |
|---|---|
| `src/repositories/EmbeddingRepository.ts` | `upsertChunk()`, `findSimilarChunks()` |
| `src/services/EmbeddingService.ts` | `embedConcept()`, `embedModule()` |

**`EmbeddingRepository` methods:**

- `upsertChunk(conceptId, chunkType, content, embedding[])` — inserts or replaces a chunk using the `@@unique` constraint
- `findSimilarChunks(conceptId, queryEmbedding[], topK)` — `$queryRaw` using pgvector cosine distance operator `<=>`, filtered to `concept_id`, ordered by distance, limited to `topK`

**`EmbeddingService` methods:**

- `embedConcept(conceptId)` — fetches concept with `{ tutorials: true, summary: true }`, builds 5 text chunks, calls `generateEmbedding()` for each, stores all via `EmbeddingRepository.upsertChunk()`
- `embedModule(moduleId)` — fetches all concept IDs for the module, calls `embedConcept()` for each in sequence

**Test coverage:**

- Unit: chunk text construction for each of the 5 types
- Unit: `embedModule()` calls `embedConcept()` for each concept
- Integration: `upsertChunk()` stores a row; re-upsert replaces it
- Integration: `findSimilarChunks()` returns top-k results ordered by cosine distance

---

#### Phase D: Backfill Script

**Feature:** CLI tool to manually trigger embedding generation for existing modules — enables testing without publishing a new course, and supports future re-embedding if the embedding model changes.

**New files:**

| File | Responsibility |
|---|---|
| `scripts/embedBackfill.ts` | CLI entry point |

**New npm script:**

```
"embed:backfill": "npx tsx scripts/embedBackfill.ts"
```

**Usage:**

```bash
npm run embed:backfill -- --moduleId 1    # embed a single module
npm run embed:backfill -- --all           # embed all published modules
```

**Behaviour:**
- Reads `DATABASE_URL` and `OPENROUTER_API_KEY` from `.env`
- Instantiates `EmbeddingService` directly (no Express server needed)
- Logs progress per concept: `Embedding concept 3 (Cardiorespiratory Fitness)... done`
- On per-concept error: logs warning and continues to next concept

---

### Session 3 — Wire Everything Together (Phases E + F)

**Scope:** Two small targeted changes to existing services. Both are integration points. Testing here validates the full end-to-end flow.
**Deliverable:** Publish a course → chunks auto-embedded → practice request → retrieved chunks visible in AI prompt → personalized questions returned.

---

#### Phase E: Publish-Time Auto-Embedding

**Feature:** Automatically generate and store embeddings for all concepts when a teacher publishes a course, so the RAG system is ready immediately after publish with no manual steps.

**Changes:**

| File | Change |
|---|---|
| `src/services/CourseService.ts` | Call `EmbeddingService.embedModule(moduleId)` after `$transaction` completes |

**Behaviour:**
- Runs **outside** the publish `$transaction` — embedding failure never rolls back a successful publish
- On failure: `console.warn('Embedding failed for module X:', err)` and continue
- `EmbeddingService` is injected into `CourseService` constructor (consistent with existing DI pattern in `app.ts`)

**Test coverage:**
- Integration: publish a course → `Concept_embedding` rows exist in DB for all concepts

---

#### Phase F: RAG-Augmented Practice Generation

**Feature:** Replace the current thin AI prompt context with semantically retrieved content chunks, making generated practice questions grounded in the actual course material students have studied.

**Changes:**

| File | Change |
|---|---|
| `src/services/PracticeGeneratorService.ts` | Build query vector, retrieve top-4 chunks, replace prompt context |
| `src/app.ts` | Inject `EmbeddingRepository` into `PracticeGeneratorService` |

**New flow inside `generatePractice()`:**

```
1. Verify concept exists
2. Get user's learning style
3. Check AI_practice_cache (unchanged)
4. [NEW] Build query: "{LEARNING_STYLE} practice questions for {concept.title}"
5. [NEW] Call generateEmbedding(query) → queryVector
6. [NEW] Call EmbeddingRepository.findSimilarChunks(conceptId, queryVector, 4) → chunks[]
7. [NEW] Format chunks as labelled sections for the prompt
8. Call AI with RAG-augmented prompt (chunks replace definition + why_it_works)
9. Store in cache (unchanged)
10. Fallback to existing quizzes on AI failure (unchanged)
```

**Prompt context format (replacing the old two-field context):**

```
The following is course material the student has already studied.
Use it as the basis for your practice questions.

[definition]
{content}

[tutorial_good]
{content}

[tutorial_bad]
{content}
...
```

**Fallback behaviour:** If `findSimilarChunks()` returns zero results (embeddings not yet generated for this concept), fall back to the current `definition + why_it_works` context so practice generation still works for older content.

**Test coverage:**
- Unit: prompt construction with retrieved chunks
- Unit: fallback to definition + why_it_works when no chunks found
- Integration: full flow — concept with embeddings → practice request → AI called with chunk context

---

## File Map (all changes across all sessions)

### New files

```
src/
  repositories/
    EmbeddingRepository.ts
  services/
    EmbeddingService.ts

scripts/
  embedBackfill.ts

prisma/migrations/
  YYYYMMDD_add_pgvector/
    migration.sql
```

### Modified files

```
docker-compose.yml                          Phase A
prisma/schema.prisma                        Phase A
src/services/ai/AIProvider.ts               Phase B
src/services/ai/OpenRouterProvider.ts       Phase B
src/services/ai/AIProviderFactory.ts        Phase B
src/services/CourseService.ts               Phase E
src/services/PracticeGeneratorService.ts    Phase F
src/app.ts                                  Phase F (DI wiring)
package.json                                Phase D (new script)
```

### Updated docs (after implementation)

```
CLAUDE.md                                   Update Phase 3 status: fully done
docs/BookAction_Technical_Design_v4.md      Add Concept_embedding model, RAG flow
```

---

## Cost Estimate

| Operation | Model | Tokens | Cost |
|---|---|---|---|
| Embed 1 concept (5 chunks × ~100 tokens) | text-embedding-3-small | ~500 | ~$0.00001 |
| Embed a 10-concept module | text-embedding-3-small | ~5,000 | ~$0.0001 |
| Embed query per practice request | text-embedding-3-small | ~20 | ~$0.000001 |
| Practice generation (AI call) | gpt-4o-mini | ~800 | ~$0.0002 |

At 100 students × 10 practice sessions/month = 1,000 requests. With 24h cache hitting ~80% of requests, ~200 AI calls/month ≈ **$0.04/month total** or **$0.0004/student/month**. Well within the "$0.02/student/month" resume target.
