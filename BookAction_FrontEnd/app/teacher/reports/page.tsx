"use client";

import { useState } from "react";
import ClassReport from "@/components/teacher/ClassReport";
import { useClassOverview } from "@/lib/hooks/useTeacherApi";
import { Skeleton } from "@/components/ui/skeleton";

export default function ReportsPage() {
  const { data: overview, isLoading } = useClassOverview();
  const [selectedModuleId, setSelectedModuleId] = useState<number | null>(null);
  const effectiveModuleId = selectedModuleId ?? overview?.moduleBreakdown?.[0]?.moduleId ?? null;

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Reports</h1>
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : overview?.moduleBreakdown?.length ? (
        <>
          <div className="mb-6">
            <label htmlFor="module-select" className="block text-sm font-medium text-slate-700 mb-2">
              Select Module
            </label>
            <select
              id="module-select"
              value={effectiveModuleId ?? ""}
              onChange={(e) => setSelectedModuleId(Number(e.target.value))}
              className="block w-full max-w-xs rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {overview.moduleBreakdown.map((mod) => (
                <option key={mod.moduleId} value={mod.moduleId}>
                  {mod.title}
                </option>
              ))}
            </select>
          </div>
          {effectiveModuleId !== null && (
            <ClassReport moduleId={effectiveModuleId} />
          )}
        </>
      ) : (
        <p className="text-slate-500">No modules available.</p>
      )}
    </div>
  );
}
