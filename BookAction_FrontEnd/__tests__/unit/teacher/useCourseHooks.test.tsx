import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import {
  useCourseDrafts,
  useCourseDraft,
  useUploadCourse,
  useGenerateCourse,
  usePublishCourse,
  teacherQueryKeys,
} from "@/lib/hooks/useTeacherApi";
import api from "@/lib/api/client";
import type {
  CourseDraftListResponse,
  CourseDraft,
  CourseUploadResponse,
  CourseGenerateResponse,
} from "@/lib/types/teacher";

vi.mock("@/lib/api/client", () => ({
  default: {
    getCourseDrafts: vi.fn(),
    getCourseDraft: vi.fn(),
    uploadCourse: vi.fn(),
    generateCourse: vi.fn(),
    publishCourse: vi.fn(),
  },
}));

const mockedApi = api as unknown as {
  getCourseDrafts: ReturnType<typeof vi.fn>;
  getCourseDraft: ReturnType<typeof vi.fn>;
  uploadCourse: ReturnType<typeof vi.fn>;
  generateCourse: ReturnType<typeof vi.fn>;
  publishCourse: ReturnType<typeof vi.fn>;
};

const mockDraft: CourseDraft = {
  id: 1,
  title: "Digital Citizenship and Online Safety",
  status: "REVIEW",
  source_type: "pdf",
  created_at: "2026-03-11T10:00:00.000Z",
  updated_at: "2026-03-11T10:15:00.000Z",
};

const mockDraftListResponse: CourseDraftListResponse = {
  data: [mockDraft],
};

const mockUploadResponse: CourseUploadResponse = {
  draftId: 2,
  title: "New Course Upload",
  sourceType: "pdf",
  sourceFiles: {
    slides: { name: "slides.pdf", size: 2048000 },
  },
};

const mockGenerateResponse: CourseGenerateResponse = {
  status: "REVIEW",
};

function CourseDraftsDisplay() {
  const { data, isLoading } = useCourseDrafts();
  if (isLoading) return <div>loading</div>;
  if (!data) return <div>no data</div>;
  return (
    <div>
      {data.data.map((d) => (
        <div key={d.id} data-testid="draft-item">
          {d.title} status:{d.status}
        </div>
      ))}
    </div>
  );
}

function CourseDraftDisplay() {
  const { data, isLoading } = useCourseDraft(1);
  if (isLoading) return <div>loading</div>;
  if (!data) return <div>no data</div>;
  return (
    <div>
      <div data-testid="draft-title">{data.title}</div>
      <div data-testid="draft-status">{data.status}</div>
    </div>
  );
}

function UploadDisplay() {
  const { mutate, data, isSuccess } = useUploadCourse();
  return (
    <div>
      <button onClick={() => mutate(new FormData())}>upload</button>
      {isSuccess && data && (
        <div data-testid="upload-result">{data.title}</div>
      )}
    </div>
  );
}

function GenerateDisplay() {
  const { mutate, data, isSuccess } = useGenerateCourse();
  return (
    <div>
      <button onClick={() => mutate(1)}>generate</button>
      {isSuccess && data && (
        <div data-testid="generate-result">{data.status}</div>
      )}
    </div>
  );
}

function PublishDisplay() {
  const { mutate, data, isSuccess } = usePublishCourse();
  return (
    <div>
      <button onClick={() => mutate(1)}>publish</button>
      {isSuccess && data && (
        <div data-testid="publish-result">{data.status}</div>
      )}
    </div>
  );
}

describe("useCourseHooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should expose course drafts query key", () => {
    expect(teacherQueryKeys.courseDrafts).toEqual([
      "teacher",
      "courseDrafts",
    ]);
  });

  it("should return course drafts from api.getCourseDrafts()", async () => {
    mockedApi.getCourseDrafts.mockResolvedValue(mockDraftListResponse);

    renderWithProviders(<CourseDraftsDisplay />);

    await screen.findByTestId("draft-item");

    expect(screen.getByTestId("draft-item")).toHaveTextContent(
      "Digital Citizenship and Online Safety"
    );
    expect(screen.getByTestId("draft-item")).toHaveTextContent("status:REVIEW");
  });

  it("should return single draft from api.getCourseDraft()", async () => {
    mockedApi.getCourseDraft.mockResolvedValue(mockDraft);

    renderWithProviders(<CourseDraftDisplay />);

    await screen.findByTestId("draft-title");

    expect(screen.getByTestId("draft-title")).toHaveTextContent(
      "Digital Citizenship and Online Safety"
    );
    expect(screen.getByTestId("draft-status")).toHaveTextContent("REVIEW");
  });

  it("should handle upload mutation via useUploadCourse()", async () => {
    mockedApi.uploadCourse.mockResolvedValue(mockUploadResponse);

    renderWithProviders(<UploadDisplay />);

    const button = screen.getByText("upload");
    button.click();

    await screen.findByTestId("upload-result");

    expect(screen.getByTestId("upload-result")).toHaveTextContent(
      "New Course Upload"
    );
    expect(mockedApi.uploadCourse).toHaveBeenCalledTimes(1);
  });

  it("should handle generate mutation via useGenerateCourse()", async () => {
    mockedApi.generateCourse.mockResolvedValue(mockGenerateResponse);

    renderWithProviders(<GenerateDisplay />);

    const button = screen.getByText("generate");
    button.click();

    await screen.findByTestId("generate-result");

    expect(screen.getByTestId("generate-result")).toHaveTextContent("REVIEW");
    expect(mockedApi.generateCourse).toHaveBeenCalledWith(1);
  });

  it("should handle publish mutation via usePublishCourse()", async () => {
    mockedApi.publishCourse.mockResolvedValue({
      status: "PUBLISHED",
      moduleId: 3,
    });

    renderWithProviders(<PublishDisplay />);

    const button = screen.getByText("publish");
    button.click();

    await screen.findByTestId("publish-result");

    expect(screen.getByTestId("publish-result")).toHaveTextContent("PUBLISHED");
    expect(mockedApi.publishCourse).toHaveBeenCalledWith(1);
  });
});
