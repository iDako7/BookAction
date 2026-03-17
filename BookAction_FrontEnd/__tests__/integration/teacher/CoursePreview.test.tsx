import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import CoursePreview from "@/components/teacher/CoursePreview";
import type { CourseDraft } from "@/lib/types/teacher";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/teacher/courses/1",
}));

const mockGenerateMutate = vi.fn();
const mockGenerateImagesMutate = vi.fn();
const mockPublishMutate = vi.fn();
const mockDeleteMutate = vi.fn();

vi.mock("@/lib/hooks/useTeacherApi", () => ({
  useCourseDraft: vi.fn(),
  useGenerateCourse: vi.fn(() => ({
    mutate: mockGenerateMutate,
    isPending: false,
  })),
  useGenerateImages: vi.fn(() => ({
    mutate: mockGenerateImagesMutate,
    isPending: false,
  })),
  usePublishCourse: vi.fn(() => ({
    mutate: mockPublishMutate,
    isPending: false,
  })),
  useDeleteDraft: vi.fn(() => ({
    mutate: mockDeleteMutate,
    isPending: false,
  })),
}));

import { useCourseDraft } from "@/lib/hooks/useTeacherApi";

const mockedUseCourseDraft = useCourseDraft as unknown as ReturnType<
  typeof vi.fn
>;

const makeDraft = (overrides: Partial<CourseDraft> = {}): CourseDraft => ({
  id: 1,
  title: "Digital Citizenship and Online Safety",
  status: "DRAFT",
  source_type: "pdf",
  created_at: "2026-03-11T10:00:00.000Z",
  updated_at: "2026-03-11T10:15:00.000Z",
  ...overrides,
});

describe("CoursePreview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should render draft title and status badge", () => {
    mockedUseCourseDraft.mockReturnValue({
      data: makeDraft({ status: "REVIEW" }),
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CoursePreview draftId={1} />);

    expect(
      screen.getByText("Digital Citizenship and Online Safety")
    ).toBeInTheDocument();
    expect(screen.getByText("In Review")).toBeInTheDocument();
  });

  it('should show "Generate Content" button when status is DRAFT', () => {
    mockedUseCourseDraft.mockReturnValue({
      data: makeDraft({ status: "DRAFT" }),
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CoursePreview draftId={1} />);

    expect(
      screen.getByRole("button", { name: /generate content/i })
    ).toBeInTheDocument();
  });

  it('should show "Generate Images" button when status is REVIEW', () => {
    mockedUseCourseDraft.mockReturnValue({
      data: makeDraft({ status: "REVIEW" }),
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CoursePreview draftId={1} />);

    expect(
      screen.getByRole("button", { name: /generate images/i })
    ).toBeInTheDocument();
  });

  it('should show "Publish" button when status is IMAGES_READY', () => {
    mockedUseCourseDraft.mockReturnValue({
      data: makeDraft({ status: "IMAGES_READY" }),
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CoursePreview draftId={1} />);

    expect(
      screen.getByRole("button", { name: /publish/i })
    ).toBeInTheDocument();
  });

  it("should show delete button", () => {
    mockedUseCourseDraft.mockReturnValue({
      data: makeDraft({ status: "DRAFT" }),
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<CoursePreview draftId={1} />);

    expect(
      screen.getByRole("button", { name: /delete/i })
    ).toBeInTheDocument();
  });

  it("should show loading state while fetching", () => {
    mockedUseCourseDraft.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });

    renderWithProviders(<CoursePreview draftId={1} />);

    const skeletons = document.querySelectorAll(
      '[data-testid="skeleton-row"], .animate-pulse, [class*="skeleton"]'
    );
    expect(skeletons.length).toBeGreaterThan(0);
  });
});
