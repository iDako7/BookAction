import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";

// Force mock data OFF — we want to spy on actual URLs, not hit mock interceptor
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_USE_MOCK_DATA = "false";
});

// We'll spy on the axios instance to capture the URLs being called
const mockGet = vi.fn().mockResolvedValue({ data: {} });
const mockPost = vi.fn().mockResolvedValue({ data: {} });
const mockDelete = vi.fn().mockResolvedValue({ data: {} });

vi.mock("axios", async (importOriginal) => {
  const actual = await importOriginal<typeof import("axios")>();
  return {
    ...actual,
    default: {
      ...actual.default,
      create: () => ({
        get: mockGet,
        post: mockPost,
        delete: mockDelete,
        interceptors: {
          request: { use: vi.fn() },
          response: { use: vi.fn() },
        },
        defaults: { headers: { common: {} } },
      }),
    },
  };
});

// Import after mocking
const { api } = await import("@/lib/api/client");

describe("teacher API endpoint URLs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getClassOverview() calls /teacher/overview", async () => {
    await api.getClassOverview();
    expect(mockGet).toHaveBeenCalledWith("/teacher/overview");
  });

  it("getCourseDrafts() calls /courses/drafts", async () => {
    await api.getCourseDrafts();
    expect(mockGet).toHaveBeenCalledWith("/courses/drafts");
  });

  it("getCourseDraft(1) calls /courses/drafts/1", async () => {
    await api.getCourseDraft(1);
    expect(mockGet).toHaveBeenCalledWith("/courses/drafts/1");
  });

  it("uploadCourse() calls /courses/upload", async () => {
    const formData = new FormData();
    await api.uploadCourse(formData);
    expect(mockPost).toHaveBeenCalledWith("/courses/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  });

  it("generateCourse(1) calls /courses/1/generate", async () => {
    await api.generateCourse(1);
    expect(mockPost).toHaveBeenCalledWith("/courses/1/generate");
  });

  it("publishCourse(1) calls /courses/1/publish", async () => {
    await api.publishCourse(1);
    expect(mockPost).toHaveBeenCalledWith("/courses/1/publish");
  });

  it("generateImages(1) calls /courses/1/generate-images", async () => {
    await api.generateImages(1);
    expect(mockPost).toHaveBeenCalledWith("/courses/1/generate-images");
  });

  it("deleteDraft(1) calls /courses/drafts/1", async () => {
    await api.deleteDraft(1);
    expect(mockDelete).toHaveBeenCalledWith("/courses/drafts/1");
  });
});
