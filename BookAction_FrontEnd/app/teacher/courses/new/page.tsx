"use client";

import CourseUploadForm from "@/components/teacher/CourseUploadForm";

export default function NewCoursePage() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Upload New Course</h1>
      <CourseUploadForm />
    </div>
  );
}
