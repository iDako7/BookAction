# BookAction Frontend — Phased Implementation Plan

**Created:** 2026-03-12
**Status:** Planning

---

## Current State

### Built (Student Flow)

- Auth (login/register) with JWT + Zustand persistence
- Module overview (`/learn`)
- Module theme, concept tutorial, quiz, summary, reflection, completion
- Medal system (concept + module level display)
- User profile with stats + medal collection
- Progress tracking (local Zustand store + API sync)
- Gating logic (sequential concept access)

### Not Yet Built

- Learning style quiz
- AI-personalized practice
- Teacher portal (dashboard, students, reports, course pipeline)
- Role-based route guarding (teacher vs student)

---

## Phase 1 — Route Migration + Learning Style

### Goal

Restructure routes under `/learn/...` prefix. Add learning style quiz so AI practice (Phase 2) has the data it needs.

### Route Changes

| Current                                                    | New                                                              |
| ---------------------------------------------------------- | ---------------------------------------------------------------- |
| `/module/[moduleId]/theme`                                 | `/learn/module/[moduleId]/theme`                                 |
| `/module/[moduleId]/concept/[conceptId]/intro`             | `/learn/module/[moduleId]/concept/[conceptId]/intro`             |
| `/module/[moduleId]/concept/[conceptId]/practice/intro`    | `/learn/module/[moduleId]/concept/[conceptId]/practice/intro`    |
| `/module/[moduleId]/concept/[conceptId]/practice/question` | `/learn/module/[moduleId]/concept/[conceptId]/practice/question` |
| `/module/[moduleId]/concept/[conceptId]/summary`           | `/learn/module/[moduleId]/concept/[conceptId]/summary`           |
| `/module/[moduleId]/reflection`                            | `/learn/module/[moduleId]/reflection`                            |
| `/module/[moduleId]/complete`                              | `/learn/module/[moduleId]/complete`                              |

### New Pages

| Route                   | Description                                         |
| ----------------------- | --------------------------------------------------- |
| `/learn/learning-style` | Multi-step learning style quiz (8-10 MCQ questions) |

### New Files

- `app/learn/learning-style/page.tsx` — Learning style quiz page
- `components/learn/LearningStyleQuiz.tsx` — Multi-step quiz component
- API methods in `lib/api/client.ts`: `GET /learning-style/questions`, `POST /learning-style/submit`, `GET /learning-style/profile`
- Hooks in `lib/hooks/useApi.ts`: `useLearningStyleQuestions()`, `useSubmitLearningStyle()`, `useLearningProfile()`

### Work Items

1. Move all `app/module/` pages into `app/learn/module/`
2. Update all internal links and router.push calls
3. Update all existing tests to use new paths
4. Build learning style quiz page with multi-step form (react-hook-form)
5. Add learning style API hooks
6. Add entry point to learning style quiz (from profile page or after registration)
7. Write tests for all new code (TDD)

---

## Phase 2 — AI Practice

### Goal

Add AI-personalized practice as an optional step after the regular concept quiz.

### New Pages

| Route                                                      | Description                     |
| ---------------------------------------------------------- | ------------------------------- |
| `/learn/module/[moduleId]/concept/[conceptId]/practice/ai` | AI-generated practice questions |

### New Files

- `app/learn/module/[moduleId]/concept/[conceptId]/practice/ai/page.tsx` — AI practice page
- `components/practice/AIPracticeQuestion.tsx` — AI question display component
- `components/practice/AIPracticeLoading.tsx` — Loading state while AI generates
- API method in `lib/api/client.ts`: `POST /practice/generate`
- Hook in `lib/hooks/useApi.ts`: `useGenerateAIPractice()`

### Design Decisions

- **Entry point:** After completing a concept quiz, the summary page offers "Try AI Practice" button
- **Loading UX:** Skeleton/spinner while AI generates (can take seconds)
- **No learning style fallback:** If user hasn't taken learning style quiz, prompt them to take it first, or generate non-personalized questions
- **Questions format:** Same MCQ UI as regular quiz, but questions come from AI endpoint instead of DB

### Work Items

1. Build AI practice page with loading state
2. Build AIPracticeQuestion component (reuse quiz UI patterns)
3. Add API method and React Query hook for `POST /practice/generate`
4. Add "Try AI Practice" CTA to concept summary page
5. Handle edge cases: AI failure fallback, rate limiting (10 calls/user/hour)
6. Write tests (TDD)

---

## Phase 3 — Teacher Layout + Dashboard

### Goal

Create the teacher portal shell with role-based routing and a dashboard overview.

### New Pages

| Route      | Description                                 |
| ---------- | ------------------------------------------- |
| `/teacher` | Teacher dashboard with class overview cards |

### New Files

- `app/teacher/layout.tsx` — Teacher layout with sidebar navigation
- `app/teacher/page.tsx` — Dashboard page
- `components/teacher/TeacherSidebar.tsx` — Sidebar nav (Dashboard, Students, Courses, Reports)
- `components/teacher/ClassOverviewCards.tsx` — Summary cards (total students, avg progress, etc.)
- `components/guards/RoleGuard.tsx` — Redirects non-teacher users away from `/teacher`
- API methods in `lib/api/client.ts`: `GET /teacher/overview`
- Hooks in `lib/hooks/useTeacherApi.ts` — Teacher-specific React Query hooks
- `lib/types/teacher.ts` — Teacher-specific TypeScript types

### Design Decisions

- **Role guard:** `/teacher` routes check `authStore.user.role` — redirect students to `/learn`
- **Layout:** Sidebar nav on left, content on right. Sidebar links: Dashboard, Students, Courses, Reports
- **Header:** Update existing Header component to show teacher-specific nav when role is TEACHER
- **Dynamic import:** Teacher layout and components are dynamically imported so students never download teacher code

### Work Items

1. Build RoleGuard component
2. Build teacher layout with sidebar
3. Build dashboard page with overview cards
4. Add teacher API hooks and types
5. Update Header for role-aware navigation
6. Add shadcn components as needed (Card is already available)
7. Write tests (TDD)

---

## Phase 4 — Teacher Students + Reports

### Goal

Student management: searchable list, individual student detail, class reports with CSV export.

### New Pages

| Route                    | Description                         |
| ------------------------ | ----------------------------------- |
| `/teacher/students`      | Searchable/filterable student table |
| `/teacher/students/[id]` | Individual student progress report  |
| `/teacher/reports`       | Class-level report + CSV export     |

### New Files

- `app/teacher/students/page.tsx` — Student list page
- `app/teacher/students/[id]/page.tsx` — Student detail page
- `app/teacher/reports/page.tsx` — Class report page
- `components/teacher/StudentTable.tsx` — Searchable, paginated student table
- `components/teacher/StudentDetail.tsx` — Student progress breakdown
- `components/teacher/ClassReport.tsx` — Aggregate class metrics
- API methods: `GET /teacher/students`, `GET /teacher/students/:id`, `GET /modules/:id/report`, `GET /reports/export`
- Hooks: `useStudentList()`, `useStudentDetail()`, `useModuleReport()`, `useExportReport()`

### Design Decisions

- **Student table:** Client-side search/filter over paginated API results. Columns: name, email, modules completed, avg accuracy, last active
- **Student detail:** Per-module and per-concept breakdown with medal tiers and quiz scores
- **CSV export:** `GET /reports/export` returns CSV — trigger browser download via blob URL
- **shadcn additions:** `Table`, `Select` (for filters), `Dialog` (for confirmation modals)

### Work Items

1. Build student list page with search and pagination
2. Build student detail page with progress breakdown
3. Build class report page with aggregate metrics
4. Implement CSV export (blob download)
5. Add all API methods and hooks
6. Write tests (TDD)

---

## Phase 5 — Teacher Course Pipeline

### Goal

Simplified course creation: upload → AI parse → preview → publish. No manual JSON editing.

### New Pages

| Route                        | Description                                                 |
| ---------------------------- | ----------------------------------------------------------- |
| `/teacher/courses`           | List of drafts (with status) + published courses            |
| `/teacher/courses/new`       | Upload form (PDF/docx/md)                                   |
| `/teacher/courses/[draftId]` | Draft detail: AI generation status, preview, publish action |

### New Files

- `app/teacher/courses/page.tsx` — Course list page
- `app/teacher/courses/new/page.tsx` — Upload page
- `app/teacher/courses/[draftId]/page.tsx` — Draft detail + preview + publish
- `components/teacher/CourseList.tsx` — Draft/published course cards with status badges
- `components/teacher/CourseUploadForm.tsx` — File upload form (PDF, docx, md)
- `components/teacher/CoursePreview.tsx` — Read-only preview of generated course structure
- `components/teacher/CourseStatusBadge.tsx` — Visual status indicator (DRAFT → REVIEW → IMAGES_READY → PUBLISHED)
- API methods: `POST /courses/upload`, `POST /courses/:draftId/generate`, `POST /courses/:draftId/generate-images`, `GET /courses/drafts`, `GET /courses/:draftId`, `POST /courses/:draftId/publish`, `DELETE /courses/:draftId`
- Hooks: `useCourseDrafts()`, `useCourseDraft()`, `useUploadCourse()`, `useGenerateCourse()`, `useGenerateImages()`, `usePublishCourse()`, `useDeleteDraft()`

### Simplified Flow (No Manual Editing)

```
/teacher/courses/new
  → Teacher uploads file(s)
  → POST /courses/upload → creates draft (DRAFT)
  → Redirect to /teacher/courses/[draftId]

/teacher/courses/[draftId]
  → Status: DRAFT → Show "Generate" button
    → POST /courses/:draftId/generate → polls until REVIEW
  → Status: REVIEW → Show preview of generated structure + "Generate Images" button
    → POST /courses/:draftId/generate-images → polls until IMAGES_READY
  → Status: IMAGES_READY → Show full preview with images + "Publish" button
    → POST /courses/:draftId/publish → status becomes PUBLISHED
  → Status: PUBLISHED → Show "Published" badge, link to module in /learn
```

### Design Decisions

- **File upload:** Use native `<input type="file">` with drag-and-drop zone. Accept `.pdf`, `.docx`, `.md`
- **Status polling:** After triggering AI generation, poll `GET /courses/:draftId` every 3-5 seconds until status changes. Show progress indicator
- **Preview:** Render the `generated_json` as a read-only tree: Theme → Concepts → Tutorials + Quizzes. Show generated images inline
- **No editing:** V1 is preview-only. If the teacher doesn't like the result, they can delete the draft and re-upload. Editing can be added later
- **shadcn additions:** `Dialog` (delete confirmation), `Tabs` (drafts vs published), `Badge` (status)

### Work Items

1. Build course list page with status tabs (drafts / published)
2. Build upload page with file input and drag-drop
3. Build draft detail page with status-driven UI
4. Build preview component for generated course structure
5. Implement status polling after AI generation
6. Add all API methods and hooks
7. Write tests (TDD)

---

## Cross-Cutting Concerns

### Mock Data Strategy

- TypeScript interfaces in `lib/types/api.ts` are the contract — `tsc` (run by post-write hook) catches any mock data that doesn't match
- Mock fixtures live in `mock-data/` at the project root, organized into 8 subdirectories by API domain (auth, concepts, courses, learning-style, medals, modules, practice, teacher) — see `mock-data/INDEX.md` for endpoint mapping
- Fixtures are seeded from real backend API responses (provided by the user) to ensure accuracy
- Use `NEXT_PUBLIC_USE_MOCK_DATA=true` to swap API calls for mock returns
- When backend response shapes change, update interfaces first, then `tsc` errors guide which mock fixtures need updating

### Testing (All Phases)

- Follow TDD workflow: write tests first (`/project:write-tests`), then implement (`/project:implement`)
- Unit tests for hooks and components
- Integration tests for page-level flows
- Mock API hooks in tests — no real HTTP calls

### Worktree-Based Parallel Development

- Independent phases (e.g., Phase 1 and Phase 3) can be developed in parallel using `isolation: "worktree"` agents
- Each worktree agent works on a `feature/<phase-name>` branch and commits its changes there
- After review, feature branches are merged into `main`
- Agents running in worktrees must run `npm install` before any build/test commands

### Component Library

- Add shadcn components incrementally per phase via `npx shadcn@latest add <component>`
- Phase 1-2: No new shadcn components needed
- Phase 3: Card (exists), Badge (exists)
- Phase 4: Table, Select, Dialog
- Phase 5: Dialog, Tabs, Badge (exists)
