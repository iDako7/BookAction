import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import AIPracticeLoading from "@/components/practice/AIPracticeLoading";

describe("AIPracticeLoading", () => {
  it("renders loading text", () => {
    render(<AIPracticeLoading />);
    expect(
      screen.getByText("Generating personalized questions...")
    ).toBeInTheDocument();
  });

  it("renders skeleton placeholders", () => {
    const { container } = render(<AIPracticeLoading />);
    const skeletons = container.querySelectorAll(".animate-pulse");
    expect(skeletons.length).toBeGreaterThanOrEqual(3);
  });
});
