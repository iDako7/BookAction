import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import StudentDetailComponent from "@/components/teacher/StudentDetail";
import type { StudentDetail } from "@/lib/types/teacher";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/teacher/students/1",
}));

const mockStudentDetail: StudentDetail = {
  id: 1,
  username: "demo_student",
  email: "student@example.com",
  overallAccuracy: 0.89,
  modulesCompleted: 0,
  conceptBreakdown: [
    {
      conceptId: 1,
      conceptTitle: "Expressing Feelings Clearly",
      completed: true,
      accuracy: 1.0,
      timeSpent: 240,
    },
    {
      conceptId: 2,
      conceptTitle: "Listening Well and Respecting Boundaries",
      completed: false,
      accuracy: 0.67,
      timeSpent: 90,
    },
    {
      conceptId: 3,
      conceptTitle: "Trust, Respect, and Independence",
      completed: false,
      accuracy: null,
      timeSpent: 0,
    },
    {
      conceptId: 4,
      conceptTitle: "Safety, Green Flags, and Red Flags",
      completed: false,
      accuracy: null,
      timeSpent: 0,
    },
  ],
};

describe("StudentDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should render student info (username, email, accuracy)", () => {
    renderWithProviders(<StudentDetailComponent student={mockStudentDetail} />);

    expect(screen.getByText("demo_student")).toBeInTheDocument();
    expect(screen.getByText("student@example.com")).toBeInTheDocument();
    // Accuracy displayed as percentage
    expect(screen.getByText(/89%/)).toBeInTheDocument();
  });

  it("should render concept breakdown rows", () => {
    renderWithProviders(<StudentDetailComponent student={mockStudentDetail} />);

    expect(
      screen.getByText("Expressing Feelings Clearly")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Listening Well and Respecting Boundaries")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Trust, Respect, and Independence")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Safety, Green Flags, and Red Flags")
    ).toBeInTheDocument();
  });

  it("should show completed badge for completed concepts", () => {
    renderWithProviders(<StudentDetailComponent student={mockStudentDetail} />);

    // The first concept is completed - should show some "completed" indicator
    expect(screen.getByText(/completed/i)).toBeInTheDocument();
  });

  it('should show "N/A" for null accuracy', () => {
    renderWithProviders(<StudentDetailComponent student={mockStudentDetail} />);

    // Concepts 3 and 4 have null accuracy
    const naElements = screen.getAllByText("N/A");
    expect(naElements.length).toBeGreaterThanOrEqual(2);
  });

  it("should have back link to students list", () => {
    renderWithProviders(<StudentDetailComponent student={mockStudentDetail} />);

    const backLink = screen.getByRole("link", { name: /back|students/i });
    expect(backLink).toHaveAttribute("href", "/teacher/students");
  });
});
