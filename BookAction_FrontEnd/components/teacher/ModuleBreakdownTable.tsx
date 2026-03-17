"use client";

import { useState } from "react";
import type { ModuleBreakdownItem } from "@/lib/types/teacher";

interface ModuleBreakdownTableProps {
  modules: ModuleBreakdownItem[];
}

const PAGE_SIZE = 20;

export default function ModuleBreakdownTable({
  modules,
}: ModuleBreakdownTableProps) {
  const [page, setPage] = useState(1);
  const totalPages = Math.ceil(modules.length / PAGE_SIZE);
  const paginatedModules = modules.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  return (
    <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 border-b">
          <tr>
            <th className="text-left px-4 py-3 font-medium text-slate-600">
              Module
            </th>
            <th className="text-left px-4 py-3 font-medium text-slate-600">
              Completion Rate
            </th>
            <th className="text-left px-4 py-3 font-medium text-slate-600">
              Avg Score
            </th>
          </tr>
        </thead>
        <tbody>
          {paginatedModules.map((mod) => (
            <tr key={mod.moduleId} className="border-b last:border-b-0">
              <td className="px-4 py-3">{mod.title}</td>
              <td className="px-4 py-3">
                <span>{Math.round(mod.completionRate * 100)}</span>
                <span className="text-slate-400 ml-0.5">%</span>
              </td>
              <td className="px-4 py-3">
                {mod.avgScore !== null
                  ? <>
                      <span>{Math.round(mod.avgScore * 100)}</span>
                      <span className="text-slate-400 ml-0.5">%</span>
                    </>
                  : "N/A"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-3 border-t bg-slate-50">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1 text-sm rounded border bg-white disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <span className="text-sm text-slate-600">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-3 py-1 text-sm rounded border bg-white disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
