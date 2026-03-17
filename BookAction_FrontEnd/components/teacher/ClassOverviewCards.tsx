"use client";

import type { ClassOverview } from "@/lib/types/teacher";

interface ClassOverviewCardsProps {
  data: ClassOverview;
}

export default function ClassOverviewCards({ data }: ClassOverviewCardsProps) {
  const cards = [
    { label: "Total Students", value: String(data.totalStudents) },
    { label: "Total Modules", value: String(data.totalModules) },
    {
      label: "Avg Completion Rate",
      value: `${Math.round(data.avgCompletionRate * 100)}%`,
    },
    {
      label: "Avg Quiz Score",
      value: `${Math.round(data.avgQuizScore * 100)}%`,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-lg border bg-white p-4 shadow-sm"
        >
          <p className="text-sm text-slate-500">{card.label}</p>
          <p className="text-2xl font-bold">{card.value}</p>
        </div>
      ))}
    </div>
  );
}
