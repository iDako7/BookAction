import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AIPracticeQuestionComponent from "@/components/practice/AIPracticeQuestion";
import type { AIPracticeQuestion } from "@/lib/types/api";

const mockQuestion: AIPracticeQuestion = {
  question: "What is the best way to handle conflict?",
  options: [
    "Yell at the person",
    "Take a deep breath and communicate calmly",
    "Ignore the problem entirely",
  ],
  correct_option_index: 1,
  explanation:
    "Taking a deep breath helps you respond thoughtfully instead of reacting emotionally.",
};

const defaultProps = {
  question: mockQuestion,
  questionIndex: 0,
  totalQuestions: 3,
  score: 0,
  onAnswer: vi.fn(),
  onNext: vi.fn(),
};

describe("AIPracticeQuestion", () => {
  it("renders question text and all options", () => {
    render(<AIPracticeQuestionComponent {...defaultProps} />);
    expect(
      screen.getByText("What is the best way to handle conflict?")
    ).toBeInTheDocument();
    expect(screen.getByText("Yell at the person")).toBeInTheDocument();
    expect(
      screen.getByText("Take a deep breath and communicate calmly")
    ).toBeInTheDocument();
    expect(screen.getByText("Ignore the problem entirely")).toBeInTheDocument();
  });

  it("shows question counter", () => {
    render(<AIPracticeQuestionComponent {...defaultProps} />);
    expect(screen.getByText("Question 1 of 3")).toBeInTheDocument();
  });

  it("Check Answer button is disabled when nothing is selected", () => {
    render(<AIPracticeQuestionComponent {...defaultProps} />);
    expect(
      screen.getByRole("button", { name: /check answer/i })
    ).toBeDisabled();
  });

  it("selecting an option enables Check Answer", () => {
    render(<AIPracticeQuestionComponent {...defaultProps} />);
    fireEvent.click(
      screen.getByText("Take a deep breath and communicate calmly")
    );
    expect(
      screen.getByRole("button", { name: /check answer/i })
    ).toBeEnabled();
  });

  it("correct answer shows green feedback and calls onAnswer with true", () => {
    const onAnswer = vi.fn();
    render(
      <AIPracticeQuestionComponent {...defaultProps} onAnswer={onAnswer} />
    );
    fireEvent.click(
      screen.getByText("Take a deep breath and communicate calmly")
    );
    fireEvent.click(
      screen.getByRole("button", { name: /check answer/i })
    );
    expect(screen.getByText("Correct!")).toBeInTheDocument();
    expect(screen.getByText(mockQuestion.explanation)).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledWith(0, true);
  });

  it("wrong answer shows red feedback and calls onAnswer with false", () => {
    const onAnswer = vi.fn();
    render(
      <AIPracticeQuestionComponent {...defaultProps} onAnswer={onAnswer} />
    );
    fireEvent.click(screen.getByText("Yell at the person"));
    fireEvent.click(
      screen.getByRole("button", { name: /check answer/i })
    );
    expect(screen.getByText("Not quite")).toBeInTheDocument();
    expect(screen.getByText(mockQuestion.explanation)).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledWith(0, false);
  });

  it("Next Question button calls onNext", () => {
    const onNext = vi.fn();
    render(<AIPracticeQuestionComponent {...defaultProps} onNext={onNext} />);
    fireEvent.click(
      screen.getByText("Take a deep breath and communicate calmly")
    );
    fireEvent.click(
      screen.getByRole("button", { name: /check answer/i })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /next question/i })
    );
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("shows View Results on last question", () => {
    render(
      <AIPracticeQuestionComponent
        {...defaultProps}
        questionIndex={2}
        totalQuestions={3}
      />
    );
    fireEvent.click(
      screen.getByText("Take a deep breath and communicate calmly")
    );
    fireEvent.click(
      screen.getByRole("button", { name: /check answer/i })
    );
    expect(
      screen.getByRole("button", { name: /view results/i })
    ).toBeInTheDocument();
  });
});
