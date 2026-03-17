import { LearningStyle } from "../../generated/prisma/client.js";
import { createAIProvider } from "./ai/AIProviderFactory.js";
import type { AIMessage } from "./ai/AIProvider.js";
import { LearningProfileRepository } from "../repositories/LearningProfileRepository.js";
import { PracticeCacheRepository, PracticeQuestion } from "../repositories/PracticeCacheRepository.js";
import { ConceptRepository, ConceptWithQuizzes } from "../repositories/ConceptRepository.js";
import { EmbeddingRepository, SimilarChunk } from "../repositories/EmbeddingRepository.js";
import { AppError } from "../utils/errors.js";

export function buildPracticePromptMessages(
  concept: ConceptWithQuizzes,
  chunks: SimilarChunk[],
  learningStyle: LearningStyle
): AIMessage[] {
  const systemMsg: AIMessage = {
    role: "system",
    content: `You are an educational AI that generates practice quiz questions for grades 5–12 students (ages 10–17).
Generate exactly 3 multiple-choice questions about the given concept, tailored for a ${learningStyle} learner.
Use age-appropriate language, examples, and scenarios. Avoid adult themes or situations students wouldn't relate to.
Return a JSON array (not an object) with exactly 3 items. Each item must have:
- question: string
- options: array of exactly 3 strings
- correct_option_index: number (0, 1, or 2)
- explanation: string`,
  };

  let userContent: string;
  if (chunks.length > 0) {
    // RAG path: use retrieved chunks with labels
    const chunkSections = chunks.map((c) => `[${c.chunk_type}]\n${c.content}`).join("\n\n");
    userContent = `Generate 3 practice questions for this concept:\nTitle: ${concept.title}\n\nContext:\n${chunkSections}`;
  } else {
    // Fallback path: use definition + why_it_works directly
    userContent = `Generate 3 practice questions for this concept:\nTitle: ${concept.title}\nDefinition: ${concept.definition}\nWhy it works: ${concept.why_it_works}`;
  }

  return [systemMsg, { role: "user", content: userContent }];
}

export class PracticeGeneratorService {
  constructor(
    private profileRepo: LearningProfileRepository,
    private cacheRepo: PracticeCacheRepository,
    private conceptRepo: ConceptRepository,
    private embeddingRepo: EmbeddingRepository
  ) {}

  async generatePractice(
    conceptId: number,
    userId: number
  ): Promise<{ questions: PracticeQuestion[] }> {
    // 1. Verify concept exists
    const concept = await this.conceptRepo.findWithQuizzes(conceptId);
    if (!concept) {
      throw new AppError("Concept not found", 404);
    }

    // 2. Get user's learning style (default to VISUAL if no profile)
    const profile = await this.profileRepo.findByUserId(userId);
    const learningStyle: LearningStyle = profile
      ? (profile.primaryStyle as LearningStyle)
      : LearningStyle.VISUAL;

    // 3. Check cache
    const cached = await this.cacheRepo.findValid(conceptId, learningStyle);
    if (cached) {
      return { questions: cached };
    }

    // 4. Call AI (factory reads env per request — supports mock/mock-failing)
    const aiProvider = createAIProvider();

    try {
      // RAG query: only build query vector when provider supports embeddings
      let chunks: SimilarChunk[] = [];
      if (aiProvider.generateEmbedding) {
        const query = `${learningStyle} practice questions for ${concept.title}`;
        const queryVector = await aiProvider.generateEmbedding(query);
        chunks = await this.embeddingRepo.findSimilarChunks(conceptId, queryVector, 4);
      }
      const messages = buildPracticePromptMessages(concept, chunks, learningStyle);

      const questions = await aiProvider.completeJSON<PracticeQuestion[]>(messages);

      // 5. Store in cache
      await this.cacheRepo.upsert(conceptId, learningStyle, questions);

      return { questions };
    } catch (_err) {
      // 6. Fallback: return existing quiz records for this concept
      const fallbackQuestions: PracticeQuestion[] = concept.quizzes.map((q) => ({
        question: q.question,
        options: (q.options as string[]),
        correct_option_index: q.correct_option_index[0] ?? 0,
        explanation: q.explanation,
      }));

      return { questions: fallbackQuestions };
    }
  }
}
