import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import TeacherDashboardPage from "@/app/teacher/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/teacher",
}));

vi.mock("@/lib/hooks/useTeacherApi", () => ({
  useClassOverview: vi.fn(),
}));

import { useClassOverview } from "@/lib/hooks/useTeacherApi";
import type { ClassOverview } from "@/lib/types/teacher";

const mockedUseClassOverview = useClassOverview as unknown as ReturnType<typeof vi.fn>;

const mockOverviewData: ClassOverview = {
  totalStudents: 1,
  totalModules: 2,
  avgCompletionRate: 0.25,
  avgQuizScore: 0.89,
  moduleBreakdown: [
    {
      moduleId: 1,
      title: "Communication and Boundaries",
      completionRate: 0.5,
      avgScore: 0.89,
    },
    {
      moduleId: 2,
      title: "Healthy vs. Unhealthy Relationships",
      completionRate: 0,
      avgScore: null,
    },
  ],
};

describe("TeacherDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should render 4 metric cards with correct values", async () => {
    mockedUseClassOverview.mockReturnValue({
      data: mockOverviewData,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<TeacherDashboardPage />);

    // Total Students
    expect(screen.getByText("Total Students")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();

    // Total Modules
    expect(screen.getByText("Total Modules")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();

    // Avg Completion Rate (displayed as percentage)
    expect(screen.getByText("Avg Completion Rate")).toBeInTheDocument();
    expect(screen.getByText("25%")).toBeInTheDocument();

    // Avg Quiz Score (displayed as percentage)
    expect(screen.getByText("Avg Quiz Score")).toBeInTheDocument();
    expect(screen.getByText("89%")).toBeInTheDocument();
  });

  it("should show loading skeletons while data is loading", () => {
    mockedUseClassOverview.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });

    renderWithProviders(<TeacherDashboardPage />);

    // Should not show actual data
    expect(screen.queryByText("Total Students")).not.toBeInTheDocument();
    // Should have skeleton/loading indicators
    const skeletons = document.querySelectorAll('[data-testid="skeleton"], .animate-pulse, [class*="skeleton"]');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("should render module breakdown table with rows matching moduleBreakdown data", () => {
    mockedUseClassOverview.mockReturnValue({
      data: mockOverviewData,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<TeacherDashboardPage />);

    expect(screen.getByText("Communication and Boundaries")).toBeInTheDocument();
    expect(screen.getByText("Healthy vs. Unhealthy Relationships")).toBeInTheDocument();

    // Table should have rows for each module
    const rows = screen.getAllByRole("row");
    // Header row + 2 data rows
    expect(rows.length).toBeGreaterThanOrEqual(3);
  });

  it("should display 'N/A' for modules with null avgScore", () => {
    mockedUseClassOverview.mockReturnValue({
      data: mockOverviewData,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<TeacherDashboardPage />);

    expect(screen.getByText("N/A")).toBeInTheDocument();
  });

  it("should show error state when API fails", () => {
    mockedUseClassOverview.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("Network error"),
    });

    renderWithProviders(<TeacherDashboardPage />);

    // Should display some kind of error message
    expect(screen.getByText(/error|failed|something went wrong/i)).toBeInTheDocument();
  });
});
