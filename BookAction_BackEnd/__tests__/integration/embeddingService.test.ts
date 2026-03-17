/**
 * Integration tests for RAG Phase 2 — Session 2 (Phases C, D, E)
 *
 * Group C: EmbeddingRepository — upsertChunk, findSimilarChunks
 * Group D: EmbeddingService — embedConcept, embedModule
 * Group E: Backfill Script — runBackfill
 */
import { prisma } from "../../tests/setup.js";
import { EmbeddingRepository } from "../../src/repositories/EmbeddingRepository.js";
import { EmbeddingService } from "../../src/services/EmbeddingService.js";
import { ConceptRepository } from "../../src/repositories/ConceptRepository.js";
import { runBackfill } from "../../scripts/embedBackfill.js";
import { AppError } from "../../src/utils/errors.js";

// Use mock provider so no real API calls happen
process.env.AI_PROVIDER = "mock";

// ---------------------------------------------------------------------------
// Shared test fixtures
// ---------------------------------------------------------------------------
let moduleId: number;
let concept1Id: number;
let concept2Id: number;

beforeAll(async () => {
  const mod = await prisma.module.create({
    data: {
      title: "Embed Service Test Module",
      description: "Module for embedding service tests",
      order_index: 9998,
      is_published: false,
    },
  });
  moduleId = mod.id;

  // Concept 1 "Full Concept" — has tutorial + summary
  const concept1 = await prisma.concept.create({
    data: {
      module_id: moduleId,
      order_index: 1,
      title: "Full Concept",
      definition: "Full concept definition",
      why_it_works: "Full concept why it works",
    },
  });
  concept1Id = concept1.id;

  await prisma.tutorial.create({
    data: {
      concept_id: concept1Id,
      order_index: 1,
      good_story: "Good tutorial story",
      good_media_url: "",
      bad_story: "Bad tutorial story",
      bad_media_url: "",
    },
  });

  await prisma.summary.create({
    data: {
      concept_id: concept1Id,
      order_index: 1,
      summary_content: "Summary of full concept",
      next_chapter_intro: "Next chapter",
    },
  });

  // Concept 2 "Sparse Concept" — no tutorial, no summary
  const concept2 = await prisma.concept.create({
    data: {
      module_id: moduleId,
      order_index: 2,
      title: "Sparse Concept",
      definition: "Sparse concept definition",
      why_it_works: "Sparse concept why it works",
    },
  });
  concept2Id = concept2.id;
});

afterAll(async () => {
  // Cascade deletes handle concepts, embeddings, tutorials, summaries
  await prisma.module.delete({ where: { id: moduleId } }).catch(() => null);
});

// ---------------------------------------------------------------------------
// Group C: EmbeddingRepository
// ---------------------------------------------------------------------------
describe("Group C: EmbeddingRepository", () => {
  const repo = new EmbeddingRepository(prisma);

  afterEach(async () => {
    await prisma.$executeRaw`DELETE FROM concept_embeddings WHERE concept_id = ${concept1Id} OR concept_id = ${concept2Id}`;
  });

  it("C1: upsertChunk inserts new row", async () => {
    await repo.upsertChunk(concept1Id, "definition", "test content", new Array(1536).fill(0));

    const rows = await prisma.$queryRaw<
      Array<{ concept_id: number; chunk_type: string; content: string }>
    >`
      SELECT concept_id, chunk_type, content FROM concept_embeddings WHERE concept_id = ${concept1Id}
    `;

    expect(rows).toHaveLength(1);
    expect(rows[0].concept_id).toBe(concept1Id);
    expect(rows[0].chunk_type).toBe("definition");
    expect(rows[0].content).toBe("test content");
  });

  it("C2: upsertChunk updates on conflict", async () => {
    await repo.upsertChunk(concept1Id, "definition", "original", new Array(1536).fill(0));
    await repo.upsertChunk(concept1Id, "definition", "updated", new Array(1536).fill(0));

    const rows = await prisma.$queryRaw<Array<{ content: string }>>`
      SELECT content FROM concept_embeddings WHERE concept_id = ${concept1Id} AND chunk_type = 'definition'
    `;

    expect(rows).toHaveLength(1);
    expect(rows[0].content).toBe("updated");
  });

  it("C3: findSimilarChunks returns ordered by cosine distance", async () => {
    const dim = 1536;
    const vecA = new Array(dim).fill(0);
    vecA[0] = 1; // [1,0,0,...]
    const vecB = new Array(dim).fill(0);
    vecB[1] = 1; // [0,1,0,...]
    const queryVec = new Array(dim).fill(0);
    queryVec[0] = 0.9;
    queryVec[1] = 0.1; // closer to vecA

    await repo.upsertChunk(concept1Id, "definition", "chunk A", vecA);
    await repo.upsertChunk(concept1Id, "why_it_works", "chunk B", vecB);

    const results = await repo.findSimilarChunks(concept1Id, queryVec, 10);

    expect(results.length).toBe(2);
    expect(results[0].content).toBe("chunk A"); // closer to query
    expect(results[1].content).toBe("chunk B");
    expect(results[0].distance).toBeLessThan(results[1].distance);
  });

  it("C4: findSimilarChunks respects topK", async () => {
    const dim = 1536;
    const vec1 = new Array(dim).fill(0);
    vec1[0] = 1;
    const vec2 = new Array(dim).fill(0);
    vec2[1] = 1;
    const vec3 = new Array(dim).fill(0);
    vec3[2] = 1;

    await repo.upsertChunk(concept1Id, "definition", "c1", vec1);
    await repo.upsertChunk(concept1Id, "why_it_works", "c2", vec2);
    await repo.upsertChunk(concept1Id, "summary", "c3", vec3);

    const queryVec = new Array(dim).fill(0);
    queryVec[0] = 1;
    const results = await repo.findSimilarChunks(concept1Id, queryVec, 2);

    expect(results).toHaveLength(2);
  });

  it("C5: findSimilarChunks filters by conceptId", async () => {
    const dim = 1536;
    const vec = new Array(dim).fill(0);
    vec[0] = 1;

    await repo.upsertChunk(concept1Id, "definition", "concept1 chunk", vec);
    await repo.upsertChunk(concept2Id, "definition", "concept2 chunk", vec);

    const results = await repo.findSimilarChunks(concept1Id, vec, 10);

    expect(results.every((r) => r.concept_id === concept1Id)).toBe(true);
  });

  it("C6: findSimilarChunks returns [] when no embeddings", async () => {
    const dim = 1536;
    const queryVec = new Array(dim).fill(0);
    queryVec[0] = 1;

    const results = await repo.findSimilarChunks(concept1Id, queryVec, 10);

    expect(results).toEqual([]);
  });

  it("C7: upsertChunk throws on invalid conceptId", async () => {
    await expect(
      repo.upsertChunk(999999, "definition", "content", new Array(1536).fill(0)),
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Group D: EmbeddingService
// ---------------------------------------------------------------------------
describe("Group D: EmbeddingService", () => {
  const conceptRepo = new ConceptRepository(prisma);
  const embeddingRepo = new EmbeddingRepository(prisma);
  const service = new EmbeddingService(embeddingRepo, conceptRepo, prisma);

  afterEach(async () => {
    await prisma.$executeRaw`DELETE FROM concept_embeddings WHERE concept_id = ${concept1Id} OR concept_id = ${concept2Id}`;
  });

  it("D1: embedConcept creates 5 rows for full concept", async () => {
    await service.embedConcept(concept1Id);

    const rows = await prisma.$queryRaw<Array<{ chunk_type: string }>>`
      SELECT chunk_type FROM concept_embeddings WHERE concept_id = ${concept1Id}
    `;

    expect(rows).toHaveLength(5);
  });

  it("D2: embedConcept content matches source fields", async () => {
    await service.embedConcept(concept1Id);

    const rows = await prisma.$queryRaw<Array<{ chunk_type: string; content: string }>>`
      SELECT chunk_type, content FROM concept_embeddings WHERE concept_id = ${concept1Id} ORDER BY chunk_type
    `;

    const byType = Object.fromEntries(rows.map((r) => [r.chunk_type, r.content]));
    expect(byType["definition"]).toBe("Full concept definition");
    expect(byType["why_it_works"]).toBe("Full concept why it works");
    expect(byType["tutorial_good"]).toBe("Good tutorial story");
    expect(byType["tutorial_bad"]).toBe("Bad tutorial story");
    expect(byType["summary"]).toBe("Summary of full concept");
  });

  it("D3: embedConcept creates 2 rows for sparse concept", async () => {
    await service.embedConcept(concept2Id);

    const rows = await prisma.$queryRaw<Array<{ chunk_type: string }>>`
      SELECT chunk_type FROM concept_embeddings WHERE concept_id = ${concept2Id}
    `;

    expect(rows).toHaveLength(2);
    const types = rows.map((r) => r.chunk_type).sort();
    expect(types).toEqual(["definition", "why_it_works"]);
  });

  it("D4: embedConcept is idempotent", async () => {
    await service.embedConcept(concept1Id);
    await service.embedConcept(concept1Id);

    const rows = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM concept_embeddings WHERE concept_id = ${concept1Id}
    `;

    expect(rows).toHaveLength(5);
  });

  it("D5: embedConcept throws 404 for non-existent concept", async () => {
    await expect(service.embedConcept(999999)).rejects.toThrow(AppError);
    await expect(service.embedConcept(999999)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("D6: embedModule processes all concepts", async () => {
    await service.embedModule(moduleId);

    const rows = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM concept_embeddings WHERE concept_id = ${concept1Id} OR concept_id = ${concept2Id}
    `;

    expect(rows).toHaveLength(7); // 5 + 2
  });
});

// ---------------------------------------------------------------------------
// Group E: Backfill Script
// ---------------------------------------------------------------------------
describe("Group E: Backfill Script", () => {
  let publishedModuleId: number;
  let publishedConceptId: number;

  beforeAll(async () => {
    const pubMod = await prisma.module.create({
      data: {
        title: "Published Backfill Module",
        description: "Published module for backfill tests",
        order_index: 9997,
        is_published: true,
      },
    });
    publishedModuleId = pubMod.id;

    const pubConcept = await prisma.concept.create({
      data: {
        module_id: publishedModuleId,
        order_index: 1,
        title: "Published Backfill Concept",
        definition: "Published concept definition",
        why_it_works: "Published concept why it works",
      },
    });
    publishedConceptId = pubConcept.id;
  });

  afterEach(async () => {
    await prisma.$executeRaw`DELETE FROM concept_embeddings WHERE concept_id = ${concept1Id} OR concept_id = ${concept2Id} OR concept_id = ${publishedConceptId}`;
  });

  afterAll(async () => {
    await prisma.module.delete({ where: { id: publishedModuleId } }).catch(() => null);
  });

  it("E1: runBackfill with moduleId", async () => {
    await runBackfill({ moduleId: moduleId }); // the unpublished module

    const rows = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM concept_embeddings WHERE concept_id = ${concept1Id} OR concept_id = ${concept2Id}
    `;

    expect(rows.length).toBeGreaterThan(0);
  });

  it("E2: runBackfill with all flag", async () => {
    await runBackfill({ all: true });

    // Published module's concept should have embeddings
    const pubRows = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM concept_embeddings WHERE concept_id = ${publishedConceptId}
    `;
    expect(pubRows.length).toBeGreaterThan(0);

    // Unpublished module's concepts should NOT have embeddings
    const unpubRows = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM concept_embeddings WHERE concept_id = ${concept1Id} OR concept_id = ${concept2Id}
    `;
    expect(unpubRows).toHaveLength(0);
  });

  it("E3: runBackfill with non-existent moduleId", async () => {
    await expect(runBackfill({ moduleId: 999999 })).resolves.not.toThrow();
  });
});
