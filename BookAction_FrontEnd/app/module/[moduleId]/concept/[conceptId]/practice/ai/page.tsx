"use client";

import { use, useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { useGenerateAIPractice } from "@/lib/hooks/useApi";
import { useAuthStore } from "@/lib/state/authStore";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import AIPracticeLoading from "@/components/practice/AIPracticeLoading";
import AIPracticeError from "@/components/practice/AIPracticeError";
import AIPracticeQuestionComponent from "@/components/practice/AIPracticeQuestion";
import type { AIPracticeQuestion } from "@/lib/types/api";
import { CheckCircle } from "lucide-react";

interface PageProps {
  params: Promise<{
    moduleId: string;
    conceptId: string;
  }>;
}

type PageState = "generating" | "answering" | "error" | "complete";

export default function AIPracticePage({ params }: PageProps) {
  const { moduleId, conceptId } = use(params);
  const numericConceptId = parseInt(conceptId, 10);
  const router = useRouter();
  const userId = useAuthStore((state) => state.user?.id);

  const generateMutation = useGenerateAIPractice();
  const mutateRef = useRef(generateMutation.mutateAsync);
  mutateRef.current = generateMutation.mutateAsync;

  const [pageState, setPageState] = useState<PageState>("generating");
  const [questions, setQuestions] = useState<AIPracticeQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number | undefined>(
    undefined
  );

  const generate = useCallback(async () => {
    if (!userId) return;
    setPageState("generating");
    setRateLimitSeconds(undefined);
    try {
      const result = await mutateRef.current({
        conceptId: numericConceptId,
        userId,
      });
      if (!result.questions || result.questions.length === 0) {
        setPageState("error");
        return;
      }
      setQuestions(result.questions);
      setCurrentQuestionIndex(0);
      setScore(0);
      setPageState("answering");
    } catch (err: unknown) {
      const response = (err as { response?: { status?: number; headers?: Record<string, string> } })?.response;
      if (response?.status === 429) {
        const retryAfter = response.headers?.["retry-after"];
        setRateLimitSeconds(retryAfter ? parseInt(retryAfter, 10) : 60);
      }
      setPageState("error");
    }
  }, [numericConceptId, userId]);

  useEffect(() => {
    generate();
  }, [generate]);

  if (!userId) {
    router.replace("/login");
    return null;
  }

  const handleAnswer = (_questionIndex: number, correct: boolean) => {
    if (correct) {
      setScore((prev) => prev + 1);
    }
  };

  const handleNext = () => {
    if (currentQuestionIndex >= questions.length - 1) {
      setPageState("complete");
    } else {
      setCurrentQuestionIndex((prev) => prev + 1);
    }
  };

  if (pageState === "generating") {
    return <AIPracticeLoading />;
  }

  if (pageState === "error") {
    return (
      <AIPracticeError
        onRetry={generate}
        rateLimitSeconds={rateLimitSeconds}
      />
    );
  }

  if (pageState === "complete") {
    return (
      <div className="min-h-screen bg-blue-50/50 p-6 md:p-8 flex items-center justify-center">
        <Card className="max-w-md w-full bg-white border-purple-100 shadow-sm rounded-2xl relative overflow-visible">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
            <div className="w-20 h-20 bg-purple-500 rounded-full flex items-center justify-center shadow-lg ring-8 ring-white">
              <CheckCircle className="w-10 h-10 text-white" strokeWidth={3} />
            </div>
          </div>

          <div className="pt-16 pb-8 px-8 text-center space-y-6">
            <h1 className="text-2xl font-extrabold text-slate-900">
              AI Practice Complete!
            </h1>
            <div className="bg-purple-50 rounded-2xl p-6 space-y-2">
              <p className="text-4xl font-bold text-purple-600">
                {score}/{questions.length}
              </p>
              <p className="text-slate-600">questions correct</p>
            </div>
            <Button
              onClick={() =>
                router.push(
                  `/module/${moduleId}/concept/${conceptId}/summary`
                )
              }
              className="w-full bg-gradient-to-b from-purple-400 to-purple-500 hover:from-purple-500 hover:to-purple-600 text-white text-lg font-semibold h-14 rounded-xl shadow-lg shadow-purple-200 transition-all hover:shadow-xl hover:-translate-y-0.5"
            >
              Back to Summary
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // pageState === "answering"
  const currentQuestion = questions[currentQuestionIndex];
  return (
    <AIPracticeQuestionComponent
      key={currentQuestionIndex}
      question={currentQuestion}
      questionIndex={currentQuestionIndex}
      totalQuestions={questions.length}
      score={score}
      onAnswer={handleAnswer}
      onNext={handleNext}
    />
  );
}
