import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

// Mock next/navigation
const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/login",
}));

// Mock the API client
vi.mock("@/lib/api/client", () => ({
  api: {
    login: vi.fn(),
    register: vi.fn(),
  },
}));

// Mock sonner toast
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// Mock auth store
const mockLogin = vi.fn();
vi.mock("@/lib/state/authStore", () => ({
  useAuthStore: (selector?: (state: any) => any) => {
    const state = {
      login: mockLogin,
      isAuthenticated: false,
      token: null,
      user: null,
    };
    return selector ? selector(state) : state;
  },
}));

import { api } from "@/lib/api/client";
import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";

const mockedApi = vi.mocked(api);

describe("teacher redirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("LoginForm", () => {
    it("redirects teacher role to /teacher after login", async () => {
      mockedApi.login.mockResolvedValue({
        user: { id: 1, email: "teacher@demo.local", username: "teacher", role: "TEACHER" },
        token: "fake-token",
      });

      render(<LoginForm />);
      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "teacher@demo.local" } });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "password123" } });
      fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/teacher");
      });
    });

    it("redirects student role to /learn after login", async () => {
      mockedApi.login.mockResolvedValue({
        user: { id: 2, email: "student@demo.local", username: "student", role: "STUDENT" },
        token: "fake-token",
      });

      render(<LoginForm />);
      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "student@demo.local" } });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "password123" } });
      fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/learn");
      });
    });
  });

  describe("RegisterForm", () => {
    it("redirects teacher role to /teacher after register", async () => {
      mockedApi.register.mockResolvedValue({
        user: { id: 1, email: "teacher@demo.local", username: "teacher", role: "TEACHER" },
        token: "fake-token",
      });

      render(<RegisterForm />);
      fireEvent.change(screen.getByLabelText(/username/i), { target: { value: "teacher" } });
      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "teacher@demo.local" } });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "password123" } });
      fireEvent.click(screen.getByRole("button", { name: /create account/i }));

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/teacher");
      });
    });

    it("redirects student role to /learn after register", async () => {
      mockedApi.register.mockResolvedValue({
        user: { id: 2, email: "student@demo.local", username: "student", role: "STUDENT" },
        token: "fake-token",
      });

      render(<RegisterForm />);
      fireEvent.change(screen.getByLabelText(/username/i), { target: { value: "student" } });
      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "student@demo.local" } });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "password123" } });
      fireEvent.click(screen.getByRole("button", { name: /create account/i }));

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/learn");
      });
    });
  });
});
