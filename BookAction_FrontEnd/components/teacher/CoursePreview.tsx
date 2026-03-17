"use client";

import { useRouter } from "next/navigation";
import {
  useCourseDraft,
  useGenerateCourse,
  useGenerateImages,
  usePublishCourse,
  useDeleteDraft,
} from "@/lib/hooks/useTeacherApi";
import CourseStatusBadge from "@/components/teacher/CourseStatusBadge";

interface CoursePreviewProps {
  draftId: number;
}

export default function CoursePreview({ draftId }: CoursePreviewProps) {
  const router = useRouter();
  const { data: draft, isLoading, isError, error } = useCourseDraft(draftId);
  const generateCourse = useGenerateCourse();
  const generateImages = useGenerateImages();
  const publishCourse = usePublishCourse();
  const deleteDraft = useDeleteDraft();

  if (isLoading) {
    return (
      <div>
        <div className="animate-pulse h-8 bg-gray-200 rounded mb-4 w-1/2" data-testid="skeleton-row" />
        <div className="animate-pulse h-4 bg-gray-200 rounded mb-2 w-1/3" data-testid="skeleton-row" />
        <div className="animate-pulse h-32 bg-gray-200 rounded" data-testid="skeleton-row" />
      </div>
    );
  }

  if (isError) {
    return <div>Error: {(error as Error)?.message}</div>;
  }

  if (!draft) {
    return <div>Draft not found</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h2 className="text-2xl font-bold">{draft.title}</h2>
        <CourseStatusBadge status={draft.status} />
      </div>

      <div className="text-sm text-muted-foreground">
        <p>Source: {draft.source_type}</p>
        <p>Created: {new Date(draft.created_at).toLocaleDateString()}</p>
        <p>Updated: {new Date(draft.updated_at).toLocaleDateString()}</p>
      </div>

      <div className="flex gap-2">
        {draft.status === "DRAFT" && (
          <button
            onClick={() => generateCourse.mutate(draftId)}
            disabled={generateCourse.isPending}
            className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50"
          >
            {generateCourse.isPending ? "Generating..." : "Generate Content"}
          </button>
        )}

        {draft.status === "REVIEW" && (
          <button
            onClick={() => generateImages.mutate(draftId)}
            disabled={generateImages.isPending}
            className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50"
          >
            {generateImages.isPending ? "Generating..." : "Generate Images"}
          </button>
        )}

        {draft.status === "IMAGES_READY" && (
          <button
            onClick={() => publishCourse.mutate(draftId)}
            disabled={publishCourse.isPending}
            className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50"
          >
            {publishCourse.isPending ? "Publishing..." : "Publish"}
          </button>
        )}

        <button
          onClick={() =>
            deleteDraft.mutate(draftId, {
              onSuccess: () => router.push("/teacher/courses"),
            })
          }
          disabled={deleteDraft.isPending}
          className="px-4 py-2 bg-destructive text-destructive-foreground rounded hover:bg-destructive/90 disabled:opacity-50"
        >
          {deleteDraft.isPending ? "Deleting..." : "Delete"}
        </button>
      </div>
    </div>
  );
}
