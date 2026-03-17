# Frontend Medal System Migration Plan

## Overview

Replace the hardcoded trophy system with real medal data from the backend `GET /api/medals` API. Also clean up the profile page stats and add medal indicators to concept cards and the concept completion flow.

Full API reference: see `docs/api_designV2.0.md` (Medals section + Concepts section for progress side effects).

---

## TDD Workflow

This plan is split into 3 rounds. Each round follows the project's strict TDD cycle:

1. **Write tests:** `/project:write-tests <feature>`
2. **Implement:** `CLAUDE_TDD_MODE=implement /project:implement <feature>`

Tests should mock `api.getMedals()` and `useMedals()` — no real HTTP calls in tests.

---

## Round 1: API Layer + MedalBadge Component

**Write tests then implement together.** These are small, tightly coupled — the badge needs the types.

### M1: API Layer

Add the foundation that all other rounds depend on.

- Add medal types to `lib/types/api.ts` — `MedalTier`, `ConceptMedal`, `ModuleMedal`, `MedalSummary`
- Add `api.getMedals()` to `lib/api/client.ts`
- Add `useMedals()` hook + `medals` query key to `lib/hooks/useApi.ts`

### M2: MedalBadge Component

Create a reusable `components/medal/MedalBadge.tsx` that renders a tier-aware badge. This component will be used on the profile page, concept cards, and summary page.

- Visual distinction per tier (color, icon, or label)
- Support a compact variant for concept cards and a larger variant for the profile collection
- Handle NONE tier gracefully (no medal earned yet)

### Round 1 outcome

After this round, `MedalTier` type, `useMedals()` hook, and `<MedalBadge>` component all exist and are tested. Rounds 2 and 3 can reference them.

---

## Round 2: Profile Page Overhaul

**Write tests then implement.** This is the biggest change — deserves its own round.

### M3: Profile Page

Rework `app/profile/page.tsx`:

- **Stats cards**: Replace the hardcoded "Day Streak" (currently shows "7") with a "Total Medals" or "Gold Medals" count from `useMedals()`. Keep "Lessons Completed" and "Overall Progress" but source from API data (`useModulesOverview`) instead of local `progressStore` where possible.
- **Trophy Collection → Medal Collection**: Remove the hardcoded `trophies` array. Replace with concept medals and module medals from `useMedals()`. Use `<MedalBadge>` from Round 1. Show medal tier, accuracy percentage, and concept/module name (cross-reference with `useModulesOverview` data for names).
- Handle loading and empty states.

### Round 2 outcome

Profile page displays real medal data from the API. Hardcoded trophies and fake stats are gone.

---

## Round 3: Concept Cards + Completion Notification

**Write tests then implement together.** Both are small additions to existing pages, independent of each other.

### M4: Concept Cards on Learn Page

Add small medal badges to concept items on the learn/module pages.

- Update `components/learn/ConceptItem.tsx` to accept and display medal tier
- Source medal data from `useMedals()` in the parent page/component
- Match concept medals to concept cards by `conceptId`

### M5: Medal Notification on Concept Completion

On the concept summary page (`app/module/[moduleId]/concept/[conceptId]/summary/page.tsx`), after the user completes a concept:

- Invalidate the `["medals"]` query to refetch
- Display a notification or inline indicator showing the medal earned/updated for this concept
- If this concept completion also triggers a module medal (all concepts in module done), show that too

Note: Medals are awarded server-side when `POST /concepts/:id/progress` is called with `isCompleted: true`. The frontend just needs to refetch medals after that call.

### Round 3 outcome

Medal badges appear on concept cards in the learn page. Completing a concept shows the medal earned.

---

## Round Summary


| Round | Milestones                             | Write tests | Implement | Builds on                      |
| ----- | -------------------------------------- | ----------- | --------- | ------------------------------ |
| **1** | M1 + M2 (API layer + MedalBadge)       | Session 1   | Session 2 | Nothing — foundation           |
| **2** | M3 (Profile page overhaul)             | Session 3   | Session 4 | Round 1 types, hook, component |
| **3** | M4 + M5 (Concept cards + notification) | Session 5   | Session 6 | Round 1 types, hook, component |


Rounds 2 and 3 are independent of each other — can be done in either order after Round 1.

---

## Dependency Graph

```
Round 1: M1 (API Layer) + M2 (MedalBadge)
    ├── Round 2: M3 (Profile Page)
    └── Round 3: M4 (Concept Cards) + M5 (Completion Notification)
```

