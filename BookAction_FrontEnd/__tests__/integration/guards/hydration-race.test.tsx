import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import RoleGuard from "@/components/guards/RoleGuard";
import AuthGuard from "@/components/guards/AuthGuard";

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

describe("Hydration Race - RoleGuard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows skeleton and does NOT redirect when _hasHydrated is false", () => {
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

    // Should not render children
    expect(screen.queryByText("Teacher Content")).not.toBeInTheDocument();
    // Should NOT redirect before hydration completes
    expect(mockPush).not.toHaveBeenCalled();
    // Should show skeleton (animate-pulse elements)
    const skeletons = document.querySelectorAll(".animate-pulse");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("renders children when _hasHydrated is true and user has correct role", async () => {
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

  it("redirects to /login when _hasHydrated is true and not authenticated", async () => {
    mockedUseAuthStore.mockReturnValue({
      _hasHydrated: true,
      user: null,
      isAuthenticated: false,
      token: null,
    });

    renderWithProviders(
      <RoleGuard requiredRole="TEACHER">
        <div>Teacher Content</div>
      </RoleGuard>
    );

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/login");
    });
  });

  it("redirects to /learn when _hasHydrated is true and user has wrong role", async () => {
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
});

describe("Hydration Race - AuthGuard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows skeleton and does NOT redirect when _hasHydrated is false", () => {
    mockedUseAuthStore.mockReturnValue({
      _hasHydrated: false,
      user: null,
      isAuthenticated: false,
      token: null,
    });

    renderWithProviders(
      <AuthGuard>
        <div>Protected Content</div>
      </AuthGuard>
    );

    // Should not render children
    expect(screen.queryByText("Protected Content")).not.toBeInTheDocument();
    // Should NOT redirect before hydration completes
    expect(mockPush).not.toHaveBeenCalled();
    // Should show skeleton
    const skeletons = document.querySelectorAll(".animate-pulse");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("renders children when _hasHydrated is true and authenticated", async () => {
    mockedUseAuthStore.mockReturnValue({
      _hasHydrated: true,
      user: { id: 1, email: "t@test.com", username: "teacher1", role: "TEACHER" },
      isAuthenticated: true,
      token: "valid-token",
    });

    renderWithProviders(
      <AuthGuard>
        <div>Protected Content</div>
      </AuthGuard>
    );

    await waitFor(() => {
      expect(screen.getByText("Protected Content")).toBeInTheDocument();
    });
  });

  it("redirects to /login when _hasHydrated is true and not authenticated on protected path", async () => {
    mockedUseAuthStore.mockReturnValue({
      _hasHydrated: true,
      user: null,
      isAuthenticated: false,
      token: null,
    });

    renderWithProviders(
      <AuthGuard>
        <div>Protected Content</div>
      </AuthGuard>
    );

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/login");
    });
  });
});
