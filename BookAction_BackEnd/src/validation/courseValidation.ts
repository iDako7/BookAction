import { z } from "zod";

const quizSchema = z.object({
  question: z.string().min(1),
  options: z.array(z.string()).min(4).max(4),
  correct_option_index: z.number().int().min(0).max(3),
  explanation: z.string(),
  order_index: z.number().int(),
});

const tutorialSchema = z.object({
  good_story: z.string().min(1),
  good_media_prompt: z.string().min(1),
  bad_story: z.string().min(1),
  bad_media_prompt: z.string().min(1),
  order_index: z.number().int(),
});

const summarySchema = z.object({
  content: z.string().min(1),
  order_index: z.number().int(),
});

const themeSchema = z.object({
  title: z.string().min(1),
  context: z.string(),
  media_prompt: z.string().min(1),
});

const conceptSchema = z.object({
  title: z.string().min(1),
  definition: z.string().min(1),
  why_it_works: z.string().min(1),
  order_index: z.number().int(),
  tutorials: z.array(tutorialSchema),
  quizzes: z
    .array(quizSchema)
    .min(1, "Each concept must have at least 1 quiz")
    .max(2, "Each concept must have at most 2 quizzes"),
  summaries: z.array(summarySchema),
});

export const courseStructureSchema = z.object({
  title: z.string().min(1),
  theme: themeSchema,
  concepts: z.array(conceptSchema).min(2).max(5),
});

export type CourseStructure = z.infer<typeof courseStructureSchema>;

/**
 * Validates AI output before persisting.
 *
 * Uses a discriminated strategy to preserve backward compatibility with V1
 * mocks (no media_prompt in theme) while strictly validating V2-format output:
 *
 * - Always: requires root `title`
 * - V2 (theme has media_prompt): full courseStructureSchema validation
 * - V1 (no media_prompt): minimal structural check only
 *
 * Returns false if the output should be rejected with 502.
 */
export function validateCourseOutput(result: unknown): boolean {
  if (!result || typeof result !== "object") return false;
  const r = result as Record<string, unknown>;

  if (!r.title || typeof r.title !== "string" || r.title.trim() === "") {
    return false;
  }

  const theme = r.theme as Record<string, unknown> | undefined;
  if (theme?.media_prompt !== undefined) {
    return courseStructureSchema.safeParse(result).success;
  }

  // V1 format: minimal structure check
  return z
    .object({ title: z.string().min(1), concepts: z.array(z.unknown()).min(2) })
    .safeParse(result).success;
}
