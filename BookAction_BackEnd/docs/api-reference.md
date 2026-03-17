# BookAction Backend — API Reference

> **Source of truth for frontend integration.** This document reflects the *actual implementation* as of the current codebase, not the PRD intent. See [§7 Not Yet Implemented](#7-not-yet-implemented) for features that are planned but absent from the current code.

---

## 1. Overview

**Base URL:** `http://localhost:3001` (dev) — no trailing slash
**Content-Type:** All requests and responses use `application/json` unless noted otherwise
**Date format:** ISO 8601 strings (e.g. `"2026-03-07T12:00:00.000Z"`)

The API serves a BC PHE curriculum delivery app. It provides module/concept learning flows, quiz answer submission, medal awards, learning style profiling, AI-generated practice questions, and a teacher analytics portal.

---

## 2. Authentication

### Token types

| Token | Type | Lifetime | Transport |
|-------|------|----------|-----------|
| Access token | JWT (signed) | 15 minutes | `Authorization: Bearer <token>` header |
| Refresh token | Opaque string | 7 days | `httpOnly` cookie named `refreshToken` |

### Access token payload

```json
{
  "userId": 1,
  "email": "user@example.com",
  "username": "alice",
  "role": "STUDENT"
}
```

### Refresh flow

`POST /api/auth/refresh` reads the `refreshToken` cookie automatically. Alternatively, the token can be sent in the request body as `{ "refreshToken": "..." }` (cookie takes precedence).

### Logout flow

`POST /api/auth/logout` invalidates the refresh token in the database **and** clears the cookie. Always call this on sign-out.

### Role values

`STUDENT` | `TEACHER` | `ADMIN`

### Frontend auth integration (Next.js App Router)

**Token storage:** Store the access token in memory (React state/context) — never `localStorage`. The refresh token is managed automatically via an `httpOnly` cookie.

**CORS:** The backend allows origins `http://localhost:3002` and `http://localhost:3000` with `credentials: true`. All frontend `fetch` calls must include `credentials: "include"`.

**Cookie settings:** `httpOnly`, `sameSite: "strict"`, `secure` in production only. In production the frontend and backend must share the same top-level domain (or use subdomains) for the cookie to be sent.

**Refresh interceptor pattern:**

1. Any API call returns `401` → call `POST /api/auth/refresh` (cookie sent automatically).
2. Receive a new access token → retry the original request.
3. If refresh also returns `401` → redirect to `/login` and clear in-memory auth state.

**Next.js middleware:** Since the access token lives in memory (not a cookie), server-side middleware cannot validate it. Use a lightweight `isLoggedIn` cookie (set client-side on login, cleared on logout) to let `middleware.ts` redirect unauthenticated users to `/login`. The actual JWT validation still happens on API calls.

**Role-based routing:** After login, check `user.role` from the response:
- `STUDENT` → redirect to `/learn`
- `TEACHER` or `ADMIN` → redirect to `/teacher`

The backend returns `403` for unauthorized role access on teacher routes.

---

## 3. Shared Response Conventions

| Route group | Success shape |
|-------------|---------------|
| **Auth routes** (`/api/auth`) | `{ success: boolean, message: string, data?: object }` |
| **All other routes** | Data object returned directly — **no wrapper** |

**Errors** (all routes):

```json
{ "error": "Human-readable message" }
```

HTTP status codes follow REST conventions: `200` OK, `201` Created, `400` Bad Request, `401` Unauthorized, `403` Forbidden, `404` Not Found, `500` Internal Server Error.

---

## 4. Enums Reference

| Enum | Values |
|------|--------|
| `UserRole` | `STUDENT`, `TEACHER`, `ADMIN` |
| `MedalTier` | `NONE`, `BRONZE`, `SILVER`, `GOLD` |
| `LearningStyle` | `VISUAL`, `VERBAL`, `SCENARIO` |
| `ResponseType` | `single_choice`, `multiple_choice`, `reflection` |

---

## 5. Endpoints

### 5.1 Auth — `/api/auth`

---

#### `POST /api/auth/register`

**Auth:** None

**Request body:**

| Field | Type | Required |
|-------|------|----------|
| `username` | string | yes |
| `email` | string | yes |
| `password` | string | yes |

**Response `201`:**

```json
{
  "success": true,
  "message": "registration successful",
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "username": "alice",
      "role": "STUDENT",
      "isActive": true,
      "createdAt": "2026-03-07T12:00:00.000Z"
    },
    "accessToken": "<jwt>"
  }
}
```

Sets `refreshToken` httpOnly cookie.

**Validation error `400`:**

```json
{
  "success": false,
  "message": "validation failed",
  "errors": [{ "path": ["email"], "message": "Invalid email" }]
}
```

---

#### `POST /api/auth/login`

**Auth:** None

**Request body:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `emailOrUsername` | string | yes | Either email or username |
| `password` | string | yes | |

**Response `200`:**

```json
{
  "success": true,
  "message": "login successful",
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "username": "alice",
      "role": "STUDENT",
      "isActive": true,
      "createdAt": "2026-03-07T12:00:00.000Z"
    },
    "accessToken": "<jwt>"
  }
}
```

Sets `refreshToken` httpOnly cookie.

---

#### `POST /api/auth/refresh`

**Auth:** None — reads `refreshToken` cookie automatically

**Optional body (fallback if no cookie):**

```json
{ "refreshToken": "<token>" }
```

**Response `200`:**

```json
{
  "success": true,
  "message": "Token refreshed successfully",
  "data": {
    "newAccessToken": "<jwt>"
  }
}
```

**Error `401`:** Invalid or expired refresh token.

---

#### `POST /api/auth/logout`

**Auth:** Bearer JWT

**Response `200`:**

```json
{
  "success": true,
  "message": "Logout successful"
}
```

Clears the `refreshToken` cookie and invalidates the DB record.

---

#### `GET /api/auth/me`

**Auth:** Bearer JWT

**Response `200`:**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "username": "alice",
      "role": "STUDENT",
      "isActive": true,
      "createdAt": "2026-03-07T12:00:00.000Z"
    }
  }
}
```

---

### 5.2 Modules — `/api/modules`

> **Route ordering note:** `GET /api/modules/overview` is registered before `GET /api/modules/:moduleId/...`. Do not construct paths that could collide with this.

All module routes require **Bearer JWT**.

---

#### `GET /api/modules/overview`

**Auth:** Bearer JWT — `userId` is read from the JWT (not a query param)

**Response `200`:**

```json
{
  "modules": [
    {
      "id": 1,
      "title": "Module Title",
      "theme": {
        "title": "Theme Title",
        "context": "Background text...",
        "mediaUrl": "https://...",
        "mediaType": "image",
        "question": "Reflective question?"
      },
      "progress": 0.5,
      "concepts": [
        { "id": 1, "title": "Concept A", "completed": true },
        { "id": 2, "title": "Concept B", "completed": false }
      ]
    }
  ]
}
```

`progress` is a float in `[0, 1]` representing the fraction of concepts completed. `theme` is `null` if the module has no theme.

---

#### `GET /api/modules/:moduleId/theme`

**Auth:** Bearer JWT

**Path param:** `moduleId` — integer

**Response `200`:**

```json
{
  "title": "Theme Title",
  "context": "Background text...",
  "mediaUrl": "https://...",
  "mediaType": "image",
  "question": "Reflective question?"
}
```

---

#### `GET /api/modules/:moduleId/reflection`

**Auth:** Bearer JWT

**Path param:** `moduleId` — integer

**Response `200`:**

```json
{
  "id": 1,
  "type": "text",
  "prompt": "Module summary text...",
  "mediaUrl": "https://..."
}
```

Returns a single `ReflectionDTO`. Returns `404` if no reflection exists for the module.

---

#### `POST /api/modules/:moduleId/reflection`

**Auth:** Bearer JWT

**Path param:** `moduleId` — integer

**Request body:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `reflectionId` | number | yes | ID of the reflection record |
| `userId` | number | yes | **Must be sent in body** — not inferred from JWT |
| `answer` | string | yes | User's text answer |
| `timeSpent` | number | no | Seconds spent on the reflection |

**Response `200`:**

```json
{
  "message": "Reflection saved successfully",
  "reflectionId": 1,
  "userId": 1,
  "answer": "My reflection...",
  "timeSpent": 120
}
```

---

### 5.3 Concepts — `/api/concepts`

All concept routes require **Bearer JWT**.

---

#### `GET /api/concepts/:conceptId/tutorial`

**Auth:** Bearer JWT

**Path param:** `conceptId` — integer

**Response `200`:**

```json
{
  "title": "Concept Title",
  "definition": "What this concept means...",
  "whyItWorks": "Explanation of why it works...",
  "tutorial": {
    "goodExample": {
      "story": "A positive example story...",
      "mediaUrl": "https://..."
    },
    "badExample": {
      "story": "A negative example story...",
      "mediaUrl": "https://..."
    }
  }
}
```

---

#### `GET /api/concepts/:conceptId/quiz`

**Auth:** Bearer JWT

**Path param:** `conceptId` — integer

**Response `200`:**

```json
{
  "questions": [
    {
      "id": 1,
      "orderIndex": 1,
      "question": "What is...?",
      "questionType": "single_choice",
      "mediaUrl": "https://...",
      "options": ["Option A", "Option B", "Option C"],
      "correctOptionIndex": [0],
      "explanation": "Because..."
    }
  ]
}
```

Questions are sorted by `orderIndex` ascending. `correctOptionIndex` is an array (supports multi-select). `options` is a string array.

---

#### `GET /api/concepts/:conceptId/summary`

**Auth:** Bearer JWT

**Path param:** `conceptId` — integer

**Response `200`:**

```json
{
  "summaryContent": "What you learned...",
  "nextConceptIntro": "Coming up next..."
}
```

---

#### `POST /api/concepts/quiz/:quizId/answer`

**Auth:** Bearer JWT

**Path param:** `quizId` — integer

**Request body:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `responseType` | string | yes | `"single_choice"` or `"multiple_choice"` |
| `userId` | number | yes | **Must be sent in body** — not inferred from JWT |
| `userAnswerIndices` | number[] | yes | Zero-based indices of selected options |
| `timeSpent` | number | no | Seconds spent on the question |

**Response `200`:**

```json
{
  "userAnswerIndices": [0],
  "correctOptionIndices": [0],
  "score": 1
}
```

`score` is a float in `[0, 1]`. For `single_choice`: `1` if correct, `0` if wrong. For `multiple_choice`: fraction of correct answers selected (partial credit). Each submission is stored — multiple attempts are allowed.

---

#### `POST /api/concepts/:conceptId/progress`

**Auth:** Bearer JWT

**Path param:** `conceptId` — integer

**Request body:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `userId` | number | yes | **Must be sent in body** — not inferred from JWT |
| `isCompleted` | boolean | yes | |
| `timeSpent` | number | no | Seconds spent on the concept |

**Response `200`:** The upserted `User_concept_progress` record:

```json
{
  "id": 1,
  "concept_id": 3,
  "user_id": 1,
  "completed": true,
  "time_spent": 300,
  "completed_at": "2026-03-07T12:00:00.000Z",
  "created_at": "2026-03-07T10:00:00.000Z"
}
```

**When `isCompleted: true`**, medal award logic runs automatically (concept medal, then checks if module medal is earned). See [§6 Business Rules](#6-business-rules).

---

### 5.4 Medals — `/api/medals`

---

#### `GET /api/medals`

**Auth:** Bearer JWT — `userId` is read from the JWT

**Response `200`:**

```json
{
  "conceptMedals": [
    { "conceptId": 1, "tier": "GOLD", "accuracy": 0.95 }
  ],
  "moduleMedals": [
    { "moduleId": 1, "tier": "SILVER", "accuracy": 0.75 }
  ]
}
```

`accuracy` is a float in `[0, 1]`. `tier` is one of `NONE`, `BRONZE`, `SILVER`, `GOLD`. Empty arrays are returned if the user has no medals yet.

---

### 5.5 Learning Style — `/api/learning-style`

All learning style routes require **Bearer JWT**.

---

#### `GET /api/learning-style/questions`

**Auth:** Bearer JWT

**Response `200`:** Array of 8 hardcoded questions:

```json
[
  {
    "question": "When learning a new skill, you prefer to:",
    "options": [
      "Watch a demonstration or diagram",
      "Read instructions or listen to an explanation",
      "Try it out with a real-life example"
    ]
  }
]
```

Each question has exactly 3 options. Options map positionally to `["VISUAL", "VERBAL", "SCENARIO"]`.

---

#### `POST /api/learning-style/submit`

**Auth:** Bearer JWT — `userId` is read from the JWT

**Request body:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `responses` | string[] | yes | Array of 8 style values — each must be `"VISUAL"`, `"VERBAL"`, or `"SCENARIO"` |

**Response `200`:**

```json
{
  "primaryStyle": "SCENARIO",
  "scores": {
    "VISUAL": 2,
    "VERBAL": 3,
    "SCENARIO": 3
  }
}
```

Upserts the profile — calling again overwrites the previous result. Tie-breaking is deterministic alphabetically: SCENARIO beats VERBAL, VERBAL beats VISUAL.

---

#### `GET /api/learning-style/profile`

**Auth:** Bearer JWT — `userId` is read from the JWT

**Response `200`:**

```json
{
  "primaryStyle": "SCENARIO",
  "scores": {
    "VISUAL": 2,
    "VERBAL": 3,
    "SCENARIO": 3
  }
}
```

Returns `404` if no profile has been submitted yet.

---

### 5.6 Practice — `/api/practice`

All practice routes require **Bearer JWT**.

---

#### `POST /api/practice/generate`

**Auth:** Bearer JWT — `userId` is read from the JWT

**Request body:**

| Field | Type | Required |
|-------|------|----------|
| `conceptId` | number | yes |

**Response `200`:**

```json
{
  "questions": [
    {
      "question": "What does...?",
      "options": ["Option A", "Option B", "Option C"],
      "correct_option_index": 0,
      "explanation": "Because..."
    }
  ]
}
```

Returns exactly 3 questions when AI succeeds. Questions are tailored to the user's learning style (defaults to `VISUAL` if no profile exists). If the AI call fails, falls back to the concept's existing quiz records (count may vary).

---

#### `POST /api/practice/check`

**Auth:** Bearer JWT

**Response `200`:**

```json
{ "message": "Answer checking not implemented yet" }
```

> **Note:** This endpoint is a stub. Answer checking is not implemented.

---

### 5.7 Teacher Portal — `/api/teacher`

> **Route ordering note:** `GET /api/teacher/reports/export` is registered before `GET /api/teacher/students/:id` to prevent route collision.

All teacher routes require **Bearer JWT** + role `TEACHER` or `ADMIN`.

---

#### `GET /api/teacher/students`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Query params:**

| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `page` | number | `1` | Pagination page |
| `limit` | number | `20` | Items per page |
| `search` | string | — | Optional username/email filter |

**Response `200`:**

```json
{
  "data": [
    {
      "id": 1,
      "username": "alice",
      "email": "alice@example.com",
      "createdAt": "2026-03-07T12:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3
  }
}
```

---

#### `GET /api/teacher/students/:id`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Path param:** `id` — student user ID (integer)

**Response `200`:**

```json
{
  "id": 1,
  "username": "alice",
  "email": "alice@example.com",
  "overallAccuracy": 0.82,
  "modulesCompleted": 2,
  "conceptBreakdown": [
    {
      "conceptId": 1,
      "conceptTitle": "Concept A",
      "completed": true,
      "accuracy": 0.9,
      "timeSpent": 240
    }
  ]
}
```

`overallAccuracy` and `accuracy` are `null` if no quiz submissions exist. Returns `404` if the user is not found or is not a `STUDENT`.

---

#### `GET /api/teacher/overview`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Response `200`:**

```json
{
  "totalStudents": 30,
  "totalModules": 5,
  "avgCompletionRate": 0.6,
  "avgQuizScore": 0.75,
  "moduleBreakdown": [
    {
      "moduleId": 1,
      "title": "Module 1",
      "completionRate": 0.8,
      "avgScore": 0.85
    }
  ]
}
```

`avgQuizScore` and `avgScore` are `null` if no quiz data exists.

---

#### `GET /api/teacher/modules/:id/report`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Path param:** `id` — module ID (integer)

**Response `200`:**

```json
{
  "completionRate": 0.7,
  "avgScore": 0.8,
  "avgTimeSpent": 320
}
```

`avgScore` is `null` if no quiz data exists. `avgTimeSpent` is in seconds.

---

#### `GET /api/teacher/reports/export`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Response `200`:** CSV file download

```
Content-Type: text/csv
Content-Disposition: attachment; filename="report.csv"
```

Returns raw CSV text. Frontend should trigger a file download.

---

### 5.8 Course Management — `/api/courses`

All course routes require **Bearer JWT** + role `TEACHER` or `ADMIN`.

---

#### `POST /api/courses/upload`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Content-Type:** `multipart/form-data`

**Form fields:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `title` | string | yes | Course title |
| `slides` | file (PDF) | conditional | PDF slides — use this for the PDF upload mode |
| `quizzes` | file (PDF) | no | Optional quizzes PDF (only with `slides`) |
| `file` | file (.md/.docx) | conditional | Single markdown or docx file — alternative to `slides` |

Two upload modes:
1. **PDF mode:** Send `slides` (required) and optionally `quizzes`. Both must be PDFs.
2. **Single file mode:** Send `file` — either `.md` (markdown) or `.docx`. Content is extracted as text.

One of `slides` or `file` must be provided.

**Response `201`:**

```json
{
  "draftId": 1,
  "status": "DRAFT"
}
```

---

#### `GET /api/courses/drafts`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Response `200`:**

```json
{
  "data": [
    {
      "id": 1,
      "title": "Module Title",
      "status": "DRAFT",
      "source_type": "pdf",
      "created_at": "2026-03-07T12:00:00.000Z",
      "updated_at": "2026-03-07T12:00:00.000Z"
    }
  ]
}
```

Returns only drafts owned by the authenticated teacher.

---

#### `POST /api/courses/:draftId/generate`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Path param:** `draftId` — integer

Triggers AI generation of the module structure from the uploaded source content. For PDF sources, uses vision-based extraction (slide images sent to AI). For markdown/docx sources, uses text-based generation. The result is validated against the `CourseStructure` schema before saving.

**Response `200`:**

```json
{
  "status": "REVIEW"
}
```

**Error `502`:** AI returned invalid course structure.

---

#### `POST /api/courses/:draftId/generate-images`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Path param:** `draftId` — integer

Generates AI images for the theme and all concept tutorials (good/bad examples). Draft must be in `REVIEW` status.

**Response `200`:**

```json
{
  "status": "IMAGES_READY",
  "images": {
    "theme": "https://...",
    "concept-0-good": "https://...",
    "concept-0-bad": "https://...",
    "concept-1-good": "https://...",
    "concept-1-bad": "https://..."
  }
}
```

**Error `400`:** Draft is not in `REVIEW` status.

---

#### `POST /api/courses/:draftId/regenerate-image`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Path param:** `draftId` — integer

**Request body:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `imageKey` | string | yes | Key of the image to regenerate (e.g. `"theme"`, `"concept-0-good"`) |
| `customPrompt` | string | no | Override the original media prompt for this image |

**Response `200`:**

```json
{
  "imageKey": "concept-0-good",
  "url": "https://..."
}
```

---

#### `PUT /api/courses/:draftId`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Path param:** `draftId` — integer

**Request body:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `edited_json` | object | yes | Modified `CourseStructure` JSON (see schema below) |

**Response `200`:**

```json
{
  "success": true
}
```

---

#### `POST /api/courses/:draftId/publish`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Path param:** `draftId` — integer

Atomically writes the draft's course structure to live module tables (module, theme, concepts, tutorials, quizzes, summaries). Uses `edited_json` if present, otherwise `generated_json`. Publishing is allowed from `REVIEW` or `IMAGES_READY` status. After publishing, auto-embeds the module for RAG (silent failure — never rolls back).

**Response `200` or `201`** (`201` when publishing from `IMAGES_READY`):

```json
{
  "status": "PUBLISHED",
  "moduleId": 1
}
```

**Error `400`:** Draft is not in `REVIEW` or `IMAGES_READY` status, or structure is invalid.

---

#### `DELETE /api/courses/:draftId`

**Auth:** Bearer JWT + `TEACHER` or `ADMIN`

**Path param:** `draftId` — integer

Deletes the draft. Only the owning teacher can delete.

**Response `200`:**

```json
{
  "success": true
}
```

**Error `403`:** Not the draft owner. **Error `404`:** Draft not found.

---

#### CourseStructure JSON Schema

This is the shape of `generated_json` and `edited_json` on a draft. The frontend course editor reads and writes this structure.

```json
{
  "title": "Module Title",
  "theme": {
    "title": "Theme Title",
    "context": "Background text...",
    "media_prompt": "AI image generation prompt for theme"
  },
  "concepts": [
    {
      "title": "Concept Title",
      "definition": "What this concept means...",
      "why_it_works": "Explanation...",
      "order_index": 0,
      "tutorials": [
        {
          "good_story": "Positive example story...",
          "good_media_prompt": "AI image prompt for good example",
          "bad_story": "Negative example story...",
          "bad_media_prompt": "AI image prompt for bad example",
          "order_index": 0
        }
      ],
      "quizzes": [
        {
          "question": "What is...?",
          "options": ["A", "B", "C", "D"],
          "correct_option_index": 0,
          "explanation": "Because...",
          "order_index": 0
        }
      ],
      "summaries": [
        {
          "content": "Summary text...",
          "order_index": 0
        }
      ]
    }
  ]
}
```

**Constraints:** Each concept must have at least 2 quizzes. Quiz options must have exactly 4 items. `correct_option_index` is 0–3.

---

### 5.9 Admin — `/api/admin`

> **Not for frontend use.** The admin endpoint is a development/ops utility protected by a static token, not a JWT.

---

#### `POST /api/admin/seed`

**Auth:** Static token via `X-Seed-Token` header or `Authorization: Bearer <token>` header
**Requires:** Environment variable `ENABLE_SEED_ENDPOINT=true`

**Response `201`:**

```json
{
  "message": "Database seeded",
  "user": {
    "id": 1,
    "email": "...",
    "refreshToken": "..."
  },
  "stats": {
    "modules": 5,
    "concepts": 20,
    "quizzes": 60
  }
}
```

---

## 6. Business Rules

### Medal thresholds

| Tier | Accuracy threshold |
|------|--------------------|
| GOLD | ≥ 90% (`accuracy >= 0.9`) |
| SILVER | ≥ 70% (`accuracy >= 0.7`) |
| BRONZE | ≥ 50% (`accuracy >= 0.5`) |
| NONE | < 50% |

### Medal award trigger

Medals are auto-awarded when `POST /api/concepts/:conceptId/progress` is called with `isCompleted: true`. The flow:

1. Average accuracy is calculated across **all** quiz submissions by this user for this concept.
2. Concept medal is upserted (upgrade-only — never downgraded).
3. If all concepts in the module are now completed, a module medal is awarded using the average of all concept medal accuracies.

### Module medal

- Awarded only when **all** concepts in the module are marked complete.
- Accuracy = average of concept accuracies (not raw quiz scores).
- Never downgraded once awarded.

### Learning style tie-breaking

When two or more styles share the top score, the winner is chosen alphabetically: `SCENARIO` beats `VERBAL`, `VERBAL` beats `VISUAL`.

### AI practice fallback

If the AI provider call fails during `POST /api/practice/generate`, the response falls back to the concept's existing quiz records. The shape of each question is identical; the count may differ from the normal 3.

### Concept ordering

The `orderIndex` field on concepts and quizzes is for display ordering only. The server does **not** enforce gating — all concepts are accessible regardless of completion status.

---

## 7. Not Yet Implemented

The following features appear in the PRD but are **not present** in the current API:

| Feature | PRD Ref | Current State | Plan |
|---------|---------|---------------|------|
| **Concept gating** | FR-10 | No server enforcement — all concepts accessible | Phase 5 — frontend enforces client-side using completion data |
| **AI rate limiting** | FR-25 | No rate limit applied | Phase 6 — requires Redis |
| **Course ARCHIVED status** | FR-38 | Statuses are DRAFT → REVIEW → IMAGES_READY → PUBLISHED only | Phase 6 |
| **Practice answer checking** | — | `POST /api/practice/check` returns stub | Removed — frontend validates using `correct_option_index` from generate response |
| **Past reflection viewing** | FR-12 | Students can write reflections but cannot retrieve them | Planned — needs GET endpoint for user's past reflection per module |
| **Health endpoint** | FR-42 | No `/api/health` route | Phase 6 — needs Redis connectivity check |
| **Redis caching** | FR-43/44 | All caching uses PostgreSQL | Phase 6 |

---

## 8. Frontend Page Mapping

Suggested Next.js App Router routes and the API endpoints each page calls.

| Frontend Route | Page | API Endpoints | PRD Story |
|---|---|---|---|
| `/login` | Login form | `POST /api/auth/login` | S1 |
| `/register` | Registration form | `POST /api/auth/register` | S1 |
| `/learn` | Module overview (student home) | `GET /api/modules/overview` | S2 |
| `/learn/module/[moduleId]` | Module theme intro | `GET /api/modules/:moduleId/theme` | S3 |
| `/learn/module/[moduleId]/concept/[conceptId]` | Concept tutorial | `GET /api/concepts/:conceptId/tutorial` | S4 |
| `/learn/module/[moduleId]/concept/[conceptId]/quiz` | Concept quiz | `GET /api/concepts/:conceptId/quiz`, `POST /api/concepts/quiz/:quizId/answer`, `POST /api/concepts/:conceptId/progress` | S5, S6 |
| `/learn/module/[moduleId]/concept/[conceptId]/summary` | Concept summary + practice link | `GET /api/concepts/:conceptId/summary` | S4 |
| `/learn/module/[moduleId]/concept/[conceptId]/practice` | AI practice questions | `POST /api/practice/generate` | S9 |
| `/learn/module/[moduleId]/reflection` | Module reflection | `GET /api/modules/:moduleId/reflection`, `POST /api/modules/:moduleId/reflection` | S10 |
| `/profile` | Student profile (medals + learning style) | `GET /api/medals`, `GET /api/learning-style/profile` | S7 |
| `/profile/learning-style` | Learning style quiz | `GET /api/learning-style/questions`, `POST /api/learning-style/submit` | S8 |
| `/teacher` | Teacher dashboard | `GET /api/teacher/overview` | T1, T2 |
| `/teacher/students` | Student list | `GET /api/teacher/students` | T3 |
| `/teacher/students/[id]` | Student detail report | `GET /api/teacher/students/:id` | T4 |
| `/teacher/reports` | Module reports + CSV export | `GET /api/teacher/modules/:id/report`, `GET /api/teacher/reports/export` | T5 |
| `/teacher/courses` | Course drafts list | `GET /api/courses/drafts` | T10 |
| `/teacher/courses/upload` | Upload curriculum | `POST /api/courses/upload` | T6 |
| `/teacher/courses/[draftId]/edit` | Course editor (generate, images, edit, publish) | `POST /api/courses/:draftId/generate`, `POST /api/courses/:draftId/generate-images`, `POST /api/courses/:draftId/regenerate-image`, `PUT /api/courses/:draftId`, `POST /api/courses/:draftId/publish`, `DELETE /api/courses/:draftId` | T7, T8, T9 |

**Concept gating (client-side):** The frontend should use the `completed` field from `GET /api/modules/overview` to disable/hide concepts that haven't been unlocked yet. Server-side gating is not enforced (all concepts are accessible via API).

---

## 9. Course Draft Lifecycle

```
DRAFT ──[POST generate]──▶ REVIEW ──[POST generate-images]──▶ IMAGES_READY
                              │                                      │
                              └──────[POST publish]──────────────────┘──▶ PUBLISHED
```

- **DRAFT**: Raw content uploaded, no AI processing yet
- **REVIEW**: AI has generated the module structure (`generated_json` populated)
- **IMAGES_READY**: AI-generated images attached to the structure
- **PUBLISHED**: Draft atomically written to live module tables; `published_module_id` set

Publishing is allowed from either `REVIEW` or `IMAGES_READY`. Delete is allowed from any non-published status.
