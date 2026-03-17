"use client";

import { ConceptListItem, MedalTier } from "@/lib/types/api";
import { ConceptItem } from "./ConceptItem";

interface ConceptListProps {
  moduleId: number;
  concepts: ConceptListItem[];
  getMedalTier?: (conceptId: number) => MedalTier | undefined;
}

export function ConceptList({ moduleId, concepts, getMedalTier }: ConceptListProps) {
  return (
    <div className="space-y-4">
      {concepts.map((concept, index) => (
        <ConceptItem
          key={concept.id}
          moduleId={moduleId}
          concept={concept}
          index={index}
          medalTier={getMedalTier?.(concept.id)}
        />
      ))}
    </div>
  );
}
