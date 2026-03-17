# Teacher Portal Dashboard — Design Brief for Claude Artifact

## 1. Project Context

BookAction is a relationship-skills learning platform for students. Teachers need a dashboard to monitor class progress. Phase 3 adds a teacher portal — starting with a **class overview dashboard** that shows aggregate stats and per-module breakdowns at a glance.

## 2. Scope — What to Design

Design the `/teacher` dashboard page only.

The teacher navigation has 4 tabs: **Dashboard**, **Students**, **Courses**, **Reports**. Only **Dashboard** is being designed now — the other tabs are future phases (show them as inactive/disabled in the nav).

## 3. User Stories

- **T1 — Role-based routing:** Teachers land on `/teacher` after login and see teacher-specific navigation tabs.
- **T2 — Class overview dashboard:** Teacher sees 4 summary stat cards (total students, total modules, avg completion rate, avg quiz score) plus a module-by-module breakdown table below.

## 4. API Data Shape

The dashboard fetches `GET /api/teacher/class-overview`. Use this exact mock data:

```json
{
  "totalStudents": 42,
  "totalModules": 5,
  "avgCompletionRate": 0.68,
  "avgQuizScore": 0.82,
  "moduleBreakdown": [
    {
      "moduleId": 1,
      "title": "Communication and Boundaries",
      "completionRate": 0.85,
      "avgScore": 0.89
    },
    {
      "moduleId": 2,
      "title": "Healthy vs. Unhealthy Relationships",
      "completionRate": 0.72,
      "avgScore": 0.81
    },
    {
      "moduleId": 3,
      "title": "Consent and Respect",
      "completionRate": 0.65,
      "avgScore": 0.78
    },
    {
      "moduleId": 4,
      "title": "Digital Citizenship",
      "completionRate": 0.45,
      "avgScore": 0.76
    },
    {
      "moduleId": 5,
      "title": "Conflict Resolution",
      "completionRate": 0.30,
      "avgScore": null
    }
  ]
}
```

Display `avgCompletionRate` and `avgQuizScore` as percentages (e.g. 0.68 → "68%"). Show `null` scores as "—".

## 5. Design System Reference

These patterns are extracted directly from the existing BookAction codebase:

**Colors (Tailwind classes used in production):**
- Primary gradient: `bg-gradient-to-b from-blue-400 to-sky-400` (buttons, active nav tabs, logo)
- Hero gradient: `bg-gradient-to-r from-[#2b7fff] to-[#00b8db]` (badges)
- Text gradient: `bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-sky-400`
- Background: `bg-blue-50/50` (page bg), `bg-white` (cards)
- Borders: `border-blue-100`
- Text: `text-slate-900` (headings), `text-slate-600` (body), `text-slate-500` (labels)
- Teacher accent: `indigo` — use for teacher-specific badges/indicators (e.g. `bg-indigo-100 text-indigo-500`)
- Shadows: `shadow-sm` (cards), `shadow-lg shadow-blue-500/20` (logo, active elements)

**Typography:**
- Font: Inter (sans-serif)
- Page title: `text-3xl font-extrabold text-slate-900`
- Card number: `text-4xl font-bold text-slate-900`
- Card label: `text-slate-500 font-medium`
- Section heading: `text-xl font-bold text-slate-900`
- Body text: `text-slate-600`

**Components & Patterns:**
- Card: `rounded-2xl bg-white border-blue-100 shadow-sm p-6`
- Stat card icon box: `w-16 h-16 rounded-2xl flex items-center justify-center` with colored bg (e.g. `bg-amber-100 text-amber-500`)
- Header nav: pill tabs inside `rounded-2xl bg-slate-100 p-1`, active tab gets gradient bg
- Glass-morphic header: `bg-white/95 backdrop-blur sticky top-0 z-50 border-b border-blue-100`
- Progress bar: Radix-based, `h-4 bg-blue-100` track with gradient fill
- Container: `container mx-auto px-4 max-w-4xl`
- Page spacing: `space-y-8`, cards use `gap-6`

## 6. Design Direction

- **Nav:** Extend the existing header by replacing student tabs (Learn/Profile) with teacher tabs (Dashboard/Students/Courses/Reports) using the same pill-tab pattern
- **Palette:** Same blue-to-sky gradient for active states. Use `indigo` as a subtle accent for teacher badges (e.g. a small "Teacher" badge next to the logo)
- **Layout reference:** Google Classroom teacher dashboard — clean grid of stat cards up top, content list below
- **Structure:** 4 metric cards in a responsive grid (`grid-cols-2 md:grid-cols-4`) + module breakdown list/table below

## 7. Wireframe

```
┌──────────────────────────────────────────────────┐
│ [📘] BookAction  🏷Teacher  [Dashboard][Students]│  ← header + pill tabs
│                              [Courses] [Reports] │
├──────────────────────────────────────────────────┤
│                                                  │
│  Teacher Dashboard                               │
│  Welcome back! Here's your class overview.       │
│                                                  │
│  ┌──────────┐ ┌──────────┐ ┌─────────┐ ┌──────┐│
│  │ 👥       │ │ 📚       │ │ 📊      │ │ ⭐   ││
│  │   42     │ │    5     │ │   68%   │ │  82% ││  ← 4 stat cards
│  │ Students │ │ Modules  │ │ Compl.  │ │ Score ││
│  └──────────┘ └──────────┘ └─────────┘ └──────┘│
│                                                  │
│  Module Breakdown                                │
│  ┌──────────────────────────────────────────────┐│
│  │ Module  Title               Completion Score ││
│  │ 1       Communication...       85%     89%  ││
│  │ 2       Healthy vs Un...       72%     81%  ││
│  │ 3       Consent and R...       65%     78%  ││
│  │ 4       Digital Citiz...       45%     76%  ││
│  │ 5       Conflict Reso...       30%      —   ││
│  └──────────────────────────────────────────────┘│
│                                                  │
└──────────────────────────────────────────────────┘
```

## 8. Artifact Instructions

Create a **single React component** that renders this teacher dashboard as a visual mockup.

Requirements:
- Use **Tailwind CSS** classes matching Section 5 exactly
- Use the **mock data from Section 4** hardcoded in the component
- Include the **header** with BookAction logo and teacher pill-tab navigation
- Show all **4 stat cards** in a responsive grid
- Show the **module breakdown** as a clean table or card list with progress bars
- Format percentages from decimals (0.68 → "68%"), show null as "—"
- Use Lucide icon names as emoji placeholders (👥 Users, 📚 BookOpen, 📊 TrendingUp, ⭐ Star)
- Match the existing app's visual feel: soft shadows, rounded-2xl corners, blue-100 borders, gradient accents
