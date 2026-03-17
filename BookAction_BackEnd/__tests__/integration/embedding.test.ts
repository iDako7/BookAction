/**
 * Integration tests for RAG Phase 1 — Session 1A + 1B
 *
 * Group A: DB infrastructure — Concept_embedding table (concept_embeddings)
 * Group B: AI provider embedding capability
 *
 * Note: Prisma cannot write `Unsupported` fields (vector) via standard CRUD methods.
 * Group A uses $executeRaw / $queryRaw for insert/select and prisma.concept_embedding
 * for relationship-based operations (findFirst without embedding, deleteMany, cascade test).
 */
import { prisma } from "../../tests/setup.js";
import { AIProviderFactory } from "../../src/services/ai/AIProviderFactory.js";

// Use mock provider so no real API calls happen
process.env.AI_PROVIDER = "mock";

// Zero vector literal for pgvector insertion
const ZERO_VECTOR = `[${new Array(1536).fill(0).join(",")}]`;

// ---------------------------------------------------------------------------
// Shared test fixtures
// ---------------------------------------------------------------------------
let testModuleId: number;
let testConceptId: number;

beforeAll(async () => {
  const mod = await prisma.module.create({
    data: {
      title: "RAG Test Module",
      description: "Module for embedding tests",
      order_index: 9999,
      is_published: false,
    },
  });
  testModuleId = mod.id;

  const concept = await prisma.concept.create({
    data: {
      module_id: testModuleId,
      order_index: 1,
      title: "RAG Test Concept",
      definition: "A concept used only for embedding tests.",
      why_it_works: "Because we need it for RAG.",
    },
  });
  testConceptId = concept.id;
});

afterAll(async () => {
  // Cascade deletes handle concept_embeddings rows when concept is deleted
  await prisma.concept.delete({ where: { id: testConceptId } }).catch(() => null);
  await prisma.module.delete({ where: { id: testModuleId } }).catch(() => null);
});

// ---------------------------------------------------------------------------
// Group A: DB infrastructure
// ---------------------------------------------------------------------------
describe("Group A: Concept_embedding DB infrastructure", () => {
  afterEach(async () => {
    // Clean up any embeddings created during the test
    await prisma.$executeRaw`DELETE FROM concept_embeddings WHERE concept_id = ${testConceptId}`;
  });

  it("should insert and retrieve a Concept_embedding row with the correct fields", async () => {
    // Insert using raw SQL (Prisma Unsupported type requires raw for the vector field)
    await prisma.$executeRaw`
      INSERT INTO concept_embeddings (concept_id, chunk_type, content, embedding, updated_at)
      VALUES (${testConceptId}, 'definition', 'A concept used only for embedding tests.',
              ${ZERO_VECTOR}::vector, NOW())
    `;

    const rows = await prisma.$queryRaw<
      Array<{ id: number; concept_id: number; chunk_type: string; content: string; created_at: Date; updated_at: Date }>
    >`
      SELECT id, concept_id, chunk_type, content, created_at, updated_at
      FROM concept_embeddings
      WHERE concept_id = ${testConceptId} AND chunk_type = 'definition'
    `;

    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.concept_id).toBe(testConceptId);
    expect(row.chunk_type).toBe("definition");
    expect(row.content).toBe("A concept used only for embedding tests.");
    expect(row.created_at).toBeInstanceOf(Date);
    expect(row.updated_at).toBeInstanceOf(Date);
  });

  it("should enforce unique constraint on (concept_id, chunk_type) — upsert semantics", async () => {
    // Insert first row
    await prisma.$executeRaw`
      INSERT INTO concept_embeddings (concept_id, chunk_type, content, embedding, updated_at)
      VALUES (${testConceptId}, 'why_it_works', 'First insert.',
              ${ZERO_VECTOR}::vector, NOW())
    `;

    // Attempt duplicate — should throw a unique constraint error
    await expect(
      prisma.$executeRaw`
        INSERT INTO concept_embeddings (concept_id, chunk_type, content, embedding, updated_at)
        VALUES (${testConceptId}, 'why_it_works', 'Duplicate insert.',
                ${ZERO_VECTOR}::vector, NOW())
      `
    ).rejects.toThrow();
  });

  it("should cascade-delete concept_embeddings rows when parent Concept is deleted", async () => {
    // Create a temporary concept
    const tempConcept = await prisma.concept.create({
      data: {
        module_id: testModuleId,
        order_index: 99,
        title: "Temp Cascade Concept",
        definition: "Temporary.",
        why_it_works: "For cascade test.",
      },
    });

    // Insert an embedding for the temp concept
    await prisma.$executeRaw`
      INSERT INTO concept_embeddings (concept_id, chunk_type, content, embedding, updated_at)
      VALUES (${tempConcept.id}, 'definition', 'Temporary embedding.',
              ${ZERO_VECTOR}::vector, NOW())
    `;

    // Verify it exists
    const before = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM concept_embeddings WHERE concept_id = ${tempConcept.id}
    `;
    expect(before).toHaveLength(1);

    // Delete the concept — embedding should cascade-delete
    await prisma.concept.delete({ where: { id: tempConcept.id } });

    const after = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM concept_embeddings WHERE concept_id = ${tempConcept.id}
    `;
    expect(after).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Group B: AI provider embedding capability
// ---------------------------------------------------------------------------
describe("Group B: AI provider generateEmbedding capability", () => {
  it("should return a 1536-element number array from MockProvider.generateEmbedding()", async () => {
    const provider = AIProviderFactory.create(); // mock provider via env var
    expect(typeof provider.generateEmbedding).toBe("function");

    const embedding = await provider.generateEmbedding!("Test text for embedding.");

    expect(Array.isArray(embedding)).toBe(true);
    expect(embedding).toHaveLength(1536);
    embedding.forEach((v) => expect(typeof v).toBe("number"));
  });

  it("should expose generateEmbedding on the AIProvider interface (TypeScript structural check at runtime)", () => {
    // Verifies the provider returned by the factory satisfies the interface
    // at the structural level — the method must exist on MockProvider.
    const provider = AIProviderFactory.create();

    // The interface defines generateEmbedding as optional (?)
    // but MockProvider MUST implement it so tests can verify embedding behavior.
    expect(provider).toHaveProperty("generateEmbedding");
    expect(typeof (provider as any).generateEmbedding).toBe("function");
  });
});
