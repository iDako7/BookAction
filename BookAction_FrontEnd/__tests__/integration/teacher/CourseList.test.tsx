import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import CourseList from "@/components/teacher/CourseList";
import type { CourseDraftListResponse, CourseDraft } from "@/lib/types/teacher";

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

const mockDrafts: CourseDraft[] = [
  {
    id: 1,
    title: "Digital Citizenship and Online Safety",
    status: "REVIEW",
    source_type: "pdf",
    created_at: "2026-03-11T10:00:00.000Z",
    updated_at: "2026-03-11T10:15:00.000Z",
  },
  {
    id: 2,
    title: "Introduction to Programming",
    status: "DRAFT",
    source_type: "md",
    created_at: "2026-03-10T08:00:00.000Z",
    updated_at: "2026-03-10T08:30:00.000Z",
  },
];

const mockDraftListResponse: CourseDraftListResponse = {
  data: mockDrafts,
};

describe("CourseList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should render course cards with title and status badge", () => {
    mockedUseCourseDrafts.mockReturnValue({
      data: mockDraftListResponse,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CourseList />);

    expect(
      screen.getByText("Digital Citizenship and Online Safety")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Introduction to Programming")
    ).toBeInTheDocument();
  });

  it('should show "New Course" button linking to /teacher/courses/new', () => {
    mockedUseCourseDrafts.mockReturnValue({
      data: mockDraftListResponse,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CourseList />);

    const newCourseLink = screen.getByRole("link", { name: /new course/i });
    expect(newCourseLink).toBeInTheDocument();
    expect(newCourseLink).toHaveAttribute("href", "/teacher/courses/new");
  });

  it('should show "No courses yet" when data is empty', () => {
    mockedUseCourseDrafts.mockReturnValue({
      data: { data: [] },
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CourseList />);

    expect(screen.getByText("No courses yet")).toBeInTheDocument();
  });

  it("should show loading state while fetching", () => {
    mockedUseCourseDrafts.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });

    renderWithProviders(<CourseList />);

    const skeletons = document.querySelectorAll(
      '[data-testid="skeleton-row"], .animate-pulse, [class*="skeleton"]'
    );
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("should render correct status text for each status", () => {
    const allStatusDrafts: CourseDraft[] = [
      {
        id: 1,
        title: "Draft Course",
        status: "DRAFT",
        source_type: "pdf",
        created_at: "2026-03-11T10:00:00.000Z",
        updated_at: "2026-03-11T10:15:00.000Z",
      },
      {
        id: 2,
        title: "Review Course",
        status: "REVIEW",
        source_type: "pdf",
        created_at: "2026-03-11T10:00:00.000Z",
        updated_at: "2026-03-11T10:15:00.000Z",
      },
      {
        id: 3,
        title: "Images Course",
        status: "IMAGES_READY",
        source_type: "pdf",
        created_at: "2026-03-11T10:00:00.000Z",
        updated_at: "2026-03-11T10:15:00.000Z",
      },
      {
        id: 4,
        title: "Published Course",
        status: "PUBLISHED",
        source_type: "pdf",
        created_at: "2026-03-11T10:00:00.000Z",
        updated_at: "2026-03-11T10:15:00.000Z",
      },
    ];

    mockedUseCourseDrafts.mockReturnValue({
      data: { data: allStatusDrafts },
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CourseList />);

    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(screen.getByText("In Review")).toBeInTheDocument();
    expect(screen.getByText("Images Ready")).toBeInTheDocument();
    expect(screen.getByText("Published")).toBeInTheDocument();
  });
});
