---
description: "TDD Phase 2: Implement code to make all failing tests pass. Test files are locked by a hook and cannot be modified."
allowed-tools: Read, Glob, Grep, Write, Edit, Bash
---

You are in IMPLEMENTATION mode.

## Task

Make all failing tests pass for: $ARGUMENTS

## Process

1. **If running in a worktree:** Run `npm install` first to bootstrap `node_modules`
2. Run `NEXT_PUBLIC_USE_MOCK_DATA=true npx vitest run` to see current failures
3. Read the failing test files to understand expected behavior
3. Implement the minimum code needed to pass each test
4. Follow Pages → Components → Hooks → API Client architecture
5. Run `NEXT_PUBLIC_USE_MOCK_DATA=true npx vitest run` after each meaningful change
6. Repeat until ALL tests pass

## Architecture rules

- Pages (`app/`): route entry points, compose components, minimal logic
- Components (`components/`): UI rendering, event handling, use hooks for data
- Hooks (`lib/hooks/`): TanStack Query wrappers, data fetching logic
- API Client (`lib/api/client.ts`): Axios HTTP calls, request/response shaping
- Stores (`lib/state/`): Zustand, client-side state (auth, progress)

## Constraints

- NEVER modify files in `__tests__/` — a hook blocks this and your edit will be rejected
- Do NOT add npm packages unless the task explicitly requires it
- Keep modules focused — no 300+ line files
- Hook functions return typed data matching your defined types

## If a test seems wrong

Explain why you think the test is incorrect and what behavior you expected. Do NOT attempt to modify the test. The user will decide whether to adjust the test in a separate session.

## Output

Run `NEXT_PUBLIC_USE_MOCK_DATA=true npx vitest run` one final time and report:
- Confirmation all tests pass
- List of files created or modified
- Any concerns about test correctness (if applicable)

## Commit

After all tests pass, stage and commit your work:
1. Run `git status` to identify files you created or modified in this session
2. Stage only those files (do not use `git add -A`)
3. Run: `git commit -m "TDD[2:implement] $ARGUMENTS — N tests pass"`
   Replace N with the actual total test count from the final test run.
