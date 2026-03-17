import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import {
  useStudentList,
  useStudentDetail,
  useModuleReport,
  teacherQueryKeys,
} from "@/lib/hooks/useTeacherApi";
import api from "@/lib/api/client";
import type {
  StudentListResponse,
  StudentDetail,
  ModuleReport,
} from "@/lib/types/teacher";

vi.mock("@/lib/api/client", () => ({
  default: {
    getStudents: vi.fn(),
    getStudent: vi.fn(),
    getModuleReport: vi.fn(),
  },
}));

const mockedApi = api as unknown as {
  getStudents: ReturnType<typeof vi.fn>;
  getStudent: ReturnType<typeof vi.fn>;
  getModuleReport: ReturnType<typeof vi.fn>;
};

const mockStudentListResponse: StudentListResponse = {
  data: [
    {
      id: 1,
      username: "demo_student",
      email: "student@example.com",
      createdAt: "2026-03-01T00:00:00.000Z",
      lastLogin: "2026-03-12T08:30:00.000Z",
    },
  ],
  pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
};

const mockStudentDetail: StudentDetail = {
  id: 1,
  username: "demo_student",
  email: "student@example.com",
  overallAccuracy: 0.89,
  modulesCompleted: 0,
  conceptBreakdown: [
    {
      conceptId: 1,
      conceptTitle: "Expressing Feelings Clearly",
      completed: true,
      accuracy: 1.0,
      timeSpent: 240,
    },
    {
      conceptId: 2,
      conceptTitle: "Listening Well and Respecting Boundaries",
      completed: false,
      accuracy: 0.67,
      timeSpent: 90,
    },
    {
      conceptId: 3,
      conceptTitle: "Trust, Respect, and Independence",
      completed: false,
      accuracy: null,
      timeSpent: 0,
    },
  ],
};

const mockModuleReport: ModuleReport = {
  completionRate: 0.5,
  avgScore: 0.89,
  avgTimeSpent: 330,
};

function StudentListDisplay() {
  const { data, isLoading } = useStudentList();
  if (isLoading) return <div>loading</div>;
  if (!data) return <div>no data</div>;
  return (
    <div>
      {data.data.map((s) => (
        <div key={s.id} data-testid="student-item">
          {s.username} {s.email}
        </div>
      ))}
    </div>
  );
}

function StudentDetailDisplay() {
  const { data, isLoading, isError } = useStudentDetail(1);
  if (isLoading) return <div>loading</div>;
  if (isError) return <div>error</div>;
  if (!data) return <div>no data</div>;
  return (
    <div>
      <div data-testid="username">{data.username}</div>
      <div data-testid="accuracy">{data.overallAccuracy}</div>
      {data.conceptBreakdown.map((c) => (
        <div key={c.conceptId} data-testid="concept">
          {c.conceptTitle}
        </div>
      ))}
    </div>
  );
}

function ModuleReportDisplay() {
  const { data, isLoading } = useModuleReport(1);
  if (isLoading) return <div>loading</div>;
  if (!data) return <div>no data</div>;
  return (
    <div>
      <div data-testid="completion-rate">{data.completionRate}</div>
      <div data-testid="avg-score">{data.avgScore}</div>
      <div data-testid="avg-time">{data.avgTimeSpent}</div>
    </div>
  );
}

describe("useStudentHooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should expose student list query key", () => {
    expect(teacherQueryKeys.students).toEqual(["teacher", "students"]);
  });

  it("should return student list data from api.getStudents()", async () => {
    mockedApi.getStudents.mockResolvedValue(mockStudentListResponse);

    renderWithProviders(<StudentListDisplay />);

    await screen.findByTestId("student-item");

    expect(screen.getByTestId("student-item")).toHaveTextContent(
      "demo_student"
    );
    expect(screen.getByTestId("student-item")).toHaveTextContent(
      "student@example.com"
    );
  });

  it("should return student detail data from api.getStudent()", async () => {
    mockedApi.getStudent.mockResolvedValue(mockStudentDetail);

    renderWithProviders(<StudentDetailDisplay />);

    await screen.findByTestId("username");

    expect(screen.getByTestId("username")).toHaveTextContent("demo_student");
    expect(screen.getByTestId("accuracy")).toHaveTextContent("0.89");
    expect(screen.getAllByTestId("concept")).toHaveLength(3);
  });

  it("should return module report data from api.getModuleReport()", async () => {
    mockedApi.getModuleReport.mockResolvedValue(mockModuleReport);

    renderWithProviders(<ModuleReportDisplay />);

    await screen.findByTestId("completion-rate");

    expect(screen.getByTestId("completion-rate")).toHaveTextContent("0.5");
    expect(screen.getByTestId("avg-score")).toHaveTextContent("0.89");
    expect(screen.getByTestId("avg-time")).toHaveTextContent("330");
  });

  it("should handle loading state for student list", () => {
    mockedApi.getStudents.mockReturnValue(new Promise(() => {}));

    renderWithProviders(<StudentListDisplay />);

    expect(screen.getByText("loading")).toBeInTheDocument();
  });

  it("should handle error state for student detail", async () => {
    mockedApi.getStudent.mockRejectedValue(new Error("Not found"));

    renderWithProviders(<StudentDetailDisplay />);

    await screen.findByText("error");
    expect(screen.getByText("error")).toBeInTheDocument();
  });
});
