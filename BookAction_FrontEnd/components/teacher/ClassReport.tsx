"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useModuleReport, useExportReport } from "@/lib/hooks/useTeacherApi";

interface ClassReportProps {
  moduleId: number;
}

export default function ClassReport({ moduleId }: ClassReportProps) {
  const { data, isLoading, isError, error } = useModuleReport(moduleId);
  const exportReport = useExportReport();

  if (isLoading) {
    return (
      <div>
        <Skeleton className="h-8 w-48 mb-4" />
        <Skeleton className="h-6 w-32 mb-2" />
        <Skeleton className="h-6 w-32 mb-2" />
        <Skeleton className="h-6 w-32" />
      </div>
    );
  }

  if (isError) {
    return (
      <div>
        <p>Error: {error?.message || "Something went wrong"}</p>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Class Report</h2>
      <div className="grid gap-4 mb-4">
        <div>
          <p className="text-sm text-muted-foreground">Completion Rate</p>
          <p className="text-2xl font-bold">{Math.round(data.completionRate * 100)}%</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Average Score</p>
          <p className="text-2xl font-bold">{Math.round(data.avgScore * 100)}%</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Average Time Spent</p>
          <p className="text-2xl font-bold">{data.avgTimeSpent}s</p>
        </div>
      </div>
      <button
        onClick={() => exportReport.mutate()}
        disabled={exportReport.isPending}
        className="rounded bg-primary px-4 py-2 text-primary-foreground"
      >
        Export CSV
      </button>
    </div>
  );
}
