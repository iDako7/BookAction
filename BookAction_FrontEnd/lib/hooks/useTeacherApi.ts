import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api/client";

export const teacherQueryKeys = {
  classOverview: ["teacher", "classOverview"] as const,
  students: ["teacher", "students"] as const,
  studentDetail: (id: number) => ["teacher", "students", id] as const,
  moduleReport: (moduleId: number) => ["teacher", "moduleReport", moduleId] as const,
  courseDrafts: ["teacher", "courseDrafts"] as const,
  courseDraft: (id: number) => ["teacher", "courseDraft", id] as const,
};

export function useClassOverview() {
  return useQuery({
    queryKey: teacherQueryKeys.classOverview,
    queryFn: () => api.getClassOverview(),
  });
}

export function useStudentList(params?: Record<string, string | number>) {
  return useQuery({
    queryKey: [...teacherQueryKeys.students, params],
    queryFn: () => api.getStudents(params),
  });
}

export function useStudentDetail(id: number) {
  return useQuery({
    queryKey: teacherQueryKeys.studentDetail(id),
    queryFn: () => api.getStudent(id),
  });
}

export function useModuleReport(moduleId: number) {
  return useQuery({
    queryKey: teacherQueryKeys.moduleReport(moduleId),
    queryFn: () => api.getModuleReport(moduleId),
  });
}

export function useExportReport() {
  return useMutation({
    mutationFn: () => api.exportReport(),
  });
}

export function useCourseDrafts() {
  return useQuery({
    queryKey: teacherQueryKeys.courseDrafts,
    queryFn: () => api.getCourseDrafts(),
  });
}

export function useCourseDraft(id: number) {
  return useQuery({
    queryKey: teacherQueryKeys.courseDraft(id),
    queryFn: () => api.getCourseDraft(id),
  });
}

export function useUploadCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (formData: FormData) => api.uploadCourse(formData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teacherQueryKeys.courseDrafts });
    },
  });
}

export function useGenerateCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draftId: number) => api.generateCourse(draftId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teacherQueryKeys.courseDrafts });
    },
  });
}

export function usePublishCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draftId: number) => api.publishCourse(draftId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teacherQueryKeys.courseDrafts });
    },
  });
}

export function useGenerateImages() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draftId: number) => api.generateImages(draftId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teacherQueryKeys.courseDrafts });
    },
  });
}

export function useDeleteDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draftId: number) => api.deleteDraft(draftId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teacherQueryKeys.courseDrafts });
    },
  });
}
