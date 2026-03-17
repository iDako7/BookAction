import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, within, fireEvent } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import ModuleBreakdownTable from "@/components/teacher/ModuleBreakdownTable";
import type { ModuleBreakdownItem } from "@/lib/types/teacher";

function makeModules(count: number): ModuleBreakdownItem[] {
  return Array.from({ length: count }, (_, i) => ({
    moduleId: i + 1,
    title: `Module ${i + 1}`,
    completionRate: 0.5,
    avgScore: 0.8,
  }));
}

describe("ModuleBreakdownTable pagination", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows only 20 data rows when given 30 modules", () => {
    const modules = makeModules(30);
    renderWithProviders(<ModuleBreakdownTable modules={modules} />);

    const tbody = document.querySelector("tbody")!;
    const dataRows = within(tbody).getAllByRole("row");
    expect(dataRows).toHaveLength(20);
  });

  it("shows pagination controls when modules exceed page size", () => {
    const modules = makeModules(30);
    renderWithProviders(<ModuleBreakdownTable modules={modules} />);

    expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /previous/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /next/i })).toBeInTheDocument();
  });

  it("shows rows 21-30 after clicking Next", () => {
    const modules = makeModules(30);
    renderWithProviders(<ModuleBreakdownTable modules={modules} />);

    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    // Page 2 should show modules 21-30
    expect(screen.getByText("Module 21")).toBeInTheDocument();
    expect(screen.getByText("Module 30")).toBeInTheDocument();
    expect(screen.queryByText("Module 1")).not.toBeInTheDocument();
    expect(screen.getByText(/Page 2 of 2/)).toBeInTheDocument();
  });

  it("does not show pagination when total modules <= 20", () => {
    const modules = makeModules(15);
    renderWithProviders(<ModuleBreakdownTable modules={modules} />);

    expect(screen.queryByRole("button", { name: /previous/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /next/i })).not.toBeInTheDocument();
  });

  it("disables Previous button on page 1", () => {
    const modules = makeModules(30);
    renderWithProviders(<ModuleBreakdownTable modules={modules} />);

    const prevButton = screen.getByRole("button", { name: /previous/i });
    expect(prevButton).toBeDisabled();
  });

  it("disables Next button on last page", () => {
    const modules = makeModules(30);
    renderWithProviders(<ModuleBreakdownTable modules={modules} />);

    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    const nextButton = screen.getByRole("button", { name: /next/i });
    expect(nextButton).toBeDisabled();
  });
});
