import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ConceptItem } from "@/components/learn/ConceptItem";
import type { MedalTier } from "@/lib/types/api";

vi.mock("@/lib/hooks/useGating", () => ({
  useCanAccessConceptIntro: () => ({ canAccess: true }),
}));

vi.mock("@/lib/state/progressStore", () => ({
  useProgressStore: (selector: (state: any) => any) =>
    selector({ isConceptSummaryViewed: () => true }),
}));

const concept = { id: 42, title: "Test Concept", completed: false };

describe("ConceptItem — medal badge display", () => {
  it("should display a compact MedalBadge when concept is completed and medalTier is GOLD", () => {
    render(
      // medalTier not yet in ConceptItemProps — will be RED until M4 is implemented
      <ConceptItem moduleId={1} concept={concept} index={0} medalTier={"GOLD" as MedalTier} />
    );
    expect(screen.getByText(/gold/i)).toBeInTheDocument();
  });

  it("should display a compact MedalBadge when concept is completed and medalTier is SILVER", () => {
    render(
      <ConceptItem moduleId={1} concept={concept} index={0} medalTier={"SILVER" as MedalTier} />
    );
    expect(screen.getByText(/silver/i)).toBeInTheDocument();
  });

  it("should display a compact MedalBadge when concept is completed and medalTier is BRONZE", () => {
    render(
      <ConceptItem moduleId={1} concept={concept} index={0} medalTier={"BRONZE" as MedalTier} />
    );
    expect(screen.getByText(/bronze/i)).toBeInTheDocument();
  });

  it("should not display a MedalBadge when medalTier is NONE", () => {
    render(
      <ConceptItem moduleId={1} concept={concept} index={0} medalTier={"NONE" as MedalTier} />
    );
    expect(screen.queryByText(/gold/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/silver/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/bronze/i)).not.toBeInTheDocument();
  });

  it("should not display a MedalBadge when medalTier prop is not provided", () => {
    render(<ConceptItem moduleId={1} concept={concept} index={0} />);
    expect(screen.queryByText(/gold/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/silver/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/bronze/i)).not.toBeInTheDocument();
  });
});
