import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import CoursesPage from "@/app/teacher/courses/page";
import type { CourseDraftListResponse } from "@/lib/types/teacher";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/teacher/courses",
}));

vi.mock("@/lib/hooks/useTeacherApi", () => ({
  useCourseDrafts: vi.fn(),
}));

import { useCourseDrafts } from "@/lib/hooks/useTeacherApi";

const mockedUseCourseDrafts = useCourseDrafts as unknown as ReturnType<
  typeof vi.fn
>;

const mockDraftListResponse: CourseDraftListResponse = {
  data: [
    {
      id: 1,
      title: "Digital Citizenship and Online Safety",
      status: "REVIEW",
      source_type: "pdf",
      created_at: "2026-03-11T10:00:00.000Z",
      updated_at: "2026-03-11T10:15:00.000Z",
    },
  ],
};

describe("CoursesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render page title "Courses"', () => {
    mockedUseCourseDrafts.mockReturnValue({
      data: mockDraftListResponse,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CoursesPage />);

    expect(screen.getByText("Courses")).toBeInTheDocument();
  });

  it("should render CourseList component", () => {
    mockedUseCourseDrafts.mockReturnValue({
      data: mockDraftListResponse,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CoursesPage />);

    // CourseList renders course data
    expect(
      screen.getByText("Digital Citizenship and Online Safety")
    ).toBeInTheDocument();
  });
});
