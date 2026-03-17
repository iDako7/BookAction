"use client";

import { useState } from "react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import type { StudentListItem } from "@/lib/types/teacher";

interface StudentTableProps {
  students: StudentListItem[];
  isLoading: boolean;
}

export default function StudentTable({ students, isLoading }: StudentTableProps) {
  const [search, setSearch] = useState("");

  const filtered = students.filter(
    (s) =>
      s.username.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase())
  );

  if (isLoading) {
    return (
      <div>
        <input
          type="search"
          placeholder="Search students..."
          className="mb-4 w-full rounded border px-3 py-2"
          disabled
        />
        <table className="w-full">
          <thead>
            <tr>
              <th className="text-left p-2">Username</th>
              <th className="text-left p-2">Email</th>
              <th className="text-left p-2">Last Login</th>
              <th className="text-left p-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3].map((i) => (
              <tr key={i} data-testid="skeleton-row">
                <td className="p-2"><Skeleton className="h-4 w-24" /></td>
                <td className="p-2"><Skeleton className="h-4 w-32" /></td>
                <td className="p-2"><Skeleton className="h-4 w-20" /></td>
                <td className="p-2"><Skeleton className="h-4 w-16" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div>
      <input
        type="search"
        placeholder="Search students..."
        className="mb-4 w-full rounded border px-3 py-2"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {filtered.length === 0 ? (
        <p>No students found</p>
      ) : (
        <table className="w-full">
          <thead>
            <tr>
              <th className="text-left p-2">Username</th>
              <th className="text-left p-2">Email</th>
              <th className="text-left p-2">Last Login</th>
              <th className="text-left p-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((student) => (
              <tr key={student.id}>
                <td className="p-2">
                  <Link href={`/teacher/students/${student.id}`}>
                    {student.username}
                  </Link>
                </td>
                <td className="p-2">{student.email}</td>
                <td className="p-2">
                  {student.lastLogin ? new Date(student.lastLogin).toLocaleDateString() : "Never"}
                </td>
                <td className="p-2">
                  <Link href={`/teacher/students/${student.id}`}>View</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
