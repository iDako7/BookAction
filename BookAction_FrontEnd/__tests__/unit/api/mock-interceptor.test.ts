import { describe, it, expect, vi } from "vitest";
import { AxiosError, InternalAxiosRequestConfig } from "axios";
import {
  compilePattern,
  matchRoute,
  resolveFixtureKey,
  getMockResponse,
  FIXTURES,
} from "@/lib/api/mock-interceptor";

describe("mock-interceptor", () => {
  describe("FIXTURES", () => {
    it("contains all 43 fixture entries", () => {
      expect(Object.keys(FIXTURES).length).toBe(43);
    });
  });

  describe("compilePattern", () => {
    it("converts :param to regex with \\d+ capture group", () => {
      const { regex, paramNames } = compilePattern("/modules/:id/theme");
      expect(paramNames).toEqual(["id"]);
      expect(regex.test("/modules/1/theme")).toBe(true);
      expect(regex.test("/modules/42/theme")).toBe(true);
      expect(regex.test("/modules/abc/theme")).toBe(false);
      expect(regex.test("/modules//theme")).toBe(false);
    });

    it("handles multiple params", () => {
      const { regex, paramNames } = compilePattern(
        "/courses/:courseId/section/:sectionId",
      );
      expect(paramNames).toEqual(["courseId", "sectionId"]);
      const match = "/courses/5/section/12".match(regex);
      expect(match).not.toBeNull();
      expect(match![1]).toBe("5");
      expect(match![2]).toBe("12");
    });

    it("handles patterns with no params", () => {
      const { regex, paramNames } = compilePattern("/modules/overview");
      expect(paramNames).toEqual([]);
      expect(regex.test("/modules/overview")).toBe(true);
      expect(regex.test("/modules/overviewX")).toBe(false);
    });
  });

  describe("matchRoute", () => {
    it("matches GET /modules/overview", () => {
      const result = matchRoute("get", "/modules/overview");
      expect(result).not.toBeNull();
      expect(result!.template).toBe("modules/overview");
      expect(result!.params).toEqual({});
    });

    it("matches GET /modules/1/theme with params", () => {
      const result = matchRoute("get", "/modules/1/theme");
      expect(result).not.toBeNull();
      expect(result!.template).toBe("modules/{id}-theme");
      expect(result!.params).toEqual({ id: "1" });
    });

    it("matches POST /auth/login", () => {
      const result = matchRoute("post", "/auth/login");
      expect(result).not.toBeNull();
      expect(result!.template).toBe("auth/login-student");
    });

    it("returns null for unknown routes", () => {
      expect(matchRoute("get", "/unknown")).toBeNull();
    });

    it("returns null for wrong method", () => {
      expect(matchRoute("delete", "/modules/overview")).toBeNull();
    });

    it("matches GET /concepts/3/quiz (parameterized)", () => {
      const result = matchRoute("get", "/concepts/3/quiz");
      expect(result).not.toBeNull();
      expect(result!.template).toBe("concepts/{id}-quiz");
      expect(result!.params).toEqual({ id: "3" });
    });

    it("matches POST /concepts/quiz/2/answer", () => {
      const result = matchRoute("post", "/concepts/quiz/2/answer");
      expect(result).not.toBeNull();
      expect(result!.template).toBe("concepts/quiz-{id}-answer");
      expect(result!.params).toEqual({ id: "2" });
    });

    it("matches GET /teacher/students/1", () => {
      const result = matchRoute("get", "/teacher/students/1");
      expect(result).not.toBeNull();
      expect(result!.template).toBe("teacher/student-{id}");
      expect(result!.params).toEqual({ id: "1" });
    });

    it("matches POST /courses/1/generate", () => {
      const result = matchRoute("post", "/courses/1/generate");
      expect(result).not.toBeNull();
      expect(result!.template).toBe("courses/draft-{id}-generate");
      expect(result!.params).toEqual({ id: "1" });
    });

    it("is case-insensitive on method", () => {
      expect(matchRoute("GET", "/modules/overview")).not.toBeNull();
      expect(matchRoute("Post", "/auth/login")).not.toBeNull();
    });
  });

  describe("resolveFixtureKey", () => {
    it("resolves template without params", () => {
      expect(resolveFixtureKey("modules/overview", {})).toBe(
        "modules/overview",
      );
    });

    it("resolves template with params (exact match)", () => {
      expect(resolveFixtureKey("modules/{id}-theme", { id: "1" })).toBe(
        "modules/1-theme",
      );
    });

    it("resolves concepts/3-quiz", () => {
      expect(resolveFixtureKey("concepts/{id}-quiz", { id: "3" })).toBe(
        "concepts/3-quiz",
      );
    });

    it("resolves quiz answer via prefix match", () => {
      expect(
        resolveFixtureKey("concepts/quiz-{id}-answer", { id: "2" }),
      ).toBe("concepts/quiz-2-answer-correct");
    });

    it("resolves quiz-3 answer to partial variant via prefix", () => {
      expect(
        resolveFixtureKey("concepts/quiz-{id}-answer", { id: "3" }),
      ).toBe("concepts/quiz-3-answer-partial");
    });

    it("resolves teacher/student-1", () => {
      expect(resolveFixtureKey("teacher/student-{id}", { id: "1" })).toBe(
        "teacher/student-1",
      );
    });

    it("resolves courses/draft-1-generate", () => {
      expect(
        resolveFixtureKey("courses/draft-{id}-generate", { id: "1" }),
      ).toBe("courses/draft-1-generate");
    });

    it("throws descriptive error for missing fixture", () => {
      expect(() =>
        resolveFixtureKey("nonexistent/{id}-data", { id: "99" }),
      ).toThrow(/No fixture found for key "nonexistent\/99-data"/);
    });
  });

  describe("getMockResponse", () => {
    it("returns well-shaped AxiosResponse for matched route", () => {
      const config = {
        url: "/modules/overview",
        method: "get",
        headers: {},
      } as InternalAxiosRequestConfig;

      const response = getMockResponse(config);

      expect(response.status).toBe(200);
      expect(response.statusText).toBe("OK");
      expect(response.headers).toEqual({
        "content-type": "application/json",
      });
      expect(response.data).toHaveProperty("modules");
      expect(response.config).toBe(config);
    });

    it("returns correct fixture data for parameterized route", () => {
      const config = {
        url: "/modules/1/theme",
        method: "get",
        headers: {},
      } as InternalAxiosRequestConfig;

      const response = getMockResponse(config);
      expect(response.data).toHaveProperty("title", "Late-Night Texting");
    });

    it("throws AxiosError with 404 for unmatched route", () => {
      const config = {
        url: "/nonexistent/route",
        method: "get",
        headers: {},
      } as InternalAxiosRequestConfig;

      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      expect(() => getMockResponse(config)).toThrow(AxiosError);
      try {
        getMockResponse(config);
      } catch (err) {
        const axiosErr = err as AxiosError;
        expect(axiosErr.code).toBe("ERR_MOCK_NOT_FOUND");
        expect(axiosErr.response?.status).toBe(404);
      }

      warnSpy.mockRestore();
    });

    it("returns cloned data (no cross-mutation)", () => {
      const config = {
        url: "/medals",
        method: "get",
        headers: {},
      } as InternalAxiosRequestConfig;

      const r1 = getMockResponse(config);
      const r2 = getMockResponse(config);

      expect(r1.data).toEqual(r2.data);
      expect(r1.data).not.toBe(r2.data);
    });

    it("strips baseURL prefix when URL is pre-resolved", () => {
      const config = {
        url: "http://localhost:3000/api/modules/overview",
        baseURL: "http://localhost:3000/api",
        method: "get",
        headers: {},
      } as InternalAxiosRequestConfig;

      const response = getMockResponse(config);
      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty("modules");
    });
  });
});
