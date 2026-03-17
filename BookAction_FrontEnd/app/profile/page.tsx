"use client";

import { useRouter } from "next/navigation";
import { useModulesOverview, useMedals } from "@/lib/hooks/useApi";
import { useProgressStore } from "@/lib/state/progressStore";
import { useAuthStore } from "@/lib/state/authStore";
import { api } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  BookOpen,
  Star,
  TrendingUp,
  Award,
  User,
} from "lucide-react";
import MedalBadge from "@/components/medal/MedalBadge";

export default function ProfilePage() {
  const router = useRouter();
  const { data: modulesOverview, isLoading } = useModulesOverview();
  const { data: medalsData } = useMedals();
  const { user, logout } = useAuthStore();

  // Access store directly to get current progress state

  const getModuleProgress = useProgressStore(
    (state) => state.getModuleProgress
  );

  const handleLogout = async () => {
    try {
      await api.logout();
      logout();
      useProgressStore.getState().reset();
      router.push("/login");
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  if (isLoading || !modulesOverview) {
    return (
      <div className="max-w-3xl mx-auto p-6 space-y-8">
        <Skeleton className="h-64 w-full rounded-xl" />
        <div className="grid grid-cols-3 gap-4">
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  // Calculate Stats using Store + Static Overview
  const modules = modulesOverview.modules;

  // Calculate total concepts across all modules
  let totalConcepts = 0;
  let completedConcepts = 0;

  modules.forEach((m) => {
    const moduleTotal = m.concepts.length;
    totalConcepts += moduleTotal;

    // Get completion from store helper if available, or manual check
    // The helper returns percentage, so we can back-calculate or just check the concept states directly if we had them.
    // Since store has `getConceptCompletionPercentage`, let's use the raw state for precise counts.
    const progress = getModuleProgress(m.id);
    if (progress) {
      // Count concepts marked as summary viewed (completed) in the store
      const completedInModule = Object.values(progress.concepts).filter(
        (c) => c.summaryViewed
      ).length;
      completedConcepts += completedInModule;
    }
  });

  const overallProgress =
    totalConcepts > 0
      ? Math.round((completedConcepts / totalConcepts) * 100)
      : 0;

  // Medal Collection
  const earnedConceptMedals = (medalsData?.conceptMedals ?? [])
    .filter(m => m.tier !== "NONE")
    .map(m => ({
      id: `concept-${m.conceptId}`,
      name: modules.flatMap(mod => mod.concepts).find(c => c.id === m.conceptId)?.title ?? `Concept ${m.conceptId}`,
      tier: m.tier,
      accuracy: m.accuracy,
    }));

  const earnedModuleMedals = (medalsData?.moduleMedals ?? [])
    .filter(m => m.tier !== "NONE")
    .map(m => ({
      id: `module-${m.moduleId}`,
      name: modules.find(mod => mod.id === m.moduleId)?.title ?? `Module ${m.moduleId}`,
      tier: m.tier,
      accuracy: m.accuracy,
    }));

  const allMedals = [...earnedConceptMedals, ...earnedModuleMedals];
  const totalMedals = allMedals.length;

  return (
    <div className="min-h-screen bg-blue-50/50 p-6 md:p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Profile Header Card */}
        <Card className="bg-white border-blue-100 shadow-sm overflow-hidden rounded-2xl p-8 flex flex-col items-center text-center relative">
          <div className="absolute top-4 right-4">
            <Button
              variant="ghost"
              className="text-slate-500 hover:text-slate-700"
              onClick={handleLogout}
            >
              Log Out
            </Button>
          </div>
          <div className="w-24 h-24 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-500 mb-4">
            <User className="w-12 h-12" />
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900">
            {user?.username || "Your Profile"}
          </h1>
          <p className="text-slate-600 text-lg mt-2">
            {user?.email || "Keep building your relationship skills!"}
          </p>
        </Card>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Total Medals */}
          <Card className="p-6 flex flex-col items-center justify-center text-center border-blue-100 shadow-sm">
            <div className="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center text-amber-500 mb-4 shadow-sm">
              <Award className="w-8 h-8" />
            </div>
            <div className="text-4xl font-bold text-slate-900">{totalMedals}</div>
            <div className="text-slate-500 font-medium">Total Medals</div>
          </Card>

          {/* Lessons Completed */}
          <Card className="p-6 flex flex-col items-center justify-center text-center border-blue-100 shadow-sm">
            <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-500 mb-4 shadow-sm">
              <BookOpen className="w-8 h-8" />
            </div>
            <div className="text-4xl font-bold text-slate-900">
              {completedConcepts}
            </div>
            <div className="text-slate-500 font-medium">Lessons Completed</div>
          </Card>

          {/* Overall Progress */}
          <Card className="p-6 flex flex-col items-center justify-center text-center border-blue-100 shadow-sm">
            <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center text-green-500 mb-4 shadow-sm">
              <Star className="w-8 h-8" fill="currentColor" />
            </div>
            <div className="text-4xl font-bold text-slate-900">
              {overallProgress}%
            </div>
            <div className="text-slate-500 font-medium">Overall Progress</div>
          </Card>
        </div>

        {/* Learning Journey Card */}
        <Card className="p-8 border-blue-100 shadow-sm">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-14 h-14 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-500 shrink-0">
              <TrendingUp className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">
                Your Learning Journey
              </h3>
              <p className="text-slate-500">
                {completedConcepts} of {totalConcepts} lessons completed
              </p>
            </div>
          </div>

          <div className="mb-8">
            <Progress value={overallProgress} className="h-4 bg-blue-100" />
          </div>

          <div className="bg-gradient-to-r from-indigo-50 to-blue-50 rounded-2xl p-6 flex gap-4 items-center border border-indigo-100">
            <div className="w-12 h-12 bg-indigo-200 rounded-xl flex items-center justify-center text-indigo-600 shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900">Keep Going!</h4>
              <p className="text-slate-600 text-sm">
                You&apos;re making great progress!{" "}
                {totalConcepts - completedConcepts} more lessons to go.
              </p>
            </div>
          </div>
        </Card>

        {/* Medal Collection */}
        <Card className="p-8 border-blue-100 shadow-sm">
          <div className="flex items-start gap-4 mb-8">
            <div className="w-14 h-14 bg-amber-100 rounded-2xl flex items-center justify-center text-amber-500 shrink-0">
              <Award className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">
                Medal Collection
              </h3>
              <p className="text-slate-500">
                {totalMedals} medal{totalMedals !== 1 ? "s" : ""} earned
              </p>
            </div>
          </div>

          {allMedals.length === 0 ? (
            <div className="text-center py-8 text-slate-400">
              <p className="text-lg font-medium">No medals yet</p>
              <p className="text-sm mt-1">Complete concepts to earn medals!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {allMedals.map((medal) => (
                <div
                  key={medal.id}
                  className="border-2 rounded-2xl p-6 flex items-center gap-4 bg-amber-50/50 border-amber-200"
                >
                  <MedalBadge tier={medal.tier} accuracy={medal.accuracy} />
                  <div>
                    <h4 className="font-bold text-slate-900">{medal.name}</h4>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
