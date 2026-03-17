import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import StudentsPage from "@/app/teacher/students/page";
import type { StudentListResponse } from "@/lib/types/teacher";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/teacher/students",
}));

vi.mock("@/lib/hooks/useTeacherApi", () => ({
  useStudentList: vi.fn(),
}));

import { useStudentList } from "@/lib/hooks/useTeacherApi";

const mockedUseStudentList = useStudentList as unknown as ReturnType<
  typeof vi.fn
>;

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

describe("StudentsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render page title "Students"', () => {
    mockedUseStudentList.mockReturnValue({
      data: mockStudentListResponse,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<StudentsPage />);

    expect(screen.getByText("Students")).toBeInTheDocument();
  });

  it("should render StudentTable component", () => {
    mockedUseStudentList.mockReturnValue({
      data: mockStudentListResponse,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<StudentsPage />);

    // StudentTable renders student data
    expect(screen.getByText("demo_student")).toBeInTheDocument();
    expect(screen.getByText("student@example.com")).toBeInTheDocument();
  });
});
