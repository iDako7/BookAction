import { PrismaClient } from "../../generated/prisma/client.js";

export interface SimilarChunk {
  id: number;
  concept_id: number;
  chunk_type: string;
  content: string;
  distance: number;
}

export class EmbeddingRepository {
  constructor(private prisma: PrismaClient) {}

  async upsertChunk(
    conceptId: number,
    chunkType: string,
    content: string,
    embedding: number[]
  ): Promise<void> {
    const vectorStr = `[${embedding.join(",")}]`;
    await this.prisma.$executeRaw`
      INSERT INTO concept_embeddings (concept_id, chunk_type, content, embedding, updated_at)
      VALUES (${conceptId}, ${chunkType}, ${content}, ${vectorStr}::vector, NOW())
      ON CONFLICT (concept_id, chunk_type)
      DO UPDATE SET content = EXCLUDED.content, embedding = EXCLUDED.embedding, updated_at = NOW()
    `;
  }

  async findSimilarChunks(
    conceptId: number,
    queryEmbedding: number[],
    topK: number
  ): Promise<SimilarChunk[]> {
    const vectorStr = `[${queryEmbedding.join(",")}]`;
    return this.prisma.$queryRaw<SimilarChunk[]>`
      SELECT id, concept_id, chunk_type, content,
             (embedding <=> ${vectorStr}::vector) AS distance
      FROM concept_embeddings
      WHERE concept_id = ${conceptId}
      ORDER BY embedding <=> ${vectorStr}::vector
      LIMIT ${topK}
    `;
  }
}
