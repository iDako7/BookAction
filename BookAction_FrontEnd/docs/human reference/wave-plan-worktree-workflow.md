# Stream Plan & Worktree Workflow

## Dependency Graph

```
Stream A (Student Learning Path):
  Phase 1 (Routes + Learning Style) → Phase 2 (AI Practice)

Stream B (Teacher Portal):
  Phase 3 (Teacher Layout) → Phase 4 (Students + Reports)
                            → Phase 5 (Course Pipeline)

Streams A and B are fully independent — no cross-stream blocking.
```

## Execution Streams

| Stream | Phase | Depends on | Starts when |
|--------|-------|------------|-------------|
| **A** | Phase 1 (Routes + Learning Style) | — | Now |
| **A** | Phase 2 (AI Practice) | Phase 1 merged | Phase 1 complete |
| **B** | Phase 3 (Teacher Layout) | — | Now |
| **B** | Phase 4 (Students + Reports) | Phase 3 merged | Phase 3 complete |
| **B** | Phase 5 (Course Pipeline) | Phase 3 merged | Phase 3 complete |

Phase 4 and Phase 5 are independent of each other and run concurrently within Stream B.

At peak parallelism (if timings overlap): up to 3 worktrees — Phase 2 + Phase 4 + Phase 5.

## Worktree Agent Structure

```
Orchestrator (main conversation)
 │
 ├─ Stream A
 │   ├─ Worktree Agent: Phase 1     ← isolation: "worktree"
 │   │   Branch: feature/route-migration-learning-style
 │   │   1. npm install
 │   │   2. Write tests (TDD red)
 │   │   3. Implement (TDD green)
 │   │   4. Commit → merge to main
 │   │
 │   └─ Worktree Agent: Phase 2     ← starts after Phase 1 merges
 │       Branch: feature/ai-practice
 │       1. npm install
 │       2. Write tests (TDD red)
 │       3. Implement (TDD green)
 │       4. Commit → merge to main
 │
 └─ Stream B
     ├─ Worktree Agent: Phase 3     ← runs in parallel with Stream A
     │   Branch: feature/teacher-layout-dashboard
     │   1. npm install
     │   2. Write tests (TDD red)
     │   3. Implement (TDD green)
     │   4. Commit → merge to main
     │
     ├─ Worktree Agent: Phase 4     ← starts after Phase 3 merges
     │   Branch: feature/teacher-students-reports
     │   (runs concurrently with Phase 5)
     │
     └─ Worktree Agent: Phase 5     ← starts after Phase 3 merges
         Branch: feature/teacher-course-pipeline
         (runs concurrently with Phase 4)
```

Each stream progresses independently. When a phase completes and merges,
the next phase(s) in that stream start immediately — no waiting for the other stream.

## Stream A Branches

- `feature/route-migration-learning-style` — Phase 1 (in progress)
- `feature/ai-practice` — Phase 2 (after Phase 1)

## Stream B Branches

- `feature/teacher-layout-dashboard` — Phase 3
- `feature/teacher-students-reports` — Phase 4 (after Phase 3)
- `feature/teacher-course-pipeline` — Phase 5 (after Phase 3)

## Merge Steps

Each stream merges independently to `main` as its phases complete:

```bash
# Stream A — merge Phase 1 when done
git checkout main && git merge feature/route-migration-learning-style

# Stream A — merge Phase 2 when done
git checkout main && git merge feature/ai-practice

# Stream B — merge Phase 3 when done
git checkout main && git merge feature/teacher-layout-dashboard

# Stream B — merge Phase 4 and Phase 5 when done (order doesn't matter)
git checkout main && git merge feature/teacher-students-reports
git checkout main && git merge feature/teacher-course-pipeline
```
