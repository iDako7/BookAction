"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";

interface AIPracticeErrorProps {
  onRetry: () => void;
  rateLimitSeconds?: number;
}

export default function AIPracticeError({
  onRetry,
  rateLimitSeconds,
}: AIPracticeErrorProps) {
  const [countdown, setCountdown] = useState(rateLimitSeconds ?? 0);

  useEffect(() => {
    if (!rateLimitSeconds || rateLimitSeconds <= 0) return;
    setCountdown(rateLimitSeconds);

    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [rateLimitSeconds]);

  const isRateLimited = rateLimitSeconds !== undefined && rateLimitSeconds > 0;
  const minutes = Math.ceil(countdown / 60);

  return (
    <div className="min-h-screen bg-blue-50/50 p-6 md:p-8 flex items-center justify-center">
      <Card className="max-w-md w-full bg-white border-red-100 shadow-sm rounded-2xl p-8 text-center space-y-6">
        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
          <AlertCircle className="w-8 h-8 text-red-500" />
        </div>

        {isRateLimited ? (
          <>
            <h2 className="text-xl font-bold text-slate-900">
              Practice limit reached
            </h2>
            <p className="text-slate-600">
              Try again in {minutes} {minutes === 1 ? "minute" : "minutes"}.
            </p>
          </>
        ) : (
          <>
            <h2 className="text-xl font-bold text-slate-900">
              Couldn&apos;t generate questions
            </h2>
            <p className="text-slate-600">
              Something went wrong. Please try again.
            </p>
          </>
        )}

        <Button
          onClick={onRetry}
          disabled={isRateLimited && countdown > 0}
          className="w-full bg-gradient-to-b from-blue-400 to-sky-400 hover:from-blue-500 hover:to-sky-500 text-white font-semibold h-12 rounded-xl shadow-lg shadow-blue-200 disabled:opacity-50"
        >
          Try Again
        </Button>
      </Card>
    </div>
  );
}
