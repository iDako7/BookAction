import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import RoleGuard from "@/components/guards/RoleGuard";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/teacher",
}));

vi.mock("@/lib/state/authStore", () => ({
  useAuthStore: vi.fn(),
}));

import { useAuthStore } from "@/lib/state/authStore";

const mockedUseAuthStore = useAuthStore as unknown as ReturnType<typeof vi.fn>;

describe("RoleGuard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should render children when user role is TEACHER", async () => {
    mockedUseAuthStore.mockReturnValue({
      _hasHydrated: true,
      user: { id: 1, email: "t@test.com", username: "teacher1", role: "TEACHER" },
      isAuthenticated: true,
      token: "token",
    });

    renderWithProviders(
      <RoleGuard requiredRole="TEACHER">
        <div>Teacher Content</div>
      </RoleGuard>
    );

    await waitFor(() => {
      expect(screen.getByText("Teacher Content")).toBeInTheDocument();
    });
  });

  it("should redirect to /learn when user role is STUDENT", async () => {
    mockedUseAuthStore.mockReturnValue({
      _hasHydrated: true,
      user: { id: 2, email: "s@test.com", username: "student1", role: "STUDENT" },
      isAuthenticated: true,
      token: "token",
    });

    renderWithProviders(
      <RoleGuard requiredRole="TEACHER">
        <div>Teacher Content</div>
      </RoleGuard>
    );

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/learn");
    });
  });

  it("should redirect to /learn when user has no role", async () => {
    mockedUseAuthStore.mockReturnValue({
      _hasHydrated: true,
      user: { id: 3, email: "u@test.com", username: "user1" },
      isAuthenticated: true,
      token: "token",
    });

    renderWithProviders(
      <RoleGuard requiredRole="TEACHER">
        <div>Teacher Content</div>
      </RoleGuard>
    );

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/learn");
    });
  });

  it("should show loading skeleton during hydration", () => {
    mockedUseAuthStore.mockReturnValue({
      _hasHydrated: false,
      user: null,
      isAuthenticated: false,
      token: null,
    });

    renderWithProviders(
      <RoleGuard requiredRole="TEACHER">
        <div>Teacher Content</div>
      </RoleGuard>
    );

    // During initial hydration, skeleton should be visible
    expect(screen.queryByText("Teacher Content")).not.toBeInTheDocument();
  });
});
