import { PrismaClient, MedalTier } from "../../generated/prisma/client.js";
import type { MedalSummaryDTO } from "../dtos/response/MedalDTO.js";

/** Numeric rank for each tier — used to enforce the never-downgrade rule */
const TIER_RANK: Record<MedalTier, number> = {
  NONE: 0,
  BRONZE: 1,
  SILVER: 2,
  GOLD: 3,
};

export class MedalRepository {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Generic upsert-if-higher helper. Finds existing medal; skips if current
   * tier is equal or higher; otherwise upserts. Uses find-then-upsert rather
   * than a raw conditional UPDATE — acceptable for a single-instance app.
   */
  private async _upsertMedalIfHigher<
    W extends Record<string, unknown>,
    C extends Record<string, unknown>,
  >(
    model: {
      findUnique: (args: { where: W; select: { tier: true } }) => Promise<{ tier: MedalTier } | null>;
      upsert: (args: { where: W; create: C & { tier: MedalTier; accuracy: number }; update: { tier: MedalTier; accuracy: number } }) => Promise<unknown>;
    },
    where: W,
    createData: C,
    tier: MedalTier,
    accuracy: number
  ): Promise<void> {
    const existing = await model.findUnique({ where, select: { tier: true } });

    if (existing && TIER_RANK[existing.tier] >= TIER_RANK[tier]) {
      return;
    }

    await model.upsert({
      where,
      create: { ...createData, tier, accuracy },
      update: { tier, accuracy },
    });
  }

  /**
   * Upsert a concept medal — upgrade only.
   * If an existing medal has an equal or higher tier, this is a no-op.
   */
  async upsertConceptMedal(
    userId: number,
    conceptId: number,
    tier: MedalTier,
    accuracy: number
  ): Promise<void> {
    await this._upsertMedalIfHigher(
      this.prisma.user_concept_medal as any,
      { user_id_concept_id: { user_id: userId, concept_id: conceptId } },
      { user_id: userId, concept_id: conceptId },
      tier,
      accuracy
    );
  }

  /**
   * Upsert a module medal — upgrade only.
   */
  async upsertModuleMedal(
    userId: number,
    moduleId: number,
    tier: MedalTier,
    accuracy: number
  ): Promise<void> {
    await this._upsertMedalIfHigher(
      this.prisma.user_module_medal as any,
      { user_id_module_id: { user_id: userId, module_id: moduleId } },
      { user_id: userId, module_id: moduleId },
      tier,
      accuracy
    );
  }

  /**
   * Returns all concept + module medals for a user, formatted as DTOs.
   */
  async findUserMedals(userId: number): Promise<MedalSummaryDTO> {
    const [conceptMedals, moduleMedals] = await Promise.all([
      this.prisma.user_concept_medal.findMany({
        where: { user_id: userId },
        select: { concept_id: true, tier: true, accuracy: true },
      }),
      this.prisma.user_module_medal.findMany({
        where: { user_id: userId },
        select: { module_id: true, tier: true, accuracy: true },
      }),
    ]);

    return {
      conceptMedals: conceptMedals.map((m) => ({
        conceptId: m.concept_id,
        tier: m.tier,
        accuracy: m.accuracy,
      })),
      moduleMedals: moduleMedals.map((m) => ({
        moduleId: m.module_id,
        tier: m.tier,
        accuracy: m.accuracy,
      })),
    };
  }

  /**
   * Compute average quiz score for a user on a given concept.
   * Returns 0 if no responses exist.
   *
   * Each user_response.answer is JSON: { userAnswerIndices, correctOptionIndices, score }
   * We fetch the records and average the score field in-memory (since Prisma can't
   * aggregate inside JSON columns directly).
   */
  async getConceptAvgAccuracy(
    userId: number,
    conceptId: number
  ): Promise<number> {
    // Get all quiz IDs that belong to this concept
    const quizzes = await this.prisma.quiz.findMany({
      where: { concept_id: conceptId },
      select: { id: true },
    });

    if (quizzes.length === 0) return 0;

    // For each quiz, get only the LATEST response (by created_at desc)
    const latestResponses = await Promise.all(
      quizzes.map((q) =>
        this.prisma.user_response.findFirst({
          where: {
            user_id: userId,
            quiz_id: q.id,
          },
          orderBy: { created_at: "desc" },
          select: { answer: true },
        })
      )
    );

    // Extract scores from JSON and average them
    const scores = latestResponses
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .map((r) => {
        const answer = r.answer as { score?: number } | null;
        return typeof answer?.score === "number" ? answer.score : null;
      })
      .filter((s): s is number => s !== null);

    if (scores.length === 0) return 0;

    const total = scores.reduce((sum, s) => sum + s, 0);
    return total / scores.length;
  }

  /**
   * Returns all concept IDs belonging to a module.
   */
  async getConceptIdsByModule(moduleId: number): Promise<number[]> {
    const concepts = await this.prisma.concept.findMany({
      where: { module_id: moduleId },
      select: { id: true },
    });
    return concepts.map((c) => c.id);
  }

  /**
   * Returns the module_id for a given concept.
   */
  async getModuleIdForConcept(conceptId: number): Promise<number | null> {
    const concept = await this.prisma.concept.findUnique({
      where: { id: conceptId },
      select: { module_id: true },
    });
    return concept?.module_id ?? null;
  }

  /**
   * Count how many of the given concepts are marked completed by the user
   * in user_concept_progress.
   */
  async countCompletedConcepts(
    userId: number,
    conceptIds: number[]
  ): Promise<number> {
    return this.prisma.user_concept_progress.count({
      where: {
        user_id: userId,
        concept_id: { in: conceptIds },
        completed: true,
      },
    });
  }

  /**
   * Fetch existing concept medals for a user on a set of concepts.
   * Used to calculate module medal accuracy (avg of concept medal accuracies).
   */
  async getConceptMedalsForConcepts(
    userId: number,
    conceptIds: number[]
  ): Promise<{ accuracy: number }[]> {
    return this.prisma.user_concept_medal.findMany({
      where: {
        user_id: userId,
        concept_id: { in: conceptIds },
      },
      select: { accuracy: true },
    });
  }
}
