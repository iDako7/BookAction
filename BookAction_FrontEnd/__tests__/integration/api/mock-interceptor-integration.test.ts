import { describe, it, expect, vi } from "vitest";
import axios from "axios";

// Force mock data mode before any module loads
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_USE_MOCK_DATA = "true";
});

import { api } from "@/lib/api/client";
import { setupMockInterceptor } from "@/lib/api/mock-interceptor";
import modulesOverviewFixture from "@/mock-data/modules/overview.json";
import module1ThemeFixture from "@/mock-data/modules/1-theme.json";
import medalsFixture from "@/mock-data/medals/medals.json";
import concept1QuizFixture from "@/mock-data/concepts/1-quiz.json";

describe("mock interceptor integration", () => {
  it("api.getModulesOverview() returns data matching fixture", async () => {
    const result = await api.getModulesOverview();
    expect(result).toEqual(modulesOverviewFixture);
  });

  it("api.getModuleTheme(1) returns data matching fixture", async () => {
    const result = await api.getModuleTheme(1);
    expect(result).toEqual(module1ThemeFixture);
  });

  it("api.login() returns transformed { user, token } shape", async () => {
    const result = await api.login({
      emailOrUsername: "demo_student",
      password: "password123",
    });

    expect(result).toHaveProperty("user");
    expect(result).toHaveProperty("token");
    expect(result.user.email).toBe("student@example.com");
    expect(result.user.username).toBe("demo_student");
    expect(result.token).toMatch(/^eyJ/);
  });

  it("api.getMedals() returns data matching fixture", async () => {
    const result = await api.getMedals();
    expect(result).toEqual(medalsFixture);
  });

  it("api.getConceptQuiz(1) returns data matching fixture", async () => {
    const result = await api.getConceptQuiz(1);
    expect(result).toEqual(concept1QuizFixture);
  });

  describe("when env var is not 'true'", () => {
    it("setupMockInterceptor no-ops", () => {
      const original = process.env.NEXT_PUBLIC_USE_MOCK_DATA;
      process.env.NEXT_PUBLIC_USE_MOCK_DATA = "false";

      const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      const instance = axios.create();
      setupMockInterceptor(instance);

      expect(logSpy).not.toHaveBeenCalledWith(
        "[mock-interceptor] Mock data mode enabled",
      );

      logSpy.mockRestore();
      process.env.NEXT_PUBLIC_USE_MOCK_DATA = original;
    });
  });
});
