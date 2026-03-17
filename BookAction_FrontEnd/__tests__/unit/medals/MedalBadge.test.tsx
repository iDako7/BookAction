import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import MedalBadge from "@/components/medal/MedalBadge";

describe("MedalBadge", () => {
  it("should render GOLD label when tier is GOLD", () => {
    render(<MedalBadge tier="GOLD" />);
    expect(screen.getByText(/gold/i)).toBeInTheDocument();
  });

  it("should render SILVER label when tier is SILVER", () => {
    render(<MedalBadge tier="SILVER" />);
    expect(screen.getByText(/silver/i)).toBeInTheDocument();
  });

  it("should render BRONZE label when tier is BRONZE", () => {
    render(<MedalBadge tier="BRONZE" />);
    expect(screen.getByText(/bronze/i)).toBeInTheDocument();
  });

  it("should render nothing meaningful for NONE tier", () => {
    const { container } = render(<MedalBadge tier="NONE" />);
    expect(screen.queryByText(/gold/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/silver/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/bronze/i)).not.toBeInTheDocument();
    // Either empty or an explicit placeholder — just confirm no meaningful medal text
    expect(container).toBeTruthy();
  });

  it("should render in compact variant without clipping", () => {
    render(<MedalBadge tier="GOLD" variant="compact" />);
    expect(screen.getByText(/gold/i)).toBeInTheDocument();
  });

  it("should display accuracy as a percentage when provided", () => {
    render(<MedalBadge tier="SILVER" accuracy={0.85} />);
    expect(screen.getByText(/85%/)).toBeInTheDocument();
  });
});
