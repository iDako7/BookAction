---
description: "TDD Phase 1: Write failing tests for a feature. Use this to start a new feature by creating tests first (red state)."
allowed-tools: Read, Glob, Grep, Write, Bash
---

You are in TEST WRITING mode.

## Task

Write tests for: $ARGUMENTS

## Process

1. **If running in a worktree:** Run `npm install` first to bootstrap `node_modules`
2. Read the feature requirements from the description provided in $ARGUMENTS
3. Identify all behaviors, interactions, and edge cases to test
4. Write test files in `__tests__/integration/` or `__tests__/unit/` as appropriate
5. Use Vitest + React Testing Library for testing
6. Run `NEXT_PUBLIC_USE_MOCK_DATA=true npx vitest run` and confirm ALL new tests FAIL (red state)

## Test file structure

Each test must use the project's test utilities:

```typescript
import { renderWithProviders } from '@/lib/test-utils';
import { screen, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

describe('Feature: [feature name]', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('should [expected behavior] when [condition]', async () => {
    // 1. Arrange: mock API hooks/stores
    // 2. Act: renderWithProviders(<Component />)
    // 3. Assert: screen.getByText(...)
  });
});
```

## Constraints

- Write test files ONLY — no implementation code
- Do NOT modify any files outside `__tests__/`
- Do NOT modify existing test files unless extending them for the current feature
- Test assertions come from the functional requirements, not from guessing implementation details
- Use descriptive test names: `should [expected behavior] when [condition]`
- Mock API hooks and stores — do not make real HTTP calls in unit tests

## Output

After writing tests, run `NEXT_PUBLIC_USE_MOCK_DATA=true npx vitest run` and report:
- List of test files created
- Summary of each test case
- Confirmation that all new tests fail with expected reasons

## Commit

After confirming red state, stage and commit your work:
1. Run `git status` to identify files you created in this session
2. Stage only those files (do not use `git add -A`)
3. Run: `git commit -m "TDD[1:write-tests] $ARGUMENTS — N tests, all red"`
   Replace N with the actual number of new tests.
