"use client";

import { use } from "react";
import { useStudentDetail } from "@/lib/hooks/useTeacherApi";
import StudentDetailComponent from "@/components/teacher/StudentDetail";
import { Skeleton } from "@/components/ui/skeleton";

export default function StudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data, isLoading, isError } = useStudentDetail(Number(id));

  if (isLoading) {
    return (
      <div className="p-6">
        <Skeleton className="h-8 w-48 mb-4" />
        <Skeleton className="h-6 w-64 mb-2" />
        <Skeleton className="h-6 w-32" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="p-6">
        <p>Error loading student details.</p>
      </div>
    );
  }

  return (
    <div className="p-6">
      <StudentDetailComponent student={data} />
    </div>
  );
}
