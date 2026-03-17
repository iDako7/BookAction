# AI Layer Design — BookAction Backend

**Audience:** Intermediate developer — assumes basic LLM API familiarity.
**Purpose:** Interview preparation + hands-on testing guide for the AI practice generation feature.

---

## 1. Overview

The AI layer generates **personalized practice quiz questions** for a student based on:
- The concept they are studying (title, definition, why-it-works)
- Their **learning style** (VISUAL, VERBAL, or SCENARIO)

It is triggered by a single endpoint:

```
POST /api/practice/generate
Body: { "conceptId": <number> }
Auth: Bearer JWT
```

The response always has the same shape whether the AI generated the questions or the system fell back to stored quiz records. The caller never sees a 500.

---

## 2. Architecture Diagram

```
POST /api/practice/generate
        │
        ▼
PracticeController                  src/controller/PracticeController.ts
        │  extracts userId from JWT, reads conceptId from body
        ▼
PracticeGeneratorService            src/services/PracticeGeneratorService.ts
        │
        ├─ 1. Verify concept exists          → ConceptRepository
        │     └─ throws 404 if missing
        │
        ├─ 2. Fetch user's learning style    → LearningProfileRepository
        │     └─ defaults to VISUAL if no profile saved
        │
        ├─ 3. Cache lookup                   → PracticeCacheRepository
        │     ├─ HIT (not expired) → return cached questions immediately
        │     └─ MISS              → continue to AI
        │
        ├─ 4. Build prompt (system + user messages)
        │
        ├─ 5. AIProviderFactory.create()     reads AI_PROVIDER env var per-request
        │     ├─ "anthropic"    → AnthropicProvider  (claude-haiku-4-5-20251001)
        │     ├─ "openai"       → OpenAIProvider      (gpt-4o-mini)
        │     ├─ "mock"         → MockProvider        (deterministic, no API call)
        │     └─ "mock-failing" → MockFailingProvider (always throws)
        │
        ├─ 6. aiProvider.completeJSON<PracticeQuestion[]>(messages)
        │
        ├─ 7. Store result in cache (TTL: 24 h, upsert on key conflict)
        │
        └─ 8. On any AI error → fallback: map existing Quiz DB records
              to PracticeQuestion shape and return 200
```

---

## 3. Key Files

| File | Role |
|------|------|
| `src/services/ai/AIProvider.ts` | Interface: `AIMessage`, `AIProvider` |
| `src/services/ai/AnthropicProvider.ts` | Anthropic SDK wrapper — `claude-haiku-4-5-20251001` |
| `src/services/ai/OpenAIProvider.ts` | OpenAI SDK wrapper — `gpt-4o-mini`, JSON mode enabled |
| `src/services/ai/AIProviderFactory.ts` | Factory + `MockProvider` + `MockFailingProvider` |
| `src/services/PracticeGeneratorService.ts` | Core orchestration: cache → AI → fallback |
| `src/repositories/PracticeCacheRepository.ts` | `AI_practice_cache` DB operations |
| `src/repositories/LearningProfileRepository.ts` | Learning style lookup |
| `src/controller/PracticeController.ts` | HTTP handler (parse → call service → respond) |
| `src/routes/practice.routes.ts` | Route registration |
| `prisma/schema.prisma` | Tables: `AI_practice_cache`, `User_learning_profile` |
| `__tests__/integration/practice.test.ts` | Integration test suite (FR-3.7–FR-3.11) |

---

## 4. Core Design Patterns (Interview Key Points)

### Provider Abstraction

`AIProvider` is a two-method interface:

```typescript
interface AIProvider {
  complete(messages: AIMessage[]): Promise<string>;
  completeJSON<T>(messages: AIMessage[]): Promise<T>;
}
```

`AnthropicProvider` and `OpenAIProvider` each implement this. Swapping the underlying model is a one-line `.env` change — no service code changes.

### Factory Pattern — per-request env read

```typescript
// AIProviderFactory.ts
static create(): AIProvider {
  const provider = process.env.AI_PROVIDER ?? "openai";
  switch (provider) {
    case "mock":         return new MockProvider();
    case "mock-failing": return new MockFailingProvider();
    case "anthropic":    return new AnthropicProvider();
    default:             return new OpenAIProvider();
  }
}
```

The factory reads `AI_PROVIDER` **on every call**, not at startup. This is why the integration tests can flip `process.env.AI_PROVIDER = "mock-failing"` mid-run and the next request uses the failing provider.

### Caching Strategy

- Cache key: `(concept_id, learning_style)` composite unique index
- TTL: 24 hours (`expires_at` column checked at read time)
- On miss: call AI, then `upsert` (prevents duplicate rows on concurrent requests)
- Benefit: identical requests cost zero AI tokens after the first call

### Graceful Degradation

The `try/catch` in `PracticeGeneratorService.generatePractice` wraps the entire AI call + cache write. On any error it falls back to the concept's existing `Quiz` records, mapped to the same `PracticeQuestion` shape. The HTTP response is always **200** — the caller can't tell whether questions came from AI or the DB.

### Prompt Engineering

Two messages are sent:

| Role | Purpose |
|------|---------|
| `system` | Enforces output schema — JSON array, exactly 3 items, required fields |
| `user` | Provides concept content — title, definition, why_it_works |

The learning style is injected into the system message so the model tailors vocabulary and examples.

### JSON Mode Difference Between Providers

| Provider | JSON enforcement |
|----------|-----------------|
| `OpenAIProvider` | `response_format: { type: "json_object" }` — model is forced to output valid JSON |
| `AnthropicProvider` | Relies on prompt instructions only — model is asked to return a JSON array |

---

## 5. Data Structures

### Request

```
POST /api/practice/generate
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "conceptId": 1 }
```

### Response

```json
{
  "questions": [
    {
      "question": "What does a visual learner prefer?",
      "options": ["Diagrams and charts", "Listening to explanations", "Hands-on activities"],
      "correct_option_index": 0,
      "explanation": "Visual learners prefer diagrams and charts to understand information."
    }
  ]
}
```

Always exactly 3 items when AI succeeds. May be fewer if the fallback concept has fewer than 3 quiz records.

### Prompt Template (actual strings from source)

**System message:**
```
You are an educational AI that generates practice quiz questions.
Generate exactly 3 multiple-choice questions about the given concept, tailored for a {VISUAL|VERBAL|SCENARIO} learner.
Return a JSON array (not an object) with exactly 3 items. Each item must have:
- question: string
- options: array of exactly 3 strings
- correct_option_index: number (0, 1, or 2)
- explanation: string
```

**User message:**
```
Generate 3 practice questions for this concept:
Title: {concept.title}
Definition: {concept.definition}
Why it works: {concept.why_it_works}
```

### Cache Table Schema (`AI_practice_cache`)

| Column | Type | Notes |
|--------|------|-------|
| `concept_id` | Int | FK → Concept |
| `learning_style` | Enum | VISUAL / VERBAL / SCENARIO |
| `generated_content` | Json | `PracticeQuestion[]` |
| `expires_at` | DateTime | `now() + 24h` |
| _(unique)_ | — | `(concept_id, learning_style)` composite key |

---

## 6. Testing with Thunder Client (VS Code)

### Install

Open VS Code → Extensions (`Cmd+Shift+X`) → search **Thunder Client** → Install.
Click the thunder bolt icon in the left sidebar.

### Step 1: Start the server

Create or open `.env` and set:
```
AI_PROVIDER=mock
```

Then run:
```bash
npm run dev
```

With `AI_PROVIDER=mock` no API key is needed — the mock returns deterministic questions instantly.

### Step 2: Register a user

New Request → **POST** `http://localhost:3000/api/auth/register`

Body (JSON):
```json
{
  "email": "test@example.com",
  "username": "testuser",
  "password": "Test1234!"
}
```

Copy `accessToken` from the response body.

> If the account already exists, use the login endpoint instead.

### Step 3: Login (if needed)

**POST** `http://localhost:3000/api/auth/login`

Body:
```json
{
  "emailOrUsername": "test@example.com",
  "password": "Test1234!"
}
```

Copy `data.accessToken`.

### Step 4: Submit learning style

**POST** `http://localhost:3000/api/learning-style/submit`
Header: `Authorization: Bearer <token>`

Body:
```json
{
  "responses": ["VISUAL","VISUAL","VISUAL","VERBAL","SCENARIO","VISUAL","VERBAL","VISUAL"]
}
```

This saves your learning profile. The AI will tailor questions based on the dominant style.
(Skip this step to test the VISUAL default.)

### Step 5: Find a valid conceptId

**GET** `http://localhost:3000/api/modules/overview`
Header: `Authorization: Bearer <token>`

The response lists modules and their concepts. Pick any `conceptId`.

### Step 6: Generate AI practice questions

**POST** `http://localhost:3000/api/practice/generate`
Header: `Authorization: Bearer <token>`

Body:
```json
{ "conceptId": 1 }
```

Expected response (200):
```json
{
  "questions": [
    {
      "question": "...",
      "options": ["A", "B", "C"],
      "correct_option_index": 0,
      "explanation": "..."
    },
    ...
  ]
}
```

### Step 7: Verify cache hit

Send the exact same request again. You should get **identical** questions back. The cache was written on the first call — the second call returns the cached result without touching the AI.

### Step 8: Test fallback (AI failure)

In `.env` change `AI_PROVIDER=mock-failing`, then restart the server (`npm run dev`).
Send the same practice generate request.

Expected: **200** — but now the questions come from the concept's stored Quiz records in the DB rather than AI. The response shape is identical.

---

## 7. Using a Real AI Provider

### Option A: Anthropic (direct)

```dotenv
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
```

Model used: `claude-haiku-4-5-20251001` (fast, cheap, good for structured output).

### Option B: OpenAI (direct)

```dotenv
AI_PROVIDER=openai
OPENAI_API_KEY=sk-...
```

Model used: `gpt-4o-mini`. JSON mode (`response_format: { type: "json_object" }`) is enabled automatically.

### Option C: OpenRouter (recommended for cost control)

OpenRouter exposes an OpenAI-compatible API, so `AI_PROVIDER=openai` works out of the box. Set `OPENAI_BASE_URL` to redirect traffic:

```dotenv
AI_PROVIDER=openai
OPENAI_API_KEY=sk-or-v1-...        # your OpenRouter key
OPENAI_BASE_URL=https://openrouter.ai/api/v1
```

**Important caveat:** `OpenAIProvider` sends `response_format: { type: "json_object" }`. Not all OpenRouter-routed models support this parameter. It works with:
- `openai/gpt-4o-mini` ✓
- `openai/gpt-4o` ✓
- `anthropic/claude-haiku-4-5` — may ignore `response_format` (relies on prompt)

If you see JSON parse errors with an OpenRouter model, switch to one that supports JSON mode or use `AI_PROVIDER=anthropic` with a direct Anthropic key.

**How to get an OpenRouter key:**
1. Go to [openrouter.ai](https://openrouter.ai) → Sign in
2. Settings → API Keys → Create Key
3. The key format is `sk-or-v1-...`
4. Browse available models at openrouter.ai/models — filter by "JSON mode" to find compatible ones

---

## 8. Mock vs Real — What to Expect

| Setting | Questions returned | Cost | Speed |
|---------|--------------------|------|-------|
| `mock` | Fixed deterministic set (about learning styles) | Free | Instant |
| `mock-failing` | Fallback: DB quiz records for that concept | Free | Fast (DB only) |
| `anthropic` | AI-generated, tailored to concept + learning style | ~$0.001/call | 1–3 s |
| `openai` | AI-generated, JSON mode enforced | ~$0.001/call | 1–2 s |
| `openai` + OpenRouter | Depends on routed model | Varies | 1–4 s |

---

## 9. Running Automated Tests

```bash
npm test
```

Tests automatically set `process.env.AI_PROVIDER = "mock"` — no API key needed.

### What each test covers

| Test | FR | Description |
|------|----|-------------|
| No auth header → 401 | FR-3.10 | JWT middleware rejects unauthenticated requests |
| Non-existent conceptId → 404 | FR-3.9 | Service validates concept before calling AI |
| Valid request → 3 questions | FR-3.7 | Happy path: mock AI returns exactly 3 shaped questions |
| Cache entry written after first call | FR-3.8 | `AI_practice_cache` row exists with future `expires_at` |
| Second call returns same questions | FR-3.8 | Cache hit: same content, only 1 DB row |
| Second call under 500 ms | FR-3.8 | Cache hit is measurably faster than AI call |
| AI failure → 200 with DB questions | FR-3.11 | `mock-failing` triggers fallback; response shape is identical |

All tests create isolated data in `beforeAll` and clean up in `afterAll` — safe to run against a shared dev database.
