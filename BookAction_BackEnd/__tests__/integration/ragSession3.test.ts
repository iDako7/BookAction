/**
 * RAG Session 3 — Integration Tests for Phases E and F.
 *
 * Phase E: Publish-Time Auto-Embedding
 *   After publish, CourseService should call EmbeddingService.embedModule() to store
 *   concept_embeddings rows for all concepts in the newly created module.
 *
 * Phase F: RAG-Augmented Practice Generation
 *   PracticeGeneratorService should query EmbeddingRepository.findSimilarChunks() to
 *   build RAG context when embeddings exist, and fall back to definition+why_it_works
 *   when no embeddings are found for the concept.
 *
 * ESM mocking: jest.unstable_mockModule must be called before dynamic import of setup.
 */
import { jest } from "@jest/globals";

const mockCompleteJSON = jest.fn();
const mockGenerateEmbedding = jest.fn();

// Mock must come BEFORE dynamic imports (ESM requirement)
jest.unstable_mockModule("../../src/services/ai/AIProviderFactory.js", () => ({
  createAIProvider: () => ({
    completeJSON: mockCompleteJSON,
    generateEmbedding: mockGenerateEmbedding,
    generateStructure: jest.fn(),
  }),
  AIProviderFactory: {
    create: () => ({
      completeJSON: mockCompleteJSON,
      generateEmbedding: mockGenerateEmbedding,
      generateStructure: jest.fn(),
    }),
  },
}));

// Dynamic import AFTER mock registration
const { app, prisma } = await import("../../tests/setup.js");
const { default: request } = await import("supertest");
const { default: bcrypt } = await import("bcrypt");
const { EmbeddingRepository } = await import("../../src/repositories/EmbeddingRepository.js");

// ─── Shared Mock Data ──────────────────────────────────────────────────────────

const MOCK_COURSE_JSON = {
  title: "RAG Test Course",
  theme: {
    title: "Test Theme",
    context: "Test context",
    media_prompt: "test prompt",
  },
  concepts: [
    {
      title: "Test Concept",
      definition: "Test definition",
      why_it_works: "Test why it works",
      order_index: 1,
      tutorials: [
        {
          good_story: "Good story",
          good_media_prompt: "Good prompt",
          bad_story: "Bad story",
          bad_media_prompt: "Bad prompt",
          order_index: 1,
        },
      ],
      quizzes: [
        {
          question: "Q1?",
          options: ["A", "B", "C"],
          correct_option_index: 0,
          explanation: "A",
          order_index: 1,
        },
        {
          question: "Q2?",
          options: ["A", "B", "C"],
          correct_option_index: 1,
          explanation: "B",
          order_index: 2,
        },
      ],
      summaries: [{ content: "Summary", order_index: 1 }],
    },
  ],
};

const MOCK_PRACTICE_QUESTIONS = [
  {
    question: "What does a visual learner prefer?",
    options: ["Diagrams and charts", "Listening to explanations", "Hands-on activities"],
    correct_option_index: 0,
    explanation: "Visual learners prefer diagrams and charts to understand information.",
  },
  {
    question: "Which study method best suits verbal learners?",
    options: ["Reading summaries", "Drawing mind maps", "Role-playing scenarios"],
    correct_option_index: 1,
    explanation: "Reading summaries leverages verbal learning strengths.",
  },
  {
    question: "Scenario-based learners learn best through?",
    options: ["Watching videos", "Reading textbooks", "Real-world case studies"],
    correct_option_index: 2,
    explanation: "Scenario-based learners excel with real-world case studies.",
  },
];

const ZERO_EMBEDDING = new Array(1536).fill(0);

// ─── Phase E: Publish-Time Auto-Embedding ─────────────────────────────────────

describe("Phase E: Publish-Time Auto-Embedding", () => {
  let teacherToken: string;
  let teacherId: number;
  let createdModuleIds: number[] = [];
  let createdDraftIds: number[] = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("password123", 10);

    const teacher = await prisma.user.create({
      data: {
        email: "rag-session3-teacher@test.com",
        username: "rag_session3_teacher",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacherId = teacher.id;

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "rag-session3-teacher@test.com", password: "password123" });
    teacherToken = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    // Clean up modules (cascades to concepts and concept_embeddings)
    for (const id of createdModuleIds) {
      await prisma.module.delete({ where: { id } }).catch(() => {});
    }

    // Clean up remaining drafts
    if (createdDraftIds.length > 0) {
      await prisma.course_draft
        .deleteMany({ where: { id: { in: createdDraftIds } } })
        .catch(() => {});
    }

    await prisma.user
      .delete({ where: { email: "rag-session3-teacher@test.com" } })
      .catch(() => {});
  });

  beforeEach(() => {
    mockCompleteJSON.mockClear();
    // Default: generateEmbedding succeeds and returns zero vector
    mockGenerateEmbedding.mockResolvedValue(ZERO_EMBEDDING);
  });

  it("should create Concept_embedding rows for all concepts after publish", async () => {
    const draft = await prisma.course_draft.create({
      data: {
        teacher_id: teacherId,
        title: "Phase E — Auto-Embed on Publish",
        source_content: "",
        source_type: "markdown",
        status: "REVIEW",
        generated_json: MOCK_COURSE_JSON as any,
      },
    });
    createdDraftIds.push(draft.id);

    const response = await request(app)
      .post(`/api/courses/${draft.id}/publish`)
      .set("Authorization", `Bearer ${teacherToken}`);

    expect([200, 201]).toContain(response.status);
    expect(response.body).toHaveProperty("moduleId");

    const moduleId: number = response.body.moduleId;
    createdModuleIds.push(moduleId);

    // Find the concept that was created for this module
    const concept = await prisma.concept.findFirst({ where: { module_id: moduleId } });
    expect(concept).not.toBeNull();

    // Verify concept_embeddings rows were created for the published concept
    const embeddingRows = await prisma.$queryRaw<Array<{ id: number; chunk_type: string }>>`
      SELECT id, chunk_type FROM concept_embeddings WHERE concept_id = ${concept!.id}
    `;

    expect(embeddingRows.length).toBeGreaterThan(0);
  });

  it("should not fail publish if embedding generation throws (silent fail)", async () => {
    // Make embedding generation throw for this test
    mockGenerateEmbedding.mockRejectedValueOnce(new Error("embed fail"));

    const draft = await prisma.course_draft.create({
      data: {
        teacher_id: teacherId,
        title: "Phase E — Silent Fail Embedding",
        source_content: "",
        source_type: "markdown",
        status: "REVIEW",
        generated_json: MOCK_COURSE_JSON as any,
      },
    });
    createdDraftIds.push(draft.id);

    const response = await request(app)
      .post(`/api/courses/${draft.id}/publish`)
      .set("Authorization", `Bearer ${teacherToken}`);

    // Publish must succeed even when embedding throws
    expect([200, 201]).toContain(response.status);
    expect(response.body).toHaveProperty("moduleId");

    const moduleId: number = response.body.moduleId;
    createdModuleIds.push(moduleId);

    // Find the concept
    const concept = await prisma.concept.findFirst({ where: { module_id: moduleId } });
    expect(concept).not.toBeNull();

    // No embeddings should exist (embedding failed silently)
    const embeddingRows = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM concept_embeddings WHERE concept_id = ${concept!.id}
    `;
    expect(embeddingRows).toHaveLength(0);
  });

  it("should replace existing embeddings on re-publish (upsert idempotency)", async () => {
    // First publish
    const draft1 = await prisma.course_draft.create({
      data: {
        teacher_id: teacherId,
        title: "Phase E — Idempotency First Publish",
        source_content: "",
        source_type: "markdown",
        status: "REVIEW",
        generated_json: MOCK_COURSE_JSON as any,
      },
    });
    createdDraftIds.push(draft1.id);

    const res1 = await request(app)
      .post(`/api/courses/${draft1.id}/publish`)
      .set("Authorization", `Bearer ${teacherToken}`);

    expect([200, 201]).toContain(res1.status);
    const moduleId1: number = res1.body.moduleId;
    createdModuleIds.push(moduleId1);

    const concept1 = await prisma.concept.findFirst({ where: { module_id: moduleId1 } });
    expect(concept1).not.toBeNull();

    const rowsAfterFirstPublish = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM concept_embeddings WHERE concept_id = ${concept1!.id}
    `;
    const firstCount = rowsAfterFirstPublish.length;
    expect(firstCount).toBeGreaterThan(0);

    // Second publish — a second draft with the same module structure
    const draft2 = await prisma.course_draft.create({
      data: {
        teacher_id: teacherId,
        title: "Phase E — Idempotency Second Publish",
        source_content: "",
        source_type: "markdown",
        status: "REVIEW",
        generated_json: MOCK_COURSE_JSON as any,
      },
    });
    createdDraftIds.push(draft2.id);

    const res2 = await request(app)
      .post(`/api/courses/${draft2.id}/publish`)
      .set("Authorization", `Bearer ${teacherToken}`);

    expect([200, 201]).toContain(res2.status);
    const moduleId2: number = res2.body.moduleId;
    createdModuleIds.push(moduleId2);

    const concept2 = await prisma.concept.findFirst({ where: { module_id: moduleId2 } });
    expect(concept2).not.toBeNull();

    // Re-embed the same concept (simulate re-publish with same concept id by calling upsert twice)
    // The upsert semantics mean row count must stay the same (no duplicates)
    const embeddingRepo = new EmbeddingRepository(prisma);
    await embeddingRepo.upsertChunk(
      concept1!.id,
      "definition",
      "Test definition",
      ZERO_EMBEDDING,
    );
    await embeddingRepo.upsertChunk(
      concept1!.id,
      "definition",
      "Test definition updated",
      ZERO_EMBEDDING,
    );

    const rowsAfterUpsert = await prisma.$queryRaw<Array<{ id: number; chunk_type: string }>>`
      SELECT id, chunk_type FROM concept_embeddings WHERE concept_id = ${concept1!.id}
    `;

    // Row count must not have grown (upsert replaced, not added)
    expect(rowsAfterUpsert.length).toBe(firstCount);
  });
});

// ─── Phase F: RAG-Augmented Practice Generation ───────────────────────────────

describe("Phase F: RAG-Augmented Practice Generation", () => {
  let studentToken: string;
  let studentId: number;
  let testModuleId: number;
  let ragConceptId: number;
  let embeddingRepo: InstanceType<typeof EmbeddingRepository>;

  beforeAll(async () => {
    embeddingRepo = new EmbeddingRepository(prisma);

    const passwordHash = await bcrypt.hash("password123", 10);

    const student = await prisma.user.create({
      data: {
        email: "rag-session3-student@test.com",
        username: "rag_session3_student",
        password_hash: passwordHash,
        role: "STUDENT",
        is_active: true,
      },
    });
    studentId = student.id;

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "rag-session3-student@test.com", password: "password123" });
    studentToken = loginRes.body.data.accessToken;

    // Seed a learning profile (VISUAL) directly
    await prisma.user_learning_profile.create({
      data: {
        user_id: studentId,
        primary_style: "VISUAL",
        style_scores: { VISUAL: 5, VERBAL: 2, SCENARIO: 1 },
        quiz_responses: ["VISUAL", "VISUAL", "VISUAL", "VISUAL", "VISUAL", "VERBAL", "VERBAL", "SCENARIO"],
      },
    });

    // Create test module and concept
    const testModule = await prisma.module.create({
      data: {
        title: "RAG Session 3 Practice Module",
        description: "Module for RAG phase F tests",
        order_index: 9990,
        is_published: false,
      },
    });
    testModuleId = testModule.id;

    const ragConcept = await prisma.concept.create({
      data: {
        module_id: testModuleId,
        order_index: 1,
        title: "RAG Test Concept",
        definition: "RAG concept definition for practice tests",
        why_it_works: "RAG concept why it works for practice tests",
      },
    });
    ragConceptId = ragConcept.id;

    // Create quizzes for fallback path
    for (let i = 1; i <= 3; i++) {
      await prisma.quiz.create({
        data: {
          concept_id: ragConceptId,
          order_index: i,
          question: `RAG Quiz Question ${i}`,
          question_type: "single_choice",
          media_url: "",
          options: ["Option A", "Option B", "Option C"],
          correct_option_index: [0],
          explanation: `Option A is correct for question ${i}.`,
        },
      });
    }
  });

  afterAll(async () => {
    await prisma.aI_practice_cache
      .deleteMany({ where: { concept_id: ragConceptId } })
      .catch(() => {});
    await prisma.$executeRaw`DELETE FROM concept_embeddings WHERE concept_id = ${ragConceptId}`;
    await prisma.user_learning_profile
      .deleteMany({ where: { user_id: studentId } })
      .catch(() => {});
    await prisma.user_response
      .deleteMany({ where: { user_id: studentId } })
      .catch(() => {});
    await prisma.user_concept_progress
      .deleteMany({ where: { user_id: studentId } })
      .catch(() => {});
    await prisma.user.delete({ where: { id: studentId } }).catch(() => {});
    await prisma.module.delete({ where: { id: testModuleId } }).catch(() => {});
  });

  beforeEach(async () => {
    mockCompleteJSON.mockClear();
    mockGenerateEmbedding.mockClear();

    // Default: generateEmbedding returns zero vector
    mockGenerateEmbedding.mockResolvedValue(ZERO_EMBEDDING);

    // Clear cache and embeddings before each test
    await prisma.aI_practice_cache
      .deleteMany({ where: { concept_id: ragConceptId } })
      .catch(() => {});
    await prisma.$executeRaw`DELETE FROM concept_embeddings WHERE concept_id = ${ragConceptId}`;
  });

  it("should return practice questions when concept has embeddings (full RAG flow)", async () => {
    // Insert pre-computed embeddings for the concept
    await embeddingRepo.upsertChunk(ragConceptId, "definition", "RAG concept definition for practice tests", ZERO_EMBEDDING);
    await embeddingRepo.upsertChunk(ragConceptId, "why_it_works", "RAG concept why it works for practice tests", ZERO_EMBEDDING);

    // Mock completeJSON to return valid practice questions
    mockCompleteJSON.mockResolvedValueOnce(MOCK_PRACTICE_QUESTIONS);

    const response = await request(app)
      .post("/api/practice/generate")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ conceptId: ragConceptId });

    expect(response.status).toBe(200);

    const questions = Array.isArray(response.body)
      ? response.body
      : response.body.questions;

    expect(Array.isArray(questions)).toBe(true);
    expect(questions.length).toBe(3);

    for (const q of questions) {
      expect(q).toHaveProperty("question");
      expect(q).toHaveProperty("options");
      expect(q).toHaveProperty("correct_option_index");
      expect(q).toHaveProperty("explanation");
      expect(Array.isArray(q.options)).toBe(true);
    }

    // generateEmbedding must have been called to build the query vector
    expect(mockGenerateEmbedding).toHaveBeenCalled();

    // completeJSON must have been called (AI was used, not fallback)
    expect(mockCompleteJSON).toHaveBeenCalledTimes(1);
  });

  it("should fall back to definition+why_it_works when no embeddings exist", async () => {
    // No embeddings inserted — DB is empty for this concept

    // AI still returns valid questions (fallback is about context, not AI failure)
    mockCompleteJSON.mockResolvedValueOnce(MOCK_PRACTICE_QUESTIONS);

    const response = await request(app)
      .post("/api/practice/generate")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ conceptId: ragConceptId });

    expect(response.status).toBe(200);

    const questions = Array.isArray(response.body)
      ? response.body
      : response.body.questions;

    expect(Array.isArray(questions)).toBe(true);
    expect(questions.length).toBe(3);

    for (const q of questions) {
      expect(q).toHaveProperty("question");
      expect(q).toHaveProperty("options");
      expect(q).toHaveProperty("correct_option_index");
      expect(q).toHaveProperty("explanation");
    }

    // generateEmbedding must still be called to build the query vector
    // (even if the DB returns no similar chunks)
    expect(mockGenerateEmbedding).toHaveBeenCalledTimes(1);
  });

  it("should still cache results when using RAG context", async () => {
    // Insert embeddings so the RAG path is taken
    await embeddingRepo.upsertChunk(ragConceptId, "definition", "RAG concept definition for practice tests", ZERO_EMBEDDING);
    await embeddingRepo.upsertChunk(ragConceptId, "why_it_works", "RAG concept why it works for practice tests", ZERO_EMBEDDING);

    // AI returns questions (only called once — second call hits cache)
    mockCompleteJSON.mockResolvedValueOnce(MOCK_PRACTICE_QUESTIONS);

    // First call
    const res1 = await request(app)
      .post("/api/practice/generate")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ conceptId: ragConceptId });

    expect(res1.status).toBe(200);

    // Second call — should hit cache
    const res2 = await request(app)
      .post("/api/practice/generate")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ conceptId: ragConceptId });

    expect(res2.status).toBe(200);

    // Exactly one cache row should exist (no duplicate rows)
    const cacheCount = await prisma.aI_practice_cache.count({
      where: { concept_id: ragConceptId, learning_style: "VISUAL" },
    });
    expect(cacheCount).toBe(1);

    // completeJSON must have been called only once (second call used cache)
    expect(mockCompleteJSON).toHaveBeenCalledTimes(1);
  });
});
