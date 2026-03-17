import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import ClassReport from "@/components/teacher/ClassReport";
import type { ModuleReport } from "@/lib/types/teacher";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/teacher/reports",
}));

vi.mock("@/lib/hooks/useTeacherApi", () => ({
  useModuleReport: vi.fn(),
  useExportReport: vi.fn(),
}));

import { useModuleReport, useExportReport } from "@/lib/hooks/useTeacherApi";

const mockedUseModuleReport = useModuleReport as unknown as ReturnType<
  typeof vi.fn
>;
const mockedUseExportReport = useExportReport as unknown as ReturnType<
  typeof vi.fn
>;

const mockModuleReport: ModuleReport = {
  completionRate: 0.5,
  avgScore: 0.89,
  avgTimeSpent: 330,
};

describe("ClassReport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedUseExportReport.mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    });
  });

  it("should render report metrics (completion rate, avg score)", () => {
    mockedUseModuleReport.mockReturnValue({
      data: mockModuleReport,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<ClassReport moduleId={1} />);

    // Completion rate displayed as percentage
    expect(screen.getByText(/50%/)).toBeInTheDocument();
    // Avg score displayed as percentage
    expect(screen.getByText(/89%/)).toBeInTheDocument();
  });

  it("should have Export CSV button", () => {
    mockedUseModuleReport.mockReturnValue({
      data: mockModuleReport,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<ClassReport moduleId={1} />);

    expect(
      screen.getByRole("button", { name: /export csv/i })
    ).toBeInTheDocument();
  });

  it("should show loading state while fetching", () => {
    mockedUseModuleReport.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });

    renderWithProviders(<ClassReport moduleId={1} />);

    const skeletons = document.querySelectorAll(
      '[data-testid="skeleton"], .animate-pulse, [class*="skeleton"]'
    );
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("should show error state on failure", () => {
    mockedUseModuleReport.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("Failed to load report"),
    });

    renderWithProviders(<ClassReport moduleId={1} />);

    expect(
      screen.getByText(/error|failed|something went wrong/i)
    ).toBeInTheDocument();
  });
});
