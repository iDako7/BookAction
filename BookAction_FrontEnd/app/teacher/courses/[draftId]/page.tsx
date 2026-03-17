"use client";

import { use } from "react";
import CoursePreview from "@/components/teacher/CoursePreview";

export default function CourseDraftPage({
  params,
}: {
  params: Promise<{ draftId: string }>;
}) {
  const { draftId } = use(params);
  return (
    <div className="space-y-6">
      <CoursePreview draftId={Number(draftId)} />
    </div>
  );
}
