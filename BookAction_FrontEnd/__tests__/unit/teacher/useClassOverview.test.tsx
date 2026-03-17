import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import { useClassOverview, teacherQueryKeys } from "@/lib/hooks/useTeacherApi";
import api from "@/lib/api/client";
import type { ClassOverview } from "@/lib/types/teacher";

vi.mock("@/lib/api/client", () => ({
  default: { getClassOverview: vi.fn() },
}));

const mockedApi = api as unknown as { getClassOverview: ReturnType<typeof vi.fn> };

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

function ClassOverviewDisplay() {
  const { data, isLoading, isError } = useClassOverview();
  if (isLoading) return <div>loading</div>;
  if (isError) return <div>error</div>;
  if (!data) return <div>no data</div>;
  return (
    <div>
      <div data-testid="total-students">{data.totalStudents}</div>
      <div data-testid="total-modules">{data.totalModules}</div>
      <div data-testid="avg-completion">{data.avgCompletionRate}</div>
      <div data-testid="avg-quiz-score">{data.avgQuizScore}</div>
      {data.moduleBreakdown.map((m) => (
        <div key={m.moduleId} data-testid="module-breakdown">
          {m.title} completion:{m.completionRate} score:
          {m.avgScore === null ? "N/A" : m.avgScore}
        </div>
      ))}
    </div>
  );
}

describe("useClassOverview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should expose a teacher class overview query key", () => {
    expect(teacherQueryKeys.classOverview).toEqual([
      "teacher",
      "classOverview",
    ]);
  });

  it("should return class overview data from api.getClassOverview()", async () => {
    mockedApi.getClassOverview.mockResolvedValue(mockOverviewData);

    renderWithProviders(<ClassOverviewDisplay />);

    await screen.findByTestId("total-students");

    expect(screen.getByTestId("total-students")).toHaveTextContent("1");
    expect(screen.getByTestId("total-modules")).toHaveTextContent("2");
    expect(screen.getByTestId("avg-completion")).toHaveTextContent("0.25");
    expect(screen.getByTestId("avg-quiz-score")).toHaveTextContent("0.89");
  });

  it("should return module breakdown with per-module stats", async () => {
    mockedApi.getClassOverview.mockResolvedValue(mockOverviewData);

    renderWithProviders(<ClassOverviewDisplay />);

    await screen.findAllByTestId("module-breakdown");

    const breakdowns = screen.getAllByTestId("module-breakdown");
    expect(breakdowns).toHaveLength(2);
    expect(breakdowns[0]).toHaveTextContent("Communication and Boundaries");
    expect(breakdowns[0]).toHaveTextContent("completion:0.5");
    expect(breakdowns[0]).toHaveTextContent("score:0.89");
  });

  it("should handle modules with null avgScore", async () => {
    mockedApi.getClassOverview.mockResolvedValue(mockOverviewData);

    renderWithProviders(<ClassOverviewDisplay />);

    await screen.findAllByTestId("module-breakdown");

    const breakdowns = screen.getAllByTestId("module-breakdown");
    expect(breakdowns[1]).toHaveTextContent(
      "Healthy vs. Unhealthy Relationships"
    );
    expect(breakdowns[1]).toHaveTextContent("score:N/A");
  });

  it("should show loading state while fetching", () => {
    mockedApi.getClassOverview.mockReturnValue(new Promise(() => {}));

    renderWithProviders(<ClassOverviewDisplay />);

    expect(screen.getByText("loading")).toBeInTheDocument();
  });

  it("should show error state when API call fails", async () => {
    mockedApi.getClassOverview.mockRejectedValue(new Error("Network error"));

    renderWithProviders(<ClassOverviewDisplay />);

    await screen.findByText("error");
    expect(screen.getByText("error")).toBeInTheDocument();
  });

  it("should call api.getClassOverview exactly once on mount", async () => {
    mockedApi.getClassOverview.mockResolvedValue(mockOverviewData);

    renderWithProviders(<ClassOverviewDisplay />);

    await screen.findByTestId("total-students");

    expect(mockedApi.getClassOverview).toHaveBeenCalledTimes(1);
  });

  it("should handle empty module breakdown array", async () => {
    mockedApi.getClassOverview.mockResolvedValue({
      ...mockOverviewData,
      moduleBreakdown: [],
    });

    renderWithProviders(<ClassOverviewDisplay />);

    await screen.findByTestId("total-students");

    expect(screen.queryAllByTestId("module-breakdown")).toHaveLength(0);
  });
});
