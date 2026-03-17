"use client";

import { useState } from "react";
import type { AIPracticeQuestion } from "@/lib/types/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { CheckCircle2, XCircle, Circle } from "lucide-react";

interface AIPracticeQuestionProps {
  question: AIPracticeQuestion;
  questionIndex: number;
  totalQuestions: number;
  score: number;
  onAnswer: (questionIndex: number, correct: boolean) => void;
  onNext: () => void;
}

export default function AIPracticeQuestionComponent({
  question,
  questionIndex,
  totalQuestions,
  score,
  onAnswer,
  onNext,
}: AIPracticeQuestionProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const isCorrect =
    isSubmitted && selectedIndex === question.correct_option_index;
  const isLastQuestion = questionIndex === totalQuestions - 1;

  const handleSelect = (index: number) => {
    if (isSubmitted) return;
    setSelectedIndex(index);
  };

  const handleSubmit = () => {
    if (selectedIndex === null) return;
    setIsSubmitted(true);
    const correct = selectedIndex === question.correct_option_index;
    onAnswer(questionIndex, correct);
  };

  return (
    <div className="min-h-screen bg-blue-50/50 p-6 md:p-8">
      <div className="max-w-3xl mx-auto">
        {/* Progress Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-purple-200 text-purple-700 rounded-xl flex items-center justify-center font-bold text-xl shadow-sm">
              {questionIndex + 1}
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">
                Question {questionIndex + 1} of {totalQuestions}
              </h2>
              <p className="text-sm text-slate-500">
                Score: {score}/{totalQuestions}
              </p>
            </div>
          </div>

          <div className="hidden md:block w-48 h-3 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-purple-400 transition-all duration-500"
              style={{
                width: `${((questionIndex + 1) / totalQuestions) * 100}%`,
              }}
            />
          </div>
        </div>

        <Card className="bg-white border-purple-100 shadow-sm overflow-hidden rounded-2xl">
          <div className="p-6 md:p-8 space-y-8">
            {/* Question Text */}
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 leading-relaxed">
              {question.question}
            </h1>

            {/* Options */}
            <div className="space-y-3">
              {question.options.map((option, index) => {
                const isSelected = selectedIndex === index;

                let stateStyles =
                  "border-slate-200 hover:border-purple-300 hover:bg-purple-50/30";
                let labelStyles =
                  "bg-white border-slate-300 text-slate-500";

                if (isSelected && !isSubmitted) {
                  stateStyles =
                    "border-purple-500 bg-purple-50 ring-1 ring-purple-500";
                  labelStyles = "bg-purple-500 text-white border-purple-500";
                }

                if (isSubmitted) {
                  const isCorrectOption =
                    index === question.correct_option_index;
                  const isWrongSelection = isSelected && !isCorrectOption;

                  if (isCorrectOption) {
                    stateStyles = isSelected
                      ? "border-green-500 bg-green-50 ring-1 ring-green-500"
                      : "border-green-400 bg-white border-dashed";
                    labelStyles = "bg-green-500 text-white border-green-500";
                  } else if (isWrongSelection) {
                    stateStyles =
                      "border-red-500 bg-red-50 ring-1 ring-red-500";
                    labelStyles = "bg-red-500 text-white border-red-500";
                  } else {
                    stateStyles = "opacity-50 grayscale";
                  }
                }

                return (
                  <button
                    key={index}
                    onClick={() => handleSelect(index)}
                    disabled={isSubmitted}
                    className={cn(
                      "w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-4 group",
                      stateStyles
                    )}
                  >
                    <div className="shrink-0">
                      <div
                        className={cn(
                          "w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold border transition-colors",
                          labelStyles
                        )}
                      >
                        {String.fromCharCode(65 + index)}
                      </div>
                    </div>
                    <span className="font-medium text-slate-700 text-lg flex-1">
                      {option}
                    </span>
                    <div className="shrink-0">
                      {isSubmitted &&
                        index === question.correct_option_index && (
                          <CheckCircle2 className="w-6 h-6 text-green-500" />
                        )}
                      {isSubmitted &&
                        isSelected &&
                        index !== question.correct_option_index && (
                          <XCircle className="w-6 h-6 text-red-500" />
                        )}
                      {!isSubmitted && !isSelected && (
                        <Circle className="w-5 h-5 text-slate-300" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Feedback Section */}
            {isSubmitted && (
              <div
                className={cn(
                  "rounded-2xl p-6 border-2 flex gap-4",
                  isCorrect
                    ? "bg-green-50 border-green-100 text-green-900"
                    : "bg-red-50 border-red-100 text-red-900"
                )}
              >
                <div className="text-3xl shrink-0">
                  {isCorrect ? "🎉" : "❌"}
                </div>
                <div className="space-y-2">
                  <h3 className="font-bold">
                    {isCorrect ? "Correct!" : "Not quite"}
                  </h3>
                  <p className="text-lg leading-relaxed">
                    {question.explanation}
                  </p>
                </div>
              </div>
            )}

            {/* Action Button */}
            <div className="pt-4">
              {!isSubmitted ? (
                <Button
                  onClick={handleSubmit}
                  disabled={selectedIndex === null}
                  className="w-full bg-gradient-to-b from-purple-400 to-purple-500 hover:from-purple-500 hover:to-purple-600 text-white text-lg font-semibold h-14 rounded-xl shadow-lg shadow-purple-200 transition-all hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-50 disabled:shadow-none disabled:translate-y-0"
                >
                  Check Answer
                </Button>
              ) : (
                <Button
                  onClick={onNext}
                  className="w-full bg-gradient-to-b from-purple-400 to-purple-500 hover:from-purple-500 hover:to-purple-600 text-white text-lg font-semibold h-14 rounded-xl shadow-lg shadow-purple-200 transition-all hover:shadow-xl hover:-translate-y-0.5"
                >
                  {isLastQuestion ? "View Results →" : "Next Question →"}
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
