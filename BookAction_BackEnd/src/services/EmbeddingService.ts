import { PrismaClient } from "../../generated/prisma/client.js";
import { EmbeddingRepository } from "../repositories/EmbeddingRepository.js";
import { ConceptRepository } from "../repositories/ConceptRepository.js";
import { createAIProvider } from "./ai/AIProviderFactory.js";
import { AppError } from "../utils/errors.js";

export class EmbeddingService {
  constructor(
    private embeddingRepo: EmbeddingRepository,
    private conceptRepo: ConceptRepository,
    private prisma: PrismaClient
  ) {}

  async embedConcept(conceptId: number): Promise<void> {
    const concept = await this.conceptRepo.findWithTutorialAndSummary(conceptId);
    if (!concept) {
      throw new AppError(`Concept ${conceptId} not found`, 404);
    }

    const provider = createAIProvider();

    // Build chunks from concept fields
    const chunks: Array<{ chunkType: string; content: string }> = [
      { chunkType: "definition", content: concept.definition },
      { chunkType: "why_it_works", content: concept.why_it_works },
    ];

    // Add tutorial chunks if tutorials exist
    if (concept.tutorials && concept.tutorials.length > 0) {
      const tutorial = concept.tutorials[0]!; // Use first tutorial
      chunks.push({ chunkType: "tutorial_good", content: tutorial.good_story });
      chunks.push({ chunkType: "tutorial_bad", content: tutorial.bad_story });
    }

    // Add summary chunk if summary exists
    if (concept.summary) {
      chunks.push({ chunkType: "summary", content: concept.summary.summary_content });
    }

    // Generate embeddings and upsert
    if (!provider.generateEmbedding) {
      throw new AppError("AI provider does not support embeddings", 500);
    }
    for (const chunk of chunks) {
      const embedding = await provider.generateEmbedding(chunk.content);
      await this.embeddingRepo.upsertChunk(conceptId, chunk.chunkType, chunk.content, embedding);
    }
  }

  async embedModule(moduleId: number): Promise<void> {
    const module = await this.prisma.module.findFirst({ where: { id: moduleId } });
    if (!module) {
      throw new AppError(`Module ${moduleId} not found`, 404);
    }

    const concepts = await this.prisma.concept.findMany({
      where: { module_id: moduleId },
      select: { id: true },
    });

    for (const concept of concepts) {
      await this.embedConcept(concept.id);
    }
  }
}
