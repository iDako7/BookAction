# BookAction

An adaptive learning platform that delivers personalized educational content tailored to each student's learning style. Includes a teacher portal for AI-powered course creation and class management.

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Zustand 5, TanStack React Query 5 |
| **Backend** | Node.js 20, Express 5, TypeScript (ESM), Prisma 7, PostgreSQL + pgvector |
| **AI** | Provider abstraction layer (OpenAI, Anthropic, OpenRouter) with mock fallback |
| **Testing** | Jest, Vitest, Supertest, React Testing Library |
| **Dev Workflow** | TDD with Claude Code hooks, ESLint, strict TypeScript |

## Features

**Student Experience**
- Adaptive learning paths based on learning style assessment
- Interactive modules with themed concepts, tutorials, and quizzes
- AI-generated practice questions using RAG (pgvector similarity search)
- Sequential content gating (theme → concept 1 → concept 2 → ...)
- Medal/achievement system for progress tracking

**Teacher Portal**
- AI-powered course creation from PDF uploads (vision extraction → structured content)
- Course review and editing workflow before publishing
- Class management and student progress monitoring
- Automatic image generation for course materials

**Technical Highlights**
- Pluggable AI provider factory — swap between OpenAI, Anthropic, or OpenRouter via env var
- Full course pipeline: PDF upload → AI vision extraction → Zod validation → teacher review → image generation → atomic publish
- JWT auth with access/refresh token rotation and automatic retry on 401
- Mock API interceptor for frontend development and testing without a live backend
- TDD workflow enforced by Claude Code hooks (test-first development)

## Architecture

```
Browser → Next.js (port 3002) → /api proxy → Express (port 3000) → PostgreSQL
                                                    ↓
                                              AI Providers
```

**Backend Layering**
```
Routes → Controllers → Services → Repositories → Prisma → PostgreSQL
                           ↓
                     AI Provider Layer (services/ai/)
```

**Frontend Layering**
```
Pages (app/) → Components → Hooks → API Client (lib/api/client.ts)
                                   → Stores (lib/state/)
```

## Project Structure

```
BookAction/
├── BookAction_BackEnd/          # Express 5 REST API
│   ├── src/
│   │   ├── routes/              # API route definitions
│   │   ├── controllers/         # Request handling
│   │   ├── services/            # Business logic + AI providers
│   │   ├── repositories/        # Data access (Prisma)
│   │   └── middleware/          # Auth, error handling
│   ├── prisma/                  # Schema + migrations
│   └── __tests__/               # Jest + Supertest
├── BookAction_FrontEnd/         # Next.js 16 App Router
│   ├── app/                     # Pages and layouts
│   ├── components/              # UI components
│   ├── lib/
│   │   ├── api/                 # API client + mock interceptor
│   │   ├── hooks/               # Custom React hooks
│   │   └── state/               # Zustand stores
│   └── __tests__/               # Vitest + RTL
├── __tests__/                   # Cross-project integration tests
├── .claude/                     # TDD hooks and commands
└── CLAUDE.md                    # Architecture documentation
```

## Local Development

### Prerequisites

- Node.js 20+
- PostgreSQL with pgvector extension
- An AI provider API key (OpenAI, Anthropic, or OpenRouter)

### Setup

```bash
# Install dependencies
cd BookAction_BackEnd && npm install
cd ../BookAction_FrontEnd && npm install

# Configure environment
cp BookAction_BackEnd/.env.example BookAction_BackEnd/.env
cp BookAction_FrontEnd/.env.example BookAction_FrontEnd/.env
# Edit .env files with your database URL and API keys

# Run database migrations
cd BookAction_BackEnd && npm run prisma:migrate

# Start both servers
cd BookAction_BackEnd && npm run dev     # API on port 3000
cd BookAction_FrontEnd && npm run dev    # Frontend on port 3002
```

### Running Tests

```bash
# Backend tests
cd BookAction_BackEnd && npm test

# Frontend tests (with mock data)
cd BookAction_FrontEnd && NEXT_PUBLIC_USE_MOCK_DATA=true npx vitest run

# Cross-project integration tests
npm test  # from root
```

### Frontend-Only Development

To develop the frontend without a running backend:

```bash
NEXT_PUBLIC_USE_MOCK_DATA=true npm run dev
```

This activates the mock API interceptor, which returns fixture data for all API calls.

## Development Workflow

This project uses a **test-driven development** workflow enforced by Claude Code hooks:

1. **Write tests first** — create failing tests for the feature
2. **Implement** — write minimum code to pass each test (test files are locked during this phase)
3. **Hooks enforce the rules** — guard scripts block test edits during implementation, run type checks on file writes, and verify the test suite on session end

See `.claude/hooks/` for the enforcement scripts and `CLAUDE.md` for full architecture documentation.
