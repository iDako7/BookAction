import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import CourseUploadForm from "@/components/teacher/CourseUploadForm";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/teacher/courses/new",
}));

const mockMutate = vi.fn();

vi.mock("@/lib/hooks/useTeacherApi", () => ({
  useUploadCourse: vi.fn(() => ({
    mutate: mockMutate,
    isPending: false,
    isError: false,
    error: null,
  })),
}));

describe("CourseUploadForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should render title input and file input", () => {
    renderWithProviders(<CourseUploadForm />);

    expect(screen.getByLabelText(/title/i)).toBeInTheDocument();

    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toBeInTheDocument();
  });

  it("should have submit button", () => {
    renderWithProviders(<CourseUploadForm />);

    const submitButton = screen.getByRole("button", { name: /upload|submit|create/i });
    expect(submitButton).toBeInTheDocument();
  });

  it("should show validation error when title is empty on submit", async () => {
    renderWithProviders(<CourseUploadForm />);

    const submitButton = screen.getByRole("button", { name: /upload|submit|create/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      const errorMessage = screen.getByText(/title.*required|required.*title|please.*title/i);
      expect(errorMessage).toBeInTheDocument();
    });
  });

  it("should call upload mutation on valid submission", async () => {
    renderWithProviders(<CourseUploadForm />);

    const titleInput = screen.getByLabelText(/title/i);
    fireEvent.change(titleInput, {
      target: { value: "My New Course" },
    });

    const fileInput = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    const file = new File(["content"], "slides.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const submitButton = screen.getByRole("button", { name: /upload|submit|create/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalled();
    });
  });
});
