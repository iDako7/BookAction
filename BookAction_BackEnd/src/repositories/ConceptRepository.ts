import { PrismaClient, Prisma } from "../../generated/prisma/client.js";
import { AnswerToQuizDTO } from "../dtos/request/AnswerToQuizDTO.js";

/** Concept with tutorial relation included */
export type ConceptWithTutorial = Prisma.ConceptGetPayload<{
  include: { tutorials: true };
}>;

/** Concept with quizzes relation included */
export type ConceptWithQuizzes = Prisma.ConceptGetPayload<{
  include: { quizzes: true };
}>;

/** Concept with summary relation included */
export type ConceptWithSummary = Prisma.ConceptGetPayload<{
  include: { summary: true };
}>;

/** Concept with tutorials and summary relations included */
export type ConceptWithTutorialAndSummary = Prisma.ConceptGetPayload<{
  include: { tutorials: true; summary: true };
}>;

/** Maps relation names to their corresponding Prisma payload types */
export type ConceptRelationMap = {
  tutorial: ConceptWithTutorial;
  quizzes: ConceptWithQuizzes;
  summary: ConceptWithSummary;
  tutorialAndSummary: ConceptWithTutorialAndSummary;
};

/** Valid relation types for Concept queries */
export type ConceptSubTypes = keyof ConceptRelationMap;

/**
 * Repository for Concept entity data access operations.
 * Provides methods to fetch concepts with specific relations.
 */
export class ConceptRepository {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Finds a concept by ID with tutorial relation included.
   * @param conceptId - The concept ID to search for
   * @returns Concept with tutorial or null if not found
   */
  async findWithTutorial(
    conceptId: number
  ): Promise<ConceptWithTutorial | null> {
    return this.prisma.concept.findFirst({
      where: { id: conceptId },
      include: { tutorials: true },
    });
  }

  /**
   * Finds a concept by ID with quizzes relation included.
   * @param conceptId - The concept ID to search for
   * @returns Concept with quizzes or null if not found
   */
  async findWithQuizzes(conceptId: number): Promise<ConceptWithQuizzes | null> {
    return this.prisma.concept.findFirst({
      where: { id: conceptId },
      include: { quizzes: true },
    });
  }

  /**
   * Finds a concept by ID with summary relation included.
   * @param conceptId - The concept ID to search for
   * @returns Concept with summary or null if not found
   */
  async findWithSummary(conceptId: number): Promise<ConceptWithSummary | null> {
    return this.prisma.concept.findFirst({
      where: { id: conceptId },
      include: { summary: true },
    });
  }

  /**
   * Saves a quiz answer submission as a new record.
   * Each submission creates a unique record to maintain complete history.
   * @param data - The quiz answer data from the user
   * @returns The created user_response record
   */
  async saveQuizAnswersToDB(data: AnswerToQuizDTO) {
    return this.prisma.user_response.create({
      data: {
        quiz_id: data.quizId,
        user_id: data.userId,
        response_type: data.responseType,
        answer: data.answer as unknown as Prisma.InputJsonValue, // this allow us to transfer answer into prisma json. Setting type as unknown will allow us transfer datatype.
        is_correct: data.isCorrect ?? null,
        time_spent: data.timeSpentSeconds ?? null,
      },
    });
  }

  /**
   * Finds a concept by ID with tutorials and summary relations included.
   * @param conceptId - The concept ID to search for
   * @returns Concept with tutorials and summary or null if not found
   */
  async findWithTutorialAndSummary(
    conceptId: number
  ): Promise<ConceptWithTutorialAndSummary | null> {
    return this.prisma.concept.findFirst({
      where: { id: conceptId },
      include: { tutorials: true, summary: true },
    });
  }

  /**
   * Finds the correct answer index(es) and question type for a quiz.
   * @param quizId - The quiz ID to search for
   * @returns Object with standardAnswer and realQuizType, or null if quiz not found
   */
  async findQuizAnswer(
    quizId: number
  ): Promise<{ standardAnswer: number[]; realQuizType: string } | null> {
    const quiz = await this.prisma.quiz.findFirst({
      where: { id: quizId },
      select: { correct_option_index: true, question_type: true },
    });

    return quiz
      ? {
          standardAnswer: quiz.correct_option_index,
          realQuizType: quiz.question_type,
        }
      : null;
  }
}
