"use client";

import { Badge } from "@/components/ui/badge";
import type { CourseDraftStatus } from "@/lib/types/teacher";

const statusConfig: Record<CourseDraftStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  DRAFT: { label: "Draft", variant: "secondary" },
  REVIEW: { label: "In Review", variant: "default" },
  IMAGES_READY: { label: "Images Ready", variant: "outline" },
  PUBLISHED: { label: "Published", variant: "default" },
};

interface CourseStatusBadgeProps {
  status: CourseDraftStatus;
}

export default function CourseStatusBadge({ status }: CourseStatusBadgeProps) {
  const config = statusConfig[status] ?? { label: status, variant: "secondary" as const };
  return <Badge variant={config.variant}>{config.label}</Badge>;
}
