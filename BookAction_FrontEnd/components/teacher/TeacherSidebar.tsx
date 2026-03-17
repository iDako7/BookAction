"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navLinks = [
  { href: "/teacher", label: "Dashboard" },
  { href: "/teacher/students", label: "Students" },
  { href: "/teacher/courses", label: "Courses" },
  { href: "/teacher/reports", label: "Reports" },
];

export default function TeacherSidebar() {
  const pathname = usePathname();

  return (
    <nav className="w-64 bg-slate-50 border-r min-h-screen p-4">
      <ul className="space-y-2">
        {navLinks.map((link) => {
          const isActive = pathname === link.href;
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={`block px-3 py-2 rounded-md text-sm font-medium ${
                  isActive
                    ? "bg-slate-200 text-slate-900"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
