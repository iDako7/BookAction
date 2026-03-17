import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import ConceptSummaryPage from "@/app/module/[moduleId]/concept/[conceptId]/summary/page";
import {
  useConceptSummary,
  useConceptTutorial,
  useModulesOverview,
  useUpdateConceptProgress,
  useMedals,
} from "@/lib/hooks/useApi";

vi.mock("@/lib/hooks/useApi", () => ({
  useConceptSummary: vi.fn(),
  useConceptTutorial: vi.fn(),
  useModulesOverview: vi.fn(),
  useUpdateConceptProgress: vi.fn(),
  useMedals: vi.fn(),
}));

vi.mock("@/lib/state/progressStore", () => ({
  useProgressStore: (selector: (state: any) => any) =>
    selector({ markConceptSummaryViewed: vi.fn() }),
}));

vi.mock("@/lib/state/authStore", () => ({
  useAuthStore: (selector: (state: any) => any) =>
    selector({ user: { id: 1 } }),
}));

// moduleId=1, conceptId=42
const params = Object.assign(
  Promise.resolve({ moduleId: "1", conceptId: "42" }),
  { _testValue: { moduleId: "1", conceptId: "42" } }
) as any;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useConceptSummary).mockReturnValue({
    data: { summaryContent: "Test summary content.", nextConceptIntro: null },
    isLoading: false,
  } as any);
  vi.mocked(useConceptTutorial).mockReturnValue({
    data: { title: "Test Concept Title" },
    isLoading: false,
  } as any);
  vi.mocked(useModulesOverview).mockReturnValue({ data: null } as any);
  vi.mocked(useUpdateConceptProgress).mockReturnValue({ mutate: vi.fn() } as any);
});

describe("ConceptSummaryPage — medal display", () => {
  it("should display a GOLD medal badge when useMedals returns a GOLD medal for this concept", async () => {
    vi.mocked(useMedals).mockReturnValue({
      data: {
        conceptMedals: [{ conceptId: 42, tier: "GOLD", accuracy: 0.95 }],
        moduleMedals: [],
      },
    } as any);

    renderWithProviders(<ConceptSummaryPage params={params} />);

    expect(await screen.findByText(/gold/i)).toBeInTheDocument();
  });

  it("should display a SILVER medal badge when useMedals returns a SILVER medal for this concept", async () => {
    vi.mocked(useMedals).mockReturnValue({
      data: {
        conceptMedals: [{ conceptId: 42, tier: "SILVER", accuracy: 0.75 }],
        moduleMedals: [],
      },
    } as any);

    renderWithProviders(<ConceptSummaryPage params={params} />);

    expect(await screen.findByText(/silver/i)).toBeInTheDocument();
  });

  it("should not display a medal badge when no medal was earned for this concept (NONE tier)", async () => {
    vi.mocked(useMedals).mockReturnValue({
      data: {
        conceptMedals: [],
        moduleMedals: [],
      },
    } as any);

    renderWithProviders(<ConceptSummaryPage params={params} />);

    await screen.findByText(/Concept Complete/i);
    expect(screen.queryByText(/\bgold\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\bsilver\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\bbronze\b/i)).not.toBeInTheDocument();
  });

  it("should display a module medal when useMedals returns a module medal for this module", async () => {
    vi.mocked(useMedals).mockReturnValue({
      data: {
        conceptMedals: [],
        moduleMedals: [{ moduleId: 1, tier: "GOLD", accuracy: 0.9 }],
      },
    } as any);

    renderWithProviders(<ConceptSummaryPage params={params} />);

    expect(await screen.findByText(/gold/i)).toBeInTheDocument();
  });
});
