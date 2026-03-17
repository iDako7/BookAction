import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import AIPracticePage from "@/app/module/[moduleId]/concept/[conceptId]/practice/ai/page";
import { useGenerateAIPractice } from "@/lib/hooks/useApi";

vi.mock("@/lib/hooks/useApi", () => ({
  useGenerateAIPractice: vi.fn(),
}));

vi.mock("@/lib/state/authStore", () => ({
  useAuthStore: (selector: (state: any) => any) =>
    selector({ user: { id: 1 } }),
}));

const params = Object.assign(
  Promise.resolve({ moduleId: "1", conceptId: "1" }),
  { _testValue: { moduleId: "1", conceptId: "1" } }
) as any;

const mockQuestions = [
  {
    question: "Question one?",
    options: ["Answer alpha", "Answer beta", "Answer gamma"],
    correct_option_index: 0,
    explanation: "Alpha is correct because...",
  },
  {
    question: "Question two?",
    options: ["Answer x-ray", "Answer yankee", "Answer zulu"],
    correct_option_index: 2,
    explanation: "Zulu is correct because...",
  },
];

describe("AIPracticePage", () => {
  let mutateAsyncFn: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mutateAsyncFn = vi.fn();
  });

  it("shows loading state while generating", () => {
    // mutateAsync never resolves
    mutateAsyncFn.mockReturnValue(new Promise(() => {}));
    vi.mocked(useGenerateAIPractice).mockReturnValue({
      mutateAsync: mutateAsyncFn,
    } as any);

    renderWithProviders(<AIPracticePage params={params} />);
    expect(
      screen.getByText("Generating personalized questions...")
    ).toBeInTheDocument();
  });

  it("shows first question after generation succeeds", async () => {
    mutateAsyncFn.mockResolvedValue({ questions: mockQuestions });
    vi.mocked(useGenerateAIPractice).mockReturnValue({
      mutateAsync: mutateAsyncFn,
    } as any);

    renderWithProviders(<AIPracticePage params={params} />);

    expect(await screen.findByText("Question one?")).toBeInTheDocument();
    expect(screen.getByText("Question 1 of 2")).toBeInTheDocument();
  });

  it("answering all questions shows score and Back to Summary", async () => {
    mutateAsyncFn.mockResolvedValue({ questions: mockQuestions });
    vi.mocked(useGenerateAIPractice).mockReturnValue({
      mutateAsync: mutateAsyncFn,
    } as any);

    renderWithProviders(<AIPracticePage params={params} />);

    // Answer question 1 correctly
    expect(await screen.findByText("Question one?")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Answer alpha"));
    fireEvent.click(
      screen.getByRole("button", { name: /check answer/i })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /next question/i })
    );

    // Answer question 2 correctly
    expect(await screen.findByText("Question two?")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Answer zulu"));
    fireEvent.click(
      screen.getByRole("button", { name: /check answer/i })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /view results/i })
    );

    // Complete state
    expect(
      await screen.findByText("AI Practice Complete!")
    ).toBeInTheDocument();
    expect(screen.getByText("2/2")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /back to summary/i })
    ).toBeInTheDocument();
  });

  it("shows error state with retry button on failure", async () => {
    mutateAsyncFn.mockRejectedValue(new Error("Network error"));
    vi.mocked(useGenerateAIPractice).mockReturnValue({
      mutateAsync: mutateAsyncFn,
    } as any);

    renderWithProviders(<AIPracticePage params={params} />);

    expect(
      await screen.findByText("Couldn't generate questions")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /try again/i })
    ).toBeInTheDocument();
  });

  it("shows rate limit message on 429 error", async () => {
    const error429 = Object.assign(new Error("Rate limited"), {
      response: { status: 429, headers: { "retry-after": "120" } },
    });
    mutateAsyncFn.mockRejectedValue(error429);
    vi.mocked(useGenerateAIPractice).mockReturnValue({
      mutateAsync: mutateAsyncFn,
    } as any);

    renderWithProviders(<AIPracticePage params={params} />);

    expect(
      await screen.findByText("Practice limit reached")
    ).toBeInTheDocument();
  });

  it("retries generation when retry button is clicked", async () => {
    // First call fails, second succeeds
    mutateAsyncFn
      .mockRejectedValueOnce(new Error("fail"))
      .mockResolvedValueOnce({ questions: mockQuestions });
    vi.mocked(useGenerateAIPractice).mockReturnValue({
      mutateAsync: mutateAsyncFn,
    } as any);

    renderWithProviders(<AIPracticePage params={params} />);

    // Wait for error state
    expect(
      await screen.findByText("Couldn't generate questions")
    ).toBeInTheDocument();

    // Retry
    fireEvent.click(
      screen.getByRole("button", { name: /try again/i })
    );

    // Should show first question
    expect(await screen.findByText("Question one?")).toBeInTheDocument();
  });

  it("treats empty questions array as error", async () => {
    mutateAsyncFn.mockResolvedValue({ questions: [] });
    vi.mocked(useGenerateAIPractice).mockReturnValue({
      mutateAsync: mutateAsyncFn,
    } as any);

    renderWithProviders(<AIPracticePage params={params} />);

    await waitFor(() => {
      expect(
        screen.getByText("Couldn't generate questions")
      ).toBeInTheDocument();
    });
  });
});
