import { Skeleton } from "@/components/ui/skeleton";

export default function AIPracticeLoading() {
  return (
    <div className="max-w-3xl mx-auto p-6 space-y-8">
      <p className="text-center text-lg text-slate-500 font-medium">
        Generating personalized questions...
      </p>
      <Skeleton className="h-8 w-3/4 mx-auto rounded-xl" />
      <div className="space-y-3">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
      <Skeleton className="h-14 w-full rounded-xl" />
    </div>
  );
}
