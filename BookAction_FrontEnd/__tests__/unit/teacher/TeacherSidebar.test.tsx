import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import TeacherSidebar from "@/components/teacher/TeacherSidebar";

const mockPathname = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({ push: vi.fn() }),
}));

describe("TeacherSidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname.mockReturnValue("/teacher");
  });

  it("should render all 4 navigation links with correct href", () => {
    renderWithProviders(<TeacherSidebar />);

    const dashboardLink = screen.getByRole("link", { name: /dashboard/i });
    const studentsLink = screen.getByRole("link", { name: /students/i });
    const coursesLink = screen.getByRole("link", { name: /courses/i });
    const reportsLink = screen.getByRole("link", { name: /reports/i });

    expect(dashboardLink).toHaveAttribute("href", "/teacher");
    expect(studentsLink).toHaveAttribute("href", "/teacher/students");
    expect(coursesLink).toHaveAttribute("href", "/teacher/courses");
    expect(reportsLink).toHaveAttribute("href", "/teacher/reports");
  });

  it("should highlight the active link matching current pathname", () => {
    mockPathname.mockReturnValue("/teacher/students");

    renderWithProviders(<TeacherSidebar />);

    const studentsLink = screen.getByRole("link", { name: /students/i });
    // Active link should have a distinguishing attribute or class
    expect(studentsLink).toHaveAttribute("aria-current", "page");
  });

  it("should render Dashboard, Students, Courses, Reports link text", () => {
    renderWithProviders(<TeacherSidebar />);

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Students")).toBeInTheDocument();
    expect(screen.getByText("Courses")).toBeInTheDocument();
    expect(screen.getByText("Reports")).toBeInTheDocument();
  });
});
