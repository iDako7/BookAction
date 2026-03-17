"use client";

import CourseList from "@/components/teacher/CourseList";

export default function CoursesPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Courses</h1>
      <CourseList />
    </div>
  );
}
