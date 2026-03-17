"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { StudentDetail } from "@/lib/types/teacher";

interface StudentDetailProps {
  student: StudentDetail;
}

export default function StudentDetailComponent({ student }: StudentDetailProps) {
  return (
    <div>
      <Link href="/teacher/students" className="mb-4 inline-block">
        Back to Students
      </Link>

      <div className="mb-6">
        <h2 className="text-xl font-bold">{student.username}</h2>
        <p>{student.email}</p>
        <p>Overall Accuracy: {student.overallAccuracy != null ? `${Math.round(student.overallAccuracy * 100)}%` : "N/A"}</p>
        <p>Modules Done: {student.modulesCompleted}</p>
      </div>

      <h3 className="text-lg font-semibold mb-2">Concept Breakdown</h3>
      <table className="w-full">
        <thead>
          <tr>
            <th className="text-left p-2">Concept</th>
            <th className="text-left p-2">Status</th>
            <th className="text-left p-2">Accuracy</th>
            <th className="text-left p-2">Time Spent</th>
          </tr>
        </thead>
        <tbody>
          {student.conceptBreakdown.map((concept) => (
            <tr key={concept.conceptId}>
              <td className="p-2">{concept.conceptTitle}</td>
              <td className="p-2">
                {concept.completed ? (
                  <Badge>Completed</Badge>
                ) : (
                  <span>In Progress</span>
                )}
              </td>
              <td className="p-2">
                {concept.accuracy !== null
                  ? `${Math.round(concept.accuracy * 100)}%`
                  : "N/A"}
              </td>
              <td className="p-2">{concept.timeSpent}s</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
