import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AIPracticeError from "@/components/practice/AIPracticeError";

describe("AIPracticeError", () => {
  it("renders error message and retry button", () => {
    render(<AIPracticeError onRetry={vi.fn()} />);
    expect(
      screen.getByText("Couldn't generate questions")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });

  it("calls onRetry when retry button is clicked", () => {
    const onRetry = vi.fn();
    render(<AIPracticeError onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows rate limit message with countdown when rateLimitSeconds is provided", () => {
    render(<AIPracticeError onRetry={vi.fn()} rateLimitSeconds={120} />);
    expect(screen.getByText("Practice limit reached")).toBeInTheDocument();
    expect(screen.getByText(/try again in 2 minutes/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeDisabled();
  });
});
