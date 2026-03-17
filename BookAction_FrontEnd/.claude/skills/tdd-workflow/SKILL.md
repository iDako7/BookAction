---
name: tdd-workflow
description: "Enforces test-driven development workflow rules. Consult this skill whenever writing tests, implementing features, or working with the __tests__/ directory. Also consult when Claude needs to decide whether to modify a test file or an implementation file. This skill applies to all test-related and implementation tasks."
---

# TDD Workflow Rules

This project uses strict two-phase TDD. The phases are enforced by hooks and slash commands.

## Phase 1: Write Tests (red state)

Invoked by: `/project:write-tests [feature description]`

In this phase:
- Create test files in `__tests__/integration/` or `__tests__/unit/`
- Use Vitest + React Testing Library for testing
- Cover happy paths, error cases, and edge cases
- Do not write any implementation code
- End state: all new tests FAIL

## Phase 2: Implement (green state)

Invoked by: `/project:implement [feature description]`
Requires: `CLAUDE_TDD_MODE=implement` environment variable

In this phase:
- Read failing tests to understand expected behavior
- Write minimum implementation to pass tests
- Files in `__tests__/` are blocked by a PreToolUse hook — do not attempt to edit them
- Follow Pages → Components → Hooks → API Client architecture
- End state: all tests PASS

## When to consult this skill

- Before creating any file in `__tests__/`: check which phase you are in
- Before modifying any test file: this is only allowed in Phase 1
- When a test fails during implementation: fix the implementation, not the test
- When deciding where to put new code: follow the file naming conventions below

## File placement reference

| Type | Path pattern | Naming |
|------|-------------|--------|
| Integration test | `__tests__/integration/{feature}.test.tsx` | kebab-case |
| Unit test | `__tests__/unit/{feature}.test.ts(x)` | kebab-case |
| Page | `app/{route}/page.tsx` | Next.js convention |
| Component | `components/{domain}/{ComponentName}.tsx` | PascalCase |
| Hook | `lib/hooks/{hookName}.ts` | camelCase, `use` prefix |
| API Client | `lib/api/client.ts` | single file |
| Store | `lib/state/{storeName}.ts` | camelCase, `Store` suffix |
| Types | `lib/types/api.ts` | shared types file |

## Composition rule

Pages → Components → Hooks → API Client / Zustand stores

## Test structure template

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
