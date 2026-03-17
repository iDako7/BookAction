# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

BookAction is an adaptive learning platform that delivers personalized educational content (modules, concepts, quizzes, AI-generated practice questions) tailored to each student's learning style. It includes a teacher portal for course creation and class management.

This is a monorepo with two sub-projects, each with its own `CLAUDE.md`:

| Sub-project | Path | Description |
|---|---|---|
| **Backend** | `BookAction_BackEnd/` | Express 5 REST API, PostgreSQL + Prisma, AI provider layer |
| **Frontend** | `BookAction_FrontEnd/` | Next.js 16 App Router, Zustand, TanStack Query |

## Stack

- **Backend:** Node.js 20 + TypeScript (ESM), Express 5, Prisma 7, PostgreSQL + pgvector, JWT auth
- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Zustand 5, TanStack React Query 5, Vitest
- **AI:** Provider abstraction (OpenAI, Anthropic, OpenRouter) with mock fallback
- **Root:** Jest (integration tests spanning both projects)

## Commands

### Backend (`BookAction_BackEnd/`)

```bash
npm run dev                # Dev server (port 3000)
npm test                   # Jest test suite (tsc + jest)
npm run build              # Compile TS → dist/
npx tsc --noEmit           # Type check
npm run prisma:migrate     # Run DB migrations
npm run prisma:studio      # Prisma Studio UI (port 5555)
npm run seed:demo          # Generate AI demo course (3-5 min)
npm run embed:backfill     # Generate vector embeddings for RAG
```

### Frontend (`BookAction_FrontEnd/`)

```bash
npm run dev                                          # Dev server (port 3002)
npm test                                             # Vitest watch mode
NEXT_PUBLIC_USE_MOCK_DATA=true npx vitest run        # Tests once (CI/hooks)
npm run build                                        # Production build
npm run lint                                         # ESLint
npx tsc --noEmit                                     # Type check
```

### Root

```bash
npm test                   # Jest (root-level cross-project tests)
npx tsc --noEmit           # Type check (root tsconfig)
```

## TDD Workflow

This project uses a strict two-phase TDD workflow enforced by Claude Code hooks (`.claude/hooks/`):

**Phase 1 — Write tests first:**
```
/project:write-tests <feature>
```
- Writes failing integration tests into `__tests__/integration/`
- Confirms all new tests are in red state before stopping
- Test files ONLY — no implementation code

**Phase 2 — Implement to pass tests:**
```
/project:implement <feature>
```
- Test files are locked by `guard-test-files.sh` — edits to `__tests__/` are rejected
- Implement minimum code to pass each test
- Never modify test files; if a test seems wrong, explain why and let the user decide

**Active hooks:**
- `PreToolUse[Edit|Write]`: `guard-test-files.sh` — blocks edits to test files during implement phase
- `PreToolUse[Bash]`: `guard-npm-install.sh` — blocks unauthorized package installs
- `PreToolUse[Bash]`: `guard-git-commit.sh` — runs tests before allowing commits
- `PostToolUse[Write]`: `post-write-lint.sh` — runs tsc after each file write
- `Stop`: `stop-check-tests.sh` — verifies test suite on session end

## Architecture

### Overall Data Flow

```
Browser → Next.js (port 3002) → /api proxy → Express (port 3000) → PostgreSQL
                                                    ↓
                                              AI Providers (OpenAI / Anthropic / OpenRouter)
```

### Backend Layering

```
Routes → Controllers → Services → Repositories → Prisma → PostgreSQL
                           ↓
                     AI Provider Layer (src/services/ai/)
```

### Frontend Layering

```
Pages (app/) → Components (components/) → Hooks (lib/hooks/) → API Client (lib/api/client.ts)
                                                               → Stores (lib/state/)
```

### Key Subsystems

- **AI Provider Factory** (`BookAction_BackEnd/src/services/ai/`): Pluggable providers selected by `AI_PROVIDER` env var. Supports text/JSON completion, vision (PDF→JSON), embeddings, and image generation.
- **Course Pipeline** (`BookAction_BackEnd/src/services/CourseService.ts`): PDF upload → vision extraction → Zod validation → teacher review → image generation → atomic publish (Module + Theme + Concepts + Tutorials + Quizzes + Summaries).
- **RAG Practice Generation** (`BookAction_BackEnd/src/services/PracticeGeneratorService.ts`): Learning-style-aware AI questions using pgvector similarity search, with 24h DB-backed cache.
- **Mock API Layer** (`BookAction_FrontEnd/lib/api/mock-interceptor.ts`): When `NEXT_PUBLIC_USE_MOCK_DATA=true`, intercepts Axios requests and returns fixtures from `mock-data/`.
- **Gating System** (`BookAction_FrontEnd/lib/hooks/useGating.ts`): Enforces sequential content access (theme → concept 1 → concept 2 → ...).
- **Auth Flow**: JWT access tokens (15 min) + HTTP-only refresh token cookies. Frontend Axios interceptor handles 401 → refresh → retry.

### Feature Phases

| Phase | Scope | Status |
|---|---|---|
| 1 | Medal system | Done |
| 2 | Teacher portal | Done |
| 3 | AI + learning style + practice (student backend) | Partial — RAG remaining |
| 4 | Course generation pipeline (teacher backend) | Done |
| 5 | Frontend | Done |
| 6 | Redis caching + deployment | Remaining |
