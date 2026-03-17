import { describe, it, expect, vi } from "vitest";

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_USE_MOCK_DATA = "true";
});

import { matchRoute } from "@/lib/api/mock-interceptor";

describe("mock interceptor route table matches corrected URLs", () => {
  it("GET /teacher/overview matches teacher overview", () => {
    const result = matchRoute("get", "/teacher/overview");
    expect(result).not.toBeNull();
    expect(result!.template).toBe("teacher/overview");
  });

  it("GET /courses/drafts matches course drafts", () => {
    const result = matchRoute("get", "/courses/drafts");
    expect(result).not.toBeNull();
    expect(result!.template).toBe("courses/drafts");
  });

  it("POST /courses/upload matches course upload", () => {
    const result = matchRoute("post", "/courses/upload");
    expect(result).not.toBeNull();
    expect(result!.template).toBe("courses/upload");
  });

  it("POST /courses/1/generate matches course generate", () => {
    const result = matchRoute("post", "/courses/1/generate");
    expect(result).not.toBeNull();
    expect(result!.template).toBe("courses/draft-{id}-generate");
  });

  it("POST /courses/1/publish matches course publish", () => {
    const result = matchRoute("post", "/courses/1/publish");
    expect(result).not.toBeNull();
    expect(result!.template).toBe("courses/draft-{id}-publish");
  });

  it("POST /courses/1/generate-images matches course generate-images", () => {
    const result = matchRoute("post", "/courses/1/generate-images");
    expect(result).not.toBeNull();
    expect(result!.template).toBe("courses/draft-{id}-generate-images");
  });

  it("DELETE /courses/drafts/1 matches draft delete", () => {
    const result = matchRoute("delete", "/courses/drafts/1");
    expect(result).not.toBeNull();
    expect(result!.template).toBe("courses/drafts");
  });

  it("GET /courses/drafts/1 matches single draft", () => {
    const result = matchRoute("get", "/courses/drafts/1");
    expect(result).not.toBeNull();
  });

  // Verify old URLs no longer match
  it("GET /teacher/class-overview does NOT match", () => {
    const result = matchRoute("get", "/teacher/class-overview");
    expect(result).toBeNull();
  });

  it("GET /teacher/courses/drafts does NOT match", () => {
    const result = matchRoute("get", "/teacher/courses/drafts");
    expect(result).toBeNull();
  });
});
