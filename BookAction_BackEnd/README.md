# BookAction Backend

TypeScript/Express API that powers BookAction’s learning experience. It exposes read/write endpoints for modules, concepts, quizzes, and reflections backed by a PostgreSQL database managed with Prisma.

## Highlights
- Express 5 server with strongly typed Prisma data access and lightweight service layer (`src/services`).
- PostgreSQL schema models theme → concept → quiz/summary/reflection relationships (`prisma/schema.prisma`).
- Seedable, ordered learning content sourced from JSON files (`prisma/seed/module1.json`).
- Ready-to-run REST contract documented in `docs/api_design.md` plus `api.rest` for quick manual calls.
- Supports local dev via `npm run dev`, production builds via `npm run build && npm start`, and database orchestration through Docker Compose.

## Project Structure
- `src/app.ts` – Express entrypoint registering all public routes.
- `src/routes` – WIP modular route handlers for users, modules, concepts, quizzes, and reflections.
- `src/services/LearnHomepage.ts` – Service helpers for assembling homepage data and fetching typed resources.
- `src/utils` – Shared helpers (e.g., response formatting, seed utilities).
- `prisma/` – Prisma schema, migration config, and seed scripts/data.
- `docs/` – Product and API design notes referenced by the frontend team.

## Prerequisites
1. Node.js 20+ and npm.
2. PostgreSQL 15+ (or Docker).
3. `.env` file with at least:
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/bookaction"
   PORT=3000 # optional, defaults to 3000
   ```

## Local Setup
1. Install dependencies  
   ```bash
   npm install
   ```
2. (Optional) start the bundled Postgres instance  
   ```bash
   docker compose up -d postgres
   ```
3. Apply the schema (choose one)  
   ```bash
   npm run prisma:migrate   # keeps full migration history
   # or
   npm run prisma:db-push   # quick sync during experimentation
   ```
4. Seed initial learning content  
   ```bash
   npm run prisma:seed
   ```
5. Launch the API
   ```bash
   npm run dev        # tsx + nodemon, reload on change
   npm run build      # emit dist/ JS
   npm start          # run compiled server
   ```

Prisma Client is regenerated automatically on install (`postinstall`), but you can run `npm run prisma:generate` whenever the schema changes.

## Key npm Scripts
- `npm run dev` – Start the TypeScript server with live reload.
- `npm run build` – Compile to `dist/`.
- `npm start` – Serve the compiled code.
- `npm run prisma:*` – Generate client, run migrations, push schema, seed data, or open Prisma Studio.

## Database + Seeding Notes
- `prisma/schema.prisma` defines modules, themes, concepts, tutorials, quizzes, summaries, reflections, and user progress tables.
- `prisma/seed.ts` populates the first module using `prisma/seed/module1.json`. Extend that JSON file or add new ones to introduce additional content.
- Uncomment `clearDatabase()` inside the seed script if you need to reset local data during development.

## API Surface
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/users/:userId/learning_homepage` | Returns modules plus concept progress for the learner dashboard. |
| `GET` | `/api/modules/:moduleId/theme` | Story-driven module introduction. |
| `GET` | `/api/concepts/:conceptId` | Concept definition plus good/bad tutorial examples. |
| `GET` | `/api/concepts/:conceptId/quiz` | Practice questions (multiple types). |
| `POST` | `/api/quiz/:quizId/submit` | Placeholder scoring endpoint (returns canned success today). |
| `GET` | `/api/concepts/:conceptId/summary` | Short recap and teaser for the next concept. |
| `GET` | `/api/modules/:moduleId/reflection` | Reflection prompt and media. |
| `POST` | `/api/modules/:moduleId/reflection/submit` | Captures reflection response (static response today). |

Use the VS Code REST Client compatible `api.rest` file or any HTTP client (Hoppscotch, Postman) to exercise these routes. Exact payloads live in `docs/api_design.md`.

## Demo Seed & Verify

Populate the database with AI-generated course content, student profiles, and practice questions for frontend development and manual testing.

### Prerequisites

- Docker running (for Postgres)
- Valid AI provider key in `.env` (e.g. `OPENROUTER_API_KEY`)
- Course content PDFs in `course content/` directory

### Steps

1. **Start Postgres** (if not already running):
   ```bash
   docker compose up -d postgres
   ```
   Verify it's healthy:
   ```bash
   docker compose ps   # bookaction_postgres should show "healthy"
   ```

2. **Start the backend**:
   ```bash
   npm run dev
   ```

3. **Run the demo seed** (calls AI APIs, takes 3-5 minutes):
   ```bash
   npm run seed:demo
   ```
   This creates:
   - A teacher account (`teacher@demo.local` / `password123`)
   - A published module with AI-generated concepts from the course PDFs
   - 3 student accounts with distinct learning styles:
     - `student_visual@demo.local` / `password123` (VISUAL)
     - `student_verbal@demo.local` / `password123` (VERBAL)
     - `student_scenario@demo.local` / `password123` (SCENARIO)
   - Practice questions generated per student/concept pair

4. **Run verification** to confirm data quality:
   ```bash
   npm run verify:demo
   ```
   All checks should pass (modules exist, concepts have content, images valid, learning styles set, etc.).

5. **Quick sanity check** — log in and hit the modules endpoint:
   ```bash
   # Get a token
   TOKEN=$(curl -s http://localhost:3000/api/auth/login \
     -H 'Content-Type: application/json' \
     -d '{"emailOrUsername":"teacher@demo.local","password":"password123"}' \
     | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['accessToken'])")

   # Fetch modules
   curl -s http://localhost:3000/api/modules/overview \
     -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
   ```

### Troubleshooting

- **Postgres port conflict (5433):** ensure no other Postgres is running on that port.
- **Backend not ready:** the seed script waits up to 2 minutes for the backend. If it times out, check `npm run dev` output for errors.
- **AI API failures:** check `.env` has valid `OPENROUTER_API_KEY` (or whichever provider `AI_PROVIDER` is set to).
- **403 on upload:** the seed script promotes the teacher account automatically. If re-running, the teacher role is already set.

## Inspecting Demo Data

### Prisma Studio

Browse and edit demo data in a visual UI:

```bash
npx prisma studio
```

This opens a browser at `http://localhost:5555`. Useful tables to inspect:

| Table | What to look for |
| --- | --- |
| `User` | 4 accounts (1 teacher + 3 students), check `role` column |
| `User_learning_profile` | Each student's `primary_style` (VISUAL / VERBAL / SCENARIO) |
| `Module` | Published module with title, theme data |
| `Concept` | Concepts linked to the module, with tutorial/summary content |
| `Quiz` / `Question` / `QuestionOption` | Quiz structure per concept |
| `AI_practice_cache` | Cached practice questions per student/concept/style |
| `Course_draft` | Draft records from the generation pipeline |

### Direct Database Queries

Connect to Postgres directly:

```bash
docker exec -it bookaction_postgres psql -U postgres -d bookaction_local
```

Example queries:

```sql
-- List all users and roles
SELECT id, username, email, role FROM "User";

-- Check published modules with concept counts
SELECT m.id, m.title, COUNT(c.id) as concept_count
FROM "Module" m
LEFT JOIN "Concept" c ON c."moduleId" = m.id
GROUP BY m.id, m.title;

-- View learning profiles
SELECT u.username, lp.primary_style
FROM "User_learning_profile" lp
JOIN "User" u ON u.id = lp."userId";

-- Check practice cache entries
SELECT ac."userId", ac."conceptId", ac."learningStyle", ac."createdAt"
FROM "AI_practice_cache" ac;
```

### API Testing with curl

```bash
# Login as a student
TOKEN=$(curl -s http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"emailOrUsername":"student_visual@demo.local","password":"password123"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['accessToken'])")

# Get modules overview (as student)
curl -s http://localhost:3000/api/modules/overview \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool

# Get concept tutorial
curl -s http://localhost:3000/api/concepts/<CONCEPT_ID>/tutorial \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool

# Get concept quiz
curl -s http://localhost:3000/api/concepts/<CONCEPT_ID>/quiz \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool

# Generate practice questions
curl -s -X POST http://localhost:3000/api/practice/generate \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"conceptId": <CONCEPT_ID>}' | python3 -m json.tool

# Check learning style profile
curl -s http://localhost:3000/api/learning-style/profile \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```

Replace `<CONCEPT_ID>` with an actual ID from the modules overview response.

## Deployment Tips
1. Ensure `DATABASE_URL` and any other secrets are available to the host (e.g., Render, Railway).
2. Run `npm run build` during CI/CD, then start with `npm start`.
3. Prisma migrations (`npm run prisma:migrate:deploy`) should run as part of your release pipeline before the app process starts.

## Troubleshooting
- Prisma errors usually indicate a missing or incorrect `DATABASE_URL`. Verify the connection string and that the database is reachable.
- If TypeScript changes do not reflect, ensure you are running `npm run dev` (tsx) rather than `npm start`.
- Remove any lingering Docker containers/volumes (`docker compose down -v`) if you need a clean Postgres instance.
