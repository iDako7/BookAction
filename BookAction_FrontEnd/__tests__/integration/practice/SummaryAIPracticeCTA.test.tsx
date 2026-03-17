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

const params = Object.assign(
  Promise.resolve({ moduleId: "1", conceptId: "1" }),
  { _testValue: { moduleId: "1", conceptId: "1" } }
) as any;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useConceptSummary).mockReturnValue({
    data: {
      summaryContent: "Test summary content.",
      nextConceptIntro: null,
    },
    isLoading: false,
  } as any);
  vi.mocked(useConceptTutorial).mockReturnValue({
    data: { title: "Test Concept" },
    isLoading: false,
  } as any);
  vi.mocked(useModulesOverview).mockReturnValue({ data: null } as any);
  vi.mocked(useUpdateConceptProgress).mockReturnValue({
    mutate: vi.fn(),
  } as any);
  vi.mocked(useMedals).mockReturnValue({
    data: { conceptMedals: [], moduleMedals: [] },
  } as any);
});

describe("Summary page — AI Practice CTA", () => {
  it("renders Try AI Practice button", async () => {
    renderWithProviders(<ConceptSummaryPage params={params} />);
    expect(
      await screen.findByText("Try AI Practice")
    ).toBeInTheDocument();
  });

  it("Try AI Practice links to correct route", async () => {
    renderWithProviders(<ConceptSummaryPage params={params} />);
    const link = (await screen.findByText("Try AI Practice")).closest("a");
    expect(link).toHaveAttribute(
      "href",
      "/module/1/concept/1/practice/ai"
    );
  });
});
