import type { MedalTier } from "@/lib/types/api";

interface MedalBadgeProps {
  tier: MedalTier;
  accuracy?: number;
  variant?: "default" | "compact";
}

const tierConfig = {
  GOLD: { label: "Gold", className: "bg-yellow-100 text-yellow-800 border-yellow-300" },
  SILVER: { label: "Silver", className: "bg-gray-100 text-gray-700 border-gray-300" },
  BRONZE: { label: "Bronze", className: "bg-orange-100 text-orange-800 border-orange-300" },
} as const;

export default function MedalBadge({ tier, accuracy, variant = "default" }: MedalBadgeProps) {
  if (tier === "NONE") return null;

  const { label, className } = tierConfig[tier];
  const isCompact = variant === "compact";

  return (
    <span
      className={`inline-flex items-center gap-1 border rounded-full font-medium ${className} ${
        isCompact ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      }`}
    >
      {label}
      {accuracy !== undefined && (
        <span>{Math.round(accuracy * 100)}%</span>
      )}
    </span>
  );
}
