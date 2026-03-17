import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import StudentTable from "@/components/teacher/StudentTable";
import type { StudentListItem } from "@/lib/types/teacher";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/teacher/students",
}));

const mockStudents: StudentListItem[] = [
  {
    id: 1,
    username: "demo_student",
    email: "student@example.com",
    createdAt: "2026-03-01T00:00:00.000Z",
    lastLogin: "2026-03-12T08:30:00.000Z",
  },
  {
    id: 2,
    username: "jane_doe",
    email: "jane@example.com",
    createdAt: "2026-02-15T00:00:00.000Z",
    lastLogin: "2026-03-11T10:00:00.000Z",
  },
];

describe("StudentTable", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should render table with student rows from data", () => {
    renderWithProviders(
      <StudentTable students={mockStudents} isLoading={false} />
    );

    expect(screen.getByText("demo_student")).toBeInTheDocument();
    expect(screen.getByText("student@example.com")).toBeInTheDocument();
    expect(screen.getByText("jane_doe")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
  });

  it('should show "No students found" when data is empty', () => {
    renderWithProviders(<StudentTable students={[]} isLoading={false} />);

    expect(screen.getByText("No students found")).toBeInTheDocument();
  });

  it("should filter students by search input", () => {
    renderWithProviders(
      <StudentTable students={mockStudents} isLoading={false} />
    );

    const searchInput = screen.getByRole("searchbox");
    fireEvent.change(searchInput, { target: { value: "jane" } });

    expect(screen.getByText("jane_doe")).toBeInTheDocument();
    expect(screen.queryByText("demo_student")).not.toBeInTheDocument();
  });

  it("should show loading skeletons when loading", () => {
    renderWithProviders(
      <StudentTable students={[]} isLoading={true} />
    );

    const skeletons = document.querySelectorAll(
      '[data-testid="skeleton-row"], .animate-pulse, [class*="skeleton"]'
    );
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("should have links to student detail pages", () => {
    renderWithProviders(
      <StudentTable students={mockStudents} isLoading={false} />
    );

    const links = screen.getAllByRole("link");
    const studentLinks = links.filter(
      (link) =>
        link.getAttribute("href")?.includes("/teacher/students/1") ||
        link.getAttribute("href")?.includes("/teacher/students/2")
    );
    expect(studentLinks.length).toBeGreaterThanOrEqual(2);
  });
});
