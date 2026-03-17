import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import TeacherLayout from "@/app/teacher/layout";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/teacher",
}));

vi.mock("@/lib/state/authStore", () => ({
  useAuthStore: vi.fn().mockReturnValue({
    user: { id: 1, email: "t@test.com", username: "teacher1", role: "TEACHER" },
    isAuthenticated: true,
    token: "token",
  }),
}));

vi.mock("@/components/guards/RoleGuard", () => ({
  default: ({ children, requiredRole }: { children: React.ReactNode; requiredRole: string }) => (
    <div data-testid="role-guard" data-required-role={requiredRole}>
      {children}
    </div>
  ),
}));

vi.mock("@/components/teacher/TeacherSidebar", () => ({
  default: () => <nav data-testid="teacher-sidebar">Sidebar</nav>,
}));

describe("TeacherLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should render RoleGuard with TEACHER role requirement", () => {
    renderWithProviders(
      <TeacherLayout>
        <div>Page Content</div>
      </TeacherLayout>
    );

    const roleGuard = screen.getByTestId("role-guard");
    expect(roleGuard).toBeInTheDocument();
    expect(roleGuard).toHaveAttribute("data-required-role", "TEACHER");
  });

  it("should render TeacherSidebar", () => {
    renderWithProviders(
      <TeacherLayout>
        <div>Page Content</div>
      </TeacherLayout>
    );

    expect(screen.getByTestId("teacher-sidebar")).toBeInTheDocument();
  });

  it("should render children in main content area", () => {
    renderWithProviders(
      <TeacherLayout>
        <div>Page Content</div>
      </TeacherLayout>
    );

    expect(screen.getByText("Page Content")).toBeInTheDocument();
  });
});
