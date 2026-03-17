"use client";

import RoleGuard from "@/components/guards/RoleGuard";
import TeacherSidebar from "@/components/teacher/TeacherSidebar";

export default function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleGuard requiredRole="TEACHER">
      <div className="flex min-h-screen">
        <TeacherSidebar />
        <main className="flex-1 p-6">{children}</main>
      </div>
    </RoleGuard>
  );
}
