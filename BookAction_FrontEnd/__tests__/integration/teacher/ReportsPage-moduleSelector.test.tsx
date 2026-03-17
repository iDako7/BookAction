import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import ReportsPage from "@/app/teacher/reports/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/teacher/reports",
}));

vi.mock("@/lib/hooks/useTeacherApi", () => ({
  useClassOverview: vi.fn(),
  useModuleReport: vi.fn(),
  useExportReport: vi.fn(),
}));

import { useClassOverview, useModuleReport, useExportReport } from "@/lib/hooks/useTeacherApi";

const mockedUseClassOverview = useClassOverview as unknown as ReturnType<typeof vi.fn>;
const mockedUseModuleReport = useModuleReport as unknown as ReturnType<typeof vi.fn>;
const mockedUseExportReport = useExportReport as unknown as ReturnType<typeof vi.fn>;

const mockModules = [
  { moduleId: 1, title: "Communication and Boundaries", completionRate: 0.5, avgScore: 0.89 },
  { moduleId: 2, title: "Healthy Relationships", completionRate: 0.3, avgScore: 0.75 },
  { moduleId: 3, title: "Self-Care Basics", completionRate: 0.8, avgScore: 0.92 },
];

describe("ReportsPage module selector", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockedUseClassOverview.mockReturnValue({
      data: {
        totalStudents: 10,
        totalModules: 3,
        avgCompletionRate: 0.5,
        avgQuizScore: 0.85,
        moduleBreakdown: mockModules,
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    mockedUseModuleReport.mockReturnValue({
      data: {
        completionRate: 0.5,
        avgScore: 0.89,
        avgTimeSpent: 120,
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    mockedUseExportReport.mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    });
  });

  it("renders a module selector dropdown", () => {
    renderWithProviders(<ReportsPage />);

    const select = screen.getByRole("combobox");
    expect(select).toBeInTheDocument();
  });

  it("shows all module titles as options", () => {
    renderWithProviders(<ReportsPage />);

    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(options[0]).toHaveTextContent("Communication and Boundaries");
    expect(options[1]).toHaveTextContent("Healthy Relationships");
    expect(options[2]).toHaveTextContent("Self-Care Basics");
  });

  it("defaults to first module", () => {
    renderWithProviders(<ReportsPage />);

    // useModuleReport should have been called with moduleId 1 (first module)
    expect(mockedUseModuleReport).toHaveBeenCalledWith(1);
  });

  it("updates report when a different module is selected", async () => {
    renderWithProviders(<ReportsPage />);

    const select = screen.getByRole("combobox");
    fireEvent.change(select, { target: { value: "2" } });

    await waitFor(() => {
      expect(mockedUseModuleReport).toHaveBeenCalledWith(2);
    });
  });

  it("shows loading state while class overview is loading", () => {
    mockedUseClassOverview.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });

    renderWithProviders(<ReportsPage />);

    // Should not show the select when data is loading
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});
