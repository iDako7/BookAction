import axios, { AxiosRequestConfig } from "axios";
import { setupMockInterceptor } from "./mock-interceptor";
import type {
  ModulesOverviewResponse,
  ModuleTheme,
  ConceptTutorial,
  ConceptQuizResponse,
  QuizSubmission,
  QuizSubmissionResponse,
  ConceptSummary,
  ModuleReflection,
  ReflectionSubmission,
  ReflectionSubmissionResponse,
  ProgressUpdate,
  ProgressResponse,
  LoginRequest,
  RegisterRequest,
  AuthResponse,
  ApiResponse,
  AuthPayload,
  User,
  MedalSummary,
  AIPracticeRequest,
  AIPracticeResponse,
} from "@/lib/types/api";
import type { ClassOverview, StudentListResponse, StudentDetail, ModuleReport, CourseDraftListResponse, CourseDraft, CourseUploadResponse, CourseGenerateResponse, CoursePublishResponse } from "@/lib/types/teacher";
import { useAuthStore } from "@/lib/state/authStore";
import { useProgressStore } from "@/lib/state/progressStore";

const resolveApiBaseUrl = () => {
  const envBaseUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envBaseUrl) {
    return envBaseUrl;
  }

  if (typeof window !== "undefined") {
    return "/api";
  }

  throw new Error("NEXT_PUBLIC_API_URL is not configured");
};

// Queue to store requests while refreshing token
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });

  failedQueue = [];
};

// Axios instance for API calls
const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    "Content-Type": "application/json",
  },
});

// Add a request interceptor to attach the token
apiClient.interceptors.request.use(
  (config) => {
    // Keep baseURL in sync with env for SSR, browser, and tests
    config.baseURL = resolveApiBaseUrl();

    // Only access localStorage on the client side
    if (typeof window !== "undefined") {
      const token = useAuthStore.getState().token;
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Add a response interceptor to handle token refresh
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config as AxiosRequestConfig & {
      _retry?: boolean;
    };

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise<string>(function (resolve, reject) {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            if (originalRequest.headers) {
              originalRequest.headers["Authorization"] = "Bearer " + token;
            }
            return apiClient(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Call refresh endpoint
        const response = await axios.post(
          `${resolveApiBaseUrl()}/auth/refresh`,
          {},
          { withCredentials: true }
        );

        const { newAccessToken } = response.data.data;

        // Update store
        const { user } = useAuthStore.getState();
        if (user) {
          useAuthStore.getState().login(user, newAccessToken);
        }

        // Update header for future requests
        apiClient.defaults.headers.common["Authorization"] =
          "Bearer " + newAccessToken;

        // Update header for this request
        if (originalRequest.headers) {
          originalRequest.headers["Authorization"] = "Bearer " + newAccessToken;
        }

        processQueue(null, newAccessToken);
        return apiClient(originalRequest);
      } catch (err) {
        processQueue(err, null);

        // Logout and redirect
        useAuthStore.getState().logout();
        useProgressStore.getState().reset();
        if (typeof window !== "undefined") {
          window.location.href = "/login";
        }
        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

setupMockInterceptor(apiClient);

/**
 * API Client
 */
export const api = {
  // Modules
  getModulesOverview: async (): Promise<ModulesOverviewResponse> => {
    const response = await apiClient.get<ModulesOverviewResponse>(
      "/modules/overview"
    );
    return response.data;
  },

  getModuleTheme: async (moduleId: number): Promise<ModuleTheme> => {
    const response = await apiClient.get<ModuleTheme>(
      `/modules/${moduleId}/theme`
    );
    return response.data;
  },

  getModuleReflection: async (moduleId: number): Promise<ModuleReflection> => {
    const response = await apiClient.get<ModuleReflection>(
      `/modules/${moduleId}/reflection`
    );
    return response.data;
  },

  submitModuleReflection: async (
    moduleId: number,
    submission: ReflectionSubmission
  ): Promise<ReflectionSubmissionResponse> => {
    const response = await apiClient.post<ReflectionSubmissionResponse>(
      `/modules/${moduleId}/reflection`,
      submission
    );
    return response.data;
  },

  // Concepts
  getConceptTutorial: async (conceptId: number): Promise<ConceptTutorial> => {
    const response = await apiClient.get<ConceptTutorial>(
      `/concepts/${conceptId}/tutorial`
    );
    return response.data;
  },

  getConceptQuiz: async (conceptId: number): Promise<ConceptQuizResponse> => {
    const response = await apiClient.get<ConceptQuizResponse>(
      `/concepts/${conceptId}/quiz`
    );
    return response.data;
  },

  getConceptSummary: async (conceptId: number): Promise<ConceptSummary> => {
    const response = await apiClient.get<ConceptSummary>(
      `/concepts/${conceptId}/summary`
    );
    return response.data;
  },

  updateConceptProgress: async (
    conceptId: number,
    update: ProgressUpdate
  ): Promise<ProgressResponse> => {
    const response = await apiClient.post<ProgressResponse>(
      `/concepts/${conceptId}/progress`,
      update
    );
    return response.data;
  },

  // Quiz
  submitQuizAnswer: async (
    quizId: number,
    submission: QuizSubmission
  ): Promise<QuizSubmissionResponse> => {
    const response = await apiClient.post<QuizSubmissionResponse>(
      `/concepts/quiz/${quizId}/answer`,
      submission
    );
    return response.data;
  },

  // Auth
  login: async (data: LoginRequest): Promise<AuthResponse> => {
    const response = await apiClient.post<ApiResponse<AuthPayload>>(
      "/auth/login",
      {
        emailOrUsername: data.emailOrUsername,
        password: data.password,
      }
    );
    return {
      user: response.data.data.user,
      token: response.data.data.accessToken,
    };
  },

  register: async (data: RegisterRequest): Promise<AuthResponse> => {
    const response = await apiClient.post<ApiResponse<AuthPayload>>(
      "/auth/register",
      data
    );
    return {
      user: response.data.data.user,
      token: response.data.data.accessToken,
    };
  },

  logout: async (): Promise<void> => {
    await apiClient.post("/auth/logout");
  },

  getMe: async (): Promise<User> => {
    const response = await apiClient.get<ApiResponse<{ user: User }>>(
      "/auth/me"
    );
    return response.data.data.user;
  },

  // AI Practice
  generateAIPractice: async (
    request: AIPracticeRequest
  ): Promise<AIPracticeResponse> => {
    const response = await apiClient.post<AIPracticeResponse>(
      "/practice/generate",
      request
    );
    return response.data;
  },

  // Teacher
  getClassOverview: async (): Promise<ClassOverview> => {
    const response = await apiClient.get<ClassOverview>(
      "/teacher/overview"
    );
    return response.data;
  },

  getStudents: async (params?: Record<string, string | number>): Promise<StudentListResponse> => {
    const response = await apiClient.get<StudentListResponse>("/teacher/students", { params });
    return response.data;
  },

  getStudent: async (id: number): Promise<StudentDetail> => {
    const response = await apiClient.get<StudentDetail>(`/teacher/students/${id}`);
    return response.data;
  },

  getModuleReport: async (moduleId: number): Promise<ModuleReport> => {
    const response = await apiClient.get<ModuleReport>(`/teacher/modules/${moduleId}/report`);
    return response.data;
  },

  exportReport: async (): Promise<Blob> => {
    const response = await apiClient.get("/teacher/reports/export", {
      responseType: "blob",
    });
    return response.data;
  },

  // Course Pipeline
  getCourseDrafts: async (): Promise<CourseDraftListResponse> => {
    const response = await apiClient.get<CourseDraftListResponse>("/courses/drafts");
    return response.data;
  },

  getCourseDraft: async (draftId: number): Promise<CourseDraft> => {
    const response = await apiClient.get<CourseDraft>(`/courses/drafts/${draftId}`);
    return response.data;
  },

  uploadCourse: async (formData: FormData): Promise<CourseUploadResponse> => {
    const response = await apiClient.post<CourseUploadResponse>("/courses/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
  },

  generateCourse: async (draftId: number): Promise<CourseGenerateResponse> => {
    const response = await apiClient.post<CourseGenerateResponse>(`/courses/${draftId}/generate`);
    return response.data;
  },

  publishCourse: async (draftId: number): Promise<CoursePublishResponse> => {
    const response = await apiClient.post<CoursePublishResponse>(`/courses/${draftId}/publish`);
    return response.data;
  },

  generateImages: async (draftId: number): Promise<CourseGenerateResponse> => {
    const response = await apiClient.post<CourseGenerateResponse>(`/courses/${draftId}/generate-images`);
    return response.data;
  },

  deleteDraft: async (draftId: number): Promise<void> => {
    await apiClient.delete(`/courses/drafts/${draftId}`);
  },

  // Medals
  getMedals: async (): Promise<MedalSummary> => {
    const response = await apiClient.get<MedalSummary>("/medals");
    return response.data;
  },
};

export default api;
