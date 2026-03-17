"use client";

import { useStudentList } from "@/lib/hooks/useTeacherApi";
import StudentTable from "@/components/teacher/StudentTable";

export default function StudentsPage() {
  const { data, isLoading } = useStudentList();

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Students</h1>
      <StudentTable
        students={data?.data ?? []}
        isLoading={isLoading}
      />
    </div>
  );
}
