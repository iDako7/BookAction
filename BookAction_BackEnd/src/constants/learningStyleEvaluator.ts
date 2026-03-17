export type LearningStyle = "VISUAL" | "VERBAL" | "SCENARIO";

export interface StyleResult {
  primaryStyle: LearningStyle;
  scores: Record<LearningStyle, number>;
}

/**
 * Pure function: counts occurrences of each style and returns the dominant one.
 * Tie-break: alphabetical order (SCENARIO < VERBAL < VISUAL), so SCENARIO wins ties.
 */
export function evaluateStyle(responses: LearningStyle[]): StyleResult {
  const scores: Record<LearningStyle, number> = {
    VISUAL: 0,
    VERBAL: 0,
    SCENARIO: 0,
  };

  for (const r of responses) {
    scores[r]++;
  }

  const styles: LearningStyle[] = ["SCENARIO", "VERBAL", "VISUAL"];
  let primaryStyle: LearningStyle = "SCENARIO";
  let maxScore = scores.SCENARIO;

  for (const style of styles) {
    if (scores[style] > maxScore) {
      maxScore = scores[style];
      primaryStyle = style;
    }
  }

  return { primaryStyle, scores };
}
