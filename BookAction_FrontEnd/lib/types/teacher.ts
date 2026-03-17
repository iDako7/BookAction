export interface ModuleBreakdownItem {
  moduleId: number;
  title: string;
  completionRate: number;
  avgScore: number | null;
}

export interface ClassOverview {
  totalStudents: number;
  totalModules: number;
  avgCompletionRate: number;
  avgQuizScore: number;
  moduleBreakdown: ModuleBreakdownItem[];
}

export interface StudentListItem {
  id: number;
  username: string;
  email: string;
  createdAt: string;
  lastLogin: string | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface StudentListResponse {
  data: StudentListItem[];
  pagination: Pagination;
}

export interface ConceptBreakdownItem {
  conceptId: number;
  conceptTitle: string;
  completed: boolean;
  accuracy: number | null;
  timeSpent: number;
}

export interface StudentDetail {
  id: number;
  username: string;
  email: string;
  overallAccuracy: number | null;
  modulesCompleted: number;
  conceptBreakdown: ConceptBreakdownItem[];
}

export interface ModuleReport {
  completionRate: number;
  avgScore: number;
  avgTimeSpent: number;
}

// Course pipeline types
export type CourseDraftStatus = "DRAFT" | "REVIEW" | "IMAGES_READY" | "PUBLISHED";

export interface CourseDraft {
  id: number;
  title: string;
  status: CourseDraftStatus;
  source_type: string;
  created_at: string;
  updated_at: string;
}

export interface CourseDraftListResponse {
  data: CourseDraft[];
}

export interface CourseUploadResponse {
  draftId: number;
  title: string;
  sourceType: string;
  sourceFiles: {
    slides: { name: string; size: number };
  };
}

export interface CourseGenerateResponse {
  status: string;
}

export interface CoursePublishResponse {
  status: string;
  moduleId?: number;
}
