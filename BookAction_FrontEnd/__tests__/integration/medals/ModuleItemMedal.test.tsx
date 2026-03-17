import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import { ModuleItem } from "@/components/learn/ModuleItem";
import { useMedals } from "@/lib/hooks/useApi";
import type { ModuleOverviewItem } from "@/lib/types/api";

vi.mock("@/lib/hooks/useApi", () => ({
  useMedals: vi.fn(),
}));

vi.mock("@/lib/hooks/useGating", () => ({
  useModuleStats: () => ({
    isThemeViewed: true,
    completedConcepts: 1,
    totalConcepts: 1,
    isReflectionViewed: false,
    percentage: 100,
  }),
  useCanAccessConceptIntro: () => ({ canAccess: true }),
}));

vi.mock("@/lib/state/progressStore", () => ({
  useProgressStore: (selector: (state: any) => any) =>
    selector({ isConceptSummaryViewed: () => true }),
}));

const module: ModuleOverviewItem = {
  id: 1,
  title: "Module One",
  theme: { title: "Theme A", context: "", mediaUrl: "", question: "" },
  concepts: [{ id: 42, title: "Test Concept", completed: false }],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ModuleItem — medal badge wiring", () => {
  it("should display a GOLD medal badge for a completed concept when useMedals returns GOLD for that concept", async () => {
    vi.mocked(useMedals).mockReturnValue({
      data: {
        conceptMedals: [{ conceptId: 42, tier: "GOLD", accuracy: 0.95 }],
        moduleMedals: [],
      },
    } as any);

    renderWithProviders(<ModuleItem module={module} />);

    expect(await screen.findByText(/gold/i)).toBeInTheDocument();
  });

  it("should display a SILVER medal badge for a completed concept when useMedals returns SILVER for that concept", async () => {
    vi.mocked(useMedals).mockReturnValue({
      data: {
        conceptMedals: [{ conceptId: 42, tier: "SILVER", accuracy: 0.75 }],
        moduleMedals: [],
      },
    } as any);

    renderWithProviders(<ModuleItem module={module} />);

    expect(await screen.findByText(/silver/i)).toBeInTheDocument();
  });

  it("should not display any medal badge when useMedals returns no matching medal for the concept", async () => {
    vi.mocked(useMedals).mockReturnValue({
      data: {
        conceptMedals: [],
        moduleMedals: [],
      },
    } as any);

    renderWithProviders(<ModuleItem module={module} />);

    await screen.findByText(/Test Concept/i);
    expect(screen.queryByText(/\bgold\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\bsilver\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\bbronze\b/i)).not.toBeInTheDocument();
  });
});
