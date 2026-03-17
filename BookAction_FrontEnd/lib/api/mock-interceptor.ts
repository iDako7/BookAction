import {
  AxiosInstance,
  AxiosResponse,
  AxiosError,
  InternalAxiosRequestConfig,
} from "axios";

// Static imports of all 44 fixture JSON files
import loginStudent from "@/mock-data/auth/login-student.json";
import loginTeacher from "@/mock-data/auth/login-teacher.json";
import meStudent from "@/mock-data/auth/me-student.json";
import meTeacher from "@/mock-data/auth/me-teacher.json";
import authRefresh from "@/mock-data/auth/refresh.json";
import authLogout from "@/mock-data/auth/logout.json";

import modulesOverview from "@/mock-data/modules/overview.json";
import module1Theme from "@/mock-data/modules/1-theme.json";
import module2Theme from "@/mock-data/modules/2-theme.json";
import module1Reflection from "@/mock-data/modules/1-reflection.json";
import module2Reflection from "@/mock-data/modules/2-reflection.json";
import module1ReflectionSubmit from "@/mock-data/modules/1-reflection-submit.json";

import concept1Tutorial from "@/mock-data/concepts/1-tutorial.json";
import concept2Tutorial from "@/mock-data/concepts/2-tutorial.json";
import concept3Tutorial from "@/mock-data/concepts/3-tutorial.json";
import concept4Tutorial from "@/mock-data/concepts/4-tutorial.json";
import concept1Quiz from "@/mock-data/concepts/1-quiz.json";
import concept2Quiz from "@/mock-data/concepts/2-quiz.json";
import concept3Quiz from "@/mock-data/concepts/3-quiz.json";
import concept4Quiz from "@/mock-data/concepts/4-quiz.json";
import concept1Summary from "@/mock-data/concepts/1-summary.json";
import concept2Summary from "@/mock-data/concepts/2-summary.json";
import concept3Summary from "@/mock-data/concepts/3-summary.json";
import concept4Summary from "@/mock-data/concepts/4-summary.json";
import quiz1AnswerCorrect from "@/mock-data/concepts/quiz-1-answer-correct.json";
import quiz2AnswerCorrect from "@/mock-data/concepts/quiz-2-answer-correct.json";
import quiz3AnswerPartial from "@/mock-data/concepts/quiz-3-answer-partial.json";
import concept1Progress from "@/mock-data/concepts/1-progress.json";

import medalsMedals from "@/mock-data/medals/medals.json";

import learningStyleQuestions from "@/mock-data/learning-style/questions.json";
import learningStyleSubmit from "@/mock-data/learning-style/submit-response.json";
import learningStyleProfile from "@/mock-data/learning-style/profile.json";

import practiceGenerate from "@/mock-data/practice/generate-concept-1.json";

import teacherOverview from "@/mock-data/teacher/overview.json";
import teacherStudents from "@/mock-data/teacher/students.json";
import teacherStudent1 from "@/mock-data/teacher/student-1.json";
import teacherModule1Report from "@/mock-data/teacher/module-1-report.json";
import teacherModule2Report from "@/mock-data/teacher/module-2-report.json";

import coursesDrafts from "@/mock-data/courses/drafts.json";
import coursesUpload from "@/mock-data/courses/upload.json";
import coursesDraft1Generate from "@/mock-data/courses/draft-1-generate.json";
import coursesDraft1GenerateImages from "@/mock-data/courses/draft-1-generate-images.json";
import coursesDraft1Publish from "@/mock-data/courses/draft-1-publish.json";

/** Fixture key -> data. Keys match fixture filenames without .json extension. */
export const FIXTURES: Record<string, unknown> = {
  "auth/login-student": loginStudent,
  "auth/login-teacher": loginTeacher,
  "auth/me-student": meStudent,
  "auth/me-teacher": meTeacher,
  "auth/refresh": authRefresh,
  "auth/logout": authLogout,

  "modules/overview": modulesOverview,
  "modules/1-theme": module1Theme,
  "modules/2-theme": module2Theme,
  "modules/1-reflection": module1Reflection,
  "modules/2-reflection": module2Reflection,
  "modules/1-reflection-submit": module1ReflectionSubmit,

  "concepts/1-tutorial": concept1Tutorial,
  "concepts/2-tutorial": concept2Tutorial,
  "concepts/3-tutorial": concept3Tutorial,
  "concepts/4-tutorial": concept4Tutorial,
  "concepts/1-quiz": concept1Quiz,
  "concepts/2-quiz": concept2Quiz,
  "concepts/3-quiz": concept3Quiz,
  "concepts/4-quiz": concept4Quiz,
  "concepts/1-summary": concept1Summary,
  "concepts/2-summary": concept2Summary,
  "concepts/3-summary": concept3Summary,
  "concepts/4-summary": concept4Summary,
  "concepts/quiz-1-answer-correct": quiz1AnswerCorrect,
  "concepts/quiz-2-answer-correct": quiz2AnswerCorrect,
  "concepts/quiz-3-answer-partial": quiz3AnswerPartial,
  "concepts/1-progress": concept1Progress,

  "medals/medals": medalsMedals,

  "learning-style/questions": learningStyleQuestions,
  "learning-style/submit-response": learningStyleSubmit,
  "learning-style/profile": learningStyleProfile,

  "practice/generate-concept-1": practiceGenerate,

  "teacher/overview": teacherOverview,
  "teacher/students": teacherStudents,
  "teacher/student-1": teacherStudent1,
  "teacher/module-1-report": teacherModule1Report,
  "teacher/module-2-report": teacherModule2Report,

  "courses/drafts": coursesDrafts,
  "courses/upload": coursesUpload,
  "courses/draft-1-generate": coursesDraft1Generate,
  "courses/draft-1-generate-images": coursesDraft1GenerateImages,
  "courses/draft-1-publish": coursesDraft1Publish,
};

interface RoutePattern {
  method: string;
  pattern: string;
  template: string;
}

interface CompiledRoute {
  method: string;
  regex: RegExp;
  paramNames: string[];
  template: string;
}

const ROUTE_PATTERNS: RoutePattern[] = [
  // Auth
  { method: "post", pattern: "/auth/login", template: "auth/login-student" },
  {
    method: "post",
    pattern: "/auth/register",
    template: "auth/login-student",
  },
  { method: "get", pattern: "/auth/me", template: "auth/me-student" },
  { method: "post", pattern: "/auth/refresh", template: "auth/refresh" },
  { method: "post", pattern: "/auth/logout", template: "auth/logout" },

  // Modules
  {
    method: "get",
    pattern: "/modules/overview",
    template: "modules/overview",
  },
  {
    method: "get",
    pattern: "/modules/:id/theme",
    template: "modules/{id}-theme",
  },
  {
    method: "get",
    pattern: "/modules/:id/reflection",
    template: "modules/{id}-reflection",
  },
  {
    method: "post",
    pattern: "/modules/:id/reflection",
    template: "modules/{id}-reflection-submit",
  },

  // Concepts
  {
    method: "get",
    pattern: "/concepts/:id/tutorial",
    template: "concepts/{id}-tutorial",
  },
  {
    method: "get",
    pattern: "/concepts/:id/quiz",
    template: "concepts/{id}-quiz",
  },
  {
    method: "get",
    pattern: "/concepts/:id/summary",
    template: "concepts/{id}-summary",
  },
  {
    method: "post",
    pattern: "/concepts/:id/progress",
    template: "concepts/{id}-progress",
  },
  {
    method: "post",
    pattern: "/concepts/quiz/:id/answer",
    template: "concepts/quiz-{id}-answer",
  },

  // Medals
  { method: "get", pattern: "/medals", template: "medals/medals" },

  // Learning Style
  {
    method: "get",
    pattern: "/learning-style/questions",
    template: "learning-style/questions",
  },
  {
    method: "post",
    pattern: "/learning-style/submit",
    template: "learning-style/submit-response",
  },
  {
    method: "get",
    pattern: "/learning-style/profile",
    template: "learning-style/profile",
  },

  // Practice
  {
    method: "post",
    pattern: "/practice/generate",
    template: "practice/generate-concept-1",
  },

  // Teacher
  {
    method: "get",
    pattern: "/teacher/overview",
    template: "teacher/overview",
  },
  { method: "get", pattern: "/teacher/students", template: "teacher/students" },
  {
    method: "get",
    pattern: "/teacher/students/:id",
    template: "teacher/student-{id}",
  },
  {
    method: "get",
    pattern: "/teacher/modules/:id/report",
    template: "teacher/module-{id}-report",
  },

  // Courses
  { method: "get", pattern: "/courses/drafts", template: "courses/drafts" },
  { method: "get", pattern: "/courses/drafts/:id", template: "courses/drafts" },
  { method: "post", pattern: "/courses/upload", template: "courses/upload" },
  {
    method: "post",
    pattern: "/courses/:id/generate",
    template: "courses/draft-{id}-generate",
  },
  {
    method: "post",
    pattern: "/courses/:id/generate-images",
    template: "courses/draft-{id}-generate-images",
  },
  {
    method: "post",
    pattern: "/courses/:id/publish",
    template: "courses/draft-{id}-publish",
  },
  {
    method: "delete",
    pattern: "/courses/drafts/:id",
    template: "courses/drafts",
  },
];

/** Compile a URL pattern (e.g. "/modules/:id/theme") to a RegExp with capture groups. */
export function compilePattern(pattern: string): {
  regex: RegExp;
  paramNames: string[];
} {
  const paramNames: string[] = [];
  const regexStr = pattern.replace(/:(\w+)/g, (_, name) => {
    paramNames.push(name);
    return "(\\d+)";
  });
  return { regex: new RegExp(`^${regexStr}$`), paramNames };
}

const compiledRoutes: CompiledRoute[] = ROUTE_PATTERNS.map((r) => {
  const { regex, paramNames } = compilePattern(r.pattern);
  return { method: r.method, regex, paramNames, template: r.template };
});

/** Match a method + URL path against the route table. Returns template + captured params, or null. */
export function matchRoute(
  method: string,
  url: string,
): { template: string; params: Record<string, string> } | null {
  const m = method.toLowerCase();
  for (const route of compiledRoutes) {
    if (route.method !== m) continue;
    const match = url.match(route.regex);
    if (match) {
      const params: Record<string, string> = {};
      route.paramNames.forEach((name, i) => {
        params[name] = match[i + 1];
      });
      return { template: route.template, params };
    }
  }
  return null;
}

/** Resolve a fixture template + params to an actual fixture key. Uses prefix fallback for varying suffixes. */
export function resolveFixtureKey(
  template: string,
  params: Record<string, string>,
): string {
  const key = template.replace(
    /\{(\w+)\}/g,
    (_, name) => params[name] ?? name,
  );

  // Exact match
  if (key in FIXTURES) return key;

  // Prefix match (handles quiz answers with varying suffixes like -correct / -partial)
  const prefixMatch = Object.keys(FIXTURES).find((k) => k.startsWith(key));
  if (prefixMatch) return prefixMatch;

  throw new Error(
    `No fixture found for key "${key}" (template: "${template}", params: ${JSON.stringify(params)})`,
  );
}

/** Build a mock AxiosResponse from a request config. Throws AxiosError 404 for unmatched routes. */
export function getMockResponse(
  config: InternalAxiosRequestConfig,
): AxiosResponse {
  let url = config.url || "";

  // Strip baseURL prefix if Axios pre-resolved the URL
  const baseURL = config.baseURL || "";
  if (baseURL && url.startsWith(baseURL)) {
    url = url.slice(baseURL.length);
  }

  // Handle fully-qualified URLs
  if (url.startsWith("http")) {
    try {
      const parsed = new URL(url);
      url = parsed.pathname.replace(/^\/api/, "");
    } catch {
      // Not a valid URL — continue with what we have
    }
  }

  // Ensure leading slash
  if (!url.startsWith("/")) url = "/" + url;

  const method = (config.method || "get").toLowerCase();
  const matched = matchRoute(method, url);

  if (!matched) {
    console.warn(
      `[mock-interceptor] No mock route for ${method.toUpperCase()} ${url}`,
    );
    throw new AxiosError(
      `No mock data for ${method.toUpperCase()} ${url}`,
      "ERR_MOCK_NOT_FOUND",
      config,
      null,
      {
        status: 404,
        statusText: "Not Found",
        headers: {},
        config,
        data: { error: `No mock data for ${method.toUpperCase()} ${url}` },
      } as AxiosResponse,
    );
  }

  const fixtureKey = resolveFixtureKey(matched.template, matched.params);
  const data = structuredClone(FIXTURES[fixtureKey]);

  return {
    data,
    status: 200,
    statusText: "OK",
    headers: { "content-type": "application/json" },
    config,
  };
}

/** Register the mock interceptor on an Axios instance. No-ops if NEXT_PUBLIC_USE_MOCK_DATA !== "true". */
export function setupMockInterceptor(instance: AxiosInstance): void {
  if (process.env.NEXT_PUBLIC_USE_MOCK_DATA !== "true") return;

  console.log("[mock-interceptor] Mock data mode enabled");

  instance.interceptors.request.use((config) => {
    config.adapter = async (cfg) =>
      getMockResponse(cfg as InternalAxiosRequestConfig);
    return config;
  });
}
