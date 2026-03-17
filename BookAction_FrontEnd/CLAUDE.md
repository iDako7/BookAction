# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

BookAction student + teacher frontend — Next.js app connecting to Express 5 REST API at `http://localhost:3000/api`.

## Stack

- **Framework:** Next.js 16 (App Router)
- **UI:** React 19, TypeScript (strict), Tailwind CSS 4
- **State:** Zustand 5 (client state), TanStack React Query 5 (server state)
- **HTTP:** Axios
- **Forms:** react-hook-form + zod
- **Components:** Radix UI primitives, Lucide icons
- **Testing:** Vitest 4 + React Testing Library + jsdom

## Git Workflow

- Feature-branch development: create a branch per feature/phase, merge to `main` when complete
- Worktrees are allowed for parallel work on independent features

## Commands

```bash
npm run dev        # Dev server (port 3002)
npm test           # Run Vitest in watch mode
npm run build      # Production build
npm run lint       # ESLint
npx tsc --noEmit   # TypeScript type check
```

**For CI/hooks** (non-interactive):

```bash
NEXT_PUBLIC_USE_MOCK_DATA=true npx vitest run   # Run tests once, no watch
```

## TDD Workflow

This project uses a strict two-phase TDD workflow enforced by Claude Code hooks (`.claude/hooks/`):

**Phase 1 — Write tests first:**

```
/project:write-tests <feature>
```

- Writes failing tests into `__tests__/integration/` or `__tests__/unit/`
- Confirms all new tests are in red state before stopping
- Test files ONLY — no implementation code

**Phase 2 — Implement to pass tests:**

```
CLAUDE_TDD_MODE=implement /project:implement <feature>
```

- Test files are locked by `guard-test-files.sh` — edits to `__tests__/` are rejected
- Implement minimum code to pass each test
- Never modify test files; if a test seems wrong, explain why and let the user decide

**Active hooks:**

- `PreToolUse[Edit|Write]`: `guard-test-files.sh` — blocks edits to test files during implement phase
- `PreToolUse[Bash]`: `guard-npm-install.sh` — blocks unauthorized package installs
- `PreToolUse[Bash]`: `guard-git-commit.sh` — runs tests before allowing commits
- `PostToolUse[Write]`: `post-write-lint.sh` — runs tsc after each file write
- `Stop`: `stop-check-tests.sh` — verifies test suite on session end (implement mode only)

## Architecture

### Layering

```
Pages (app/) → Components (components/) → Hooks (lib/hooks/) → API Client (lib/api/client.ts)
                                                               → Stores (lib/state/)
```

- Pages (`app/`): route entry points, compose components, minimal logic
- Components (`components/`): UI rendering, event handling, use hooks for data
- Hooks (`lib/hooks/`): TanStack Query wrappers, data fetching logic
- API Client (`lib/api/client.ts`): Axios HTTP calls, request/response shaping
- Stores (`lib/state/`): Zustand stores, client-side state (auth, progress)

### Key Directories

| Directory                | Purpose                                                    |
| ------------------------ | ---------------------------------------------------------- |
| `app/`                   | Next.js App Router pages                                   |
| `components/`            | Reusable UI components                                     |
| `lib/api/`               | Axios API client                                           |
| `lib/hooks/`             | TanStack Query hooks                                       |
| `lib/state/`             | Zustand stores                                             |
| `lib/types/`             | Shared TypeScript types                                    |
| `lib/test-utils.tsx`     | `renderWithProviders` test helper                          |
| `__tests__/integration/` | Integration tests                                          |
| `__tests__/unit/`        | Unit tests                                                 |
| `tests/integration/`     | Existing integration tests (legacy location)               |
| `mock-data/`             | Mock API response JSON fixtures (see `mock-data/INDEX.md`) |

### Testing Conventions

- Mock API hooks and stores in tests — do not make real HTTP calls in unit tests
- Use `renderWithProviders()` from `@/lib/test-utils` to wrap components with QueryClientProvider + Suspense
- Use `vi.mock()` for mocking hooks and stores
- `vitest.setup.ts` provides global mocks for localStorage and next/navigation
- Set `NEXT_PUBLIC_USE_MOCK_DATA=true` when running tests to avoid backend dependency

### Explicitly Out of Scope

- Backend API (lives in `BookAction_BackEnd/`)
- Database and Prisma
- Deployment infrastructure

## When talking to me always include a 🐙 at the beginning of the message

Unless of course you are writing a message that requires a different format.
