import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { useUpdateConceptProgress } from "@/lib/hooks/useApi";

vi.mock("@/lib/api/client", () => ({
  default: {
    updateConceptProgress: vi.fn().mockResolvedValue({ success: true }),
  },
}));

describe("useUpdateConceptProgress — medals invalidation", () => {
  it("should invalidate the medals query key when concept progress is updated successfully", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useUpdateConceptProgress(42), {
      wrapper,
    });

    await act(async () => {
      result.current.mutate({ userId: 1, isCompleted: true });
      // Wait for the mutation to settle
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ["medals"] })
    );
  });
});
