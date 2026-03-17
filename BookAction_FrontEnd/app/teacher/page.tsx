"use client";

import { useClassOverview } from "@/lib/hooks/useTeacherApi";
import { Skeleton } from "@/components/ui/skeleton";
import ClassOverviewCards from "@/components/teacher/ClassOverviewCards";
import ModuleBreakdownTable from "@/components/teacher/ModuleBreakdownTable";

export default function TeacherDashboardPage() {
  const { data, isLoading, isError, error } = useClassOverview();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
        Something went wrong: {error?.message ?? "Unknown error"}
      </div>
    );
  }

  if (!data) {
    return null;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Teacher Dashboard</h1>
      <ClassOverviewCards data={data} />
      <ModuleBreakdownTable modules={data.moduleBreakdown} />
    </div>
  );
}
