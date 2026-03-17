"use client";

import Link from "next/link";
import { useCourseDrafts } from "@/lib/hooks/useTeacherApi";
import CourseStatusBadge from "@/components/teacher/CourseStatusBadge";

export default function CourseList() {
  const { data, isLoading, isError, error } = useCourseDrafts();

  if (isLoading) {
    return (
      <div>
        <div className="animate-pulse h-16 bg-gray-200 rounded mb-2" data-testid="skeleton-row" />
        <div className="animate-pulse h-16 bg-gray-200 rounded mb-2" data-testid="skeleton-row" />
        <div className="animate-pulse h-16 bg-gray-200 rounded mb-2" data-testid="skeleton-row" />
      </div>
    );
  }

  if (isError) {
    return <div>Error loading courses: {(error as Error)?.message}</div>;
  }

  const drafts = data?.data ?? [];

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <Link
          href="/teacher/courses/new"
          className="inline-flex items-center px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90"
        >
          New Course
        </Link>
      </div>

      {drafts.length === 0 ? (
        <p>No courses yet</p>
      ) : (
        <div className="space-y-3">
          {drafts.map((draft) => (
            <Link
              key={draft.id}
              href={`/teacher/courses/${draft.id}`}
              className="block border rounded-lg p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-medium">{draft.title}</h3>
                <CourseStatusBadge status={draft.status} />
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                {draft.source_type} &middot; Updated{" "}
                {new Date(draft.updated_at).toLocaleDateString()}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
