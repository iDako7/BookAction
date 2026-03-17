/**
 * Integration test for Bug 4: Medal accuracy uses ALL responses instead of
 * only the LATEST response per quiz.
 *
 * Scenario: A student answers a quiz wrong first (score=0), then retries and
 * gets it right (score=1). The accuracy should be 1.0 (latest only), not 0.5
 * (average of both attempts).
 *
 * This is a unit-style test of MedalRepository.getConceptAvgAccuracy that
 * uses the real Prisma client against the test database.
 */
import bcrypt from "bcrypt";
import { prisma } from "../../tests/setup.js";
import { MedalRepository } from "../../src/repositories/MedalRepository.js";

describe("Bug 4 — Medal accuracy should use only latest response per quiz", () => {
  const medalRepo = new MedalRepository(prisma);

  let testUserId: number;
  let moduleId: number;
  let conceptId: number;
  let quiz1Id: number;
  let quiz2Id: number;

  beforeAll(async () => {
    // Create test user
    const hash = await bcrypt.hash("password123", 10);
    const user = await prisma.user.create({
      data: {
        email: "medal-accuracy-bug4@test.com",
        username: "medal_accuracy_bug4",
        password_hash: hash,
        role: "STUDENT",
        is_active: true,
      },
    });
    testUserId = user.id;

    // Create module + concept + 2 quizzes
    const mod = await prisma.module.create({
      data: {
        title: "Medal Accuracy Bug4 Module",
        description: "For medal accuracy test",
        order_index: 9700,
      },
    });
    moduleId = mod.id;

    const concept = await prisma.concept.create({
      data: {
        module_id: moduleId,
        order_index: 1,
        title: "Accuracy Test Concept",
        definition: "def",
        why_it_works: "why",
      },
    });
    conceptId = concept.id;

    const q1 = await prisma.quiz.create({
      data: {
        concept_id: conceptId,
        order_index: 1,
        question: "Accuracy Q1",
        question_type: "single_choice",
        media_url: "",
        options: ["A", "B"],
        correct_option_index: [0],
        explanation: "A is correct",
      },
    });
    quiz1Id = q1.id;

    const q2 = await prisma.quiz.create({
      data: {
        concept_id: conceptId,
        order_index: 2,
        question: "Accuracy Q2",
        question_type: "single_choice",
        media_url: "",
        options: ["A", "B"],
        correct_option_index: [0],
        explanation: "A is correct",
      },
    });
    quiz2Id = q2.id;
  });

  afterAll(async () => {
    try {
      await prisma.user_response.deleteMany({ where: { user_id: testUserId } });
    } catch (_) {}
    try {
      await prisma.quiz.deleteMany({ where: { concept_id: conceptId } });
    } catch (_) {}
    try {
      await prisma.concept.deleteMany({ where: { module_id: moduleId } });
    } catch (_) {}
    try {
      await prisma.module.delete({ where: { id: moduleId } });
    } catch (_) {}
    try {
      await prisma.user.delete({ where: { id: testUserId } });
    } catch (_) {}
    await prisma.$disconnect();
  });

  it("should use only the latest response per quiz, not all responses", async () => {
    // Quiz 1: first attempt wrong (score=0), second attempt correct (score=1)
    await prisma.user_response.create({
      data: {
        user_id: testUserId,
        quiz_id: quiz1Id,
        response_type: "quiz",
        answer: { userAnswerIndices: [1], correctOptionIndices: [0], score: 0 },
        created_at: new Date("2025-01-01T00:00:00Z"),
      },
    });
    await prisma.user_response.create({
      data: {
        user_id: testUserId,
        quiz_id: quiz1Id,
        response_type: "quiz",
        answer: { userAnswerIndices: [0], correctOptionIndices: [0], score: 1 },
        created_at: new Date("2025-01-02T00:00:00Z"), // later = latest
      },
    });

    // Quiz 2: first attempt wrong (score=0), second attempt correct (score=1)
    await prisma.user_response.create({
      data: {
        user_id: testUserId,
        quiz_id: quiz2Id,
        response_type: "quiz",
        answer: { userAnswerIndices: [1], correctOptionIndices: [0], score: 0 },
        created_at: new Date("2025-01-01T00:00:00Z"),
      },
    });
    await prisma.user_response.create({
      data: {
        user_id: testUserId,
        quiz_id: quiz2Id,
        response_type: "quiz",
        answer: { userAnswerIndices: [0], correctOptionIndices: [0], score: 1 },
        created_at: new Date("2025-01-02T00:00:00Z"),
      },
    });

    const accuracy = await medalRepo.getConceptAvgAccuracy(testUserId, conceptId);

    // With the fix: latest responses are both score=1, so avg = 1.0
    // Without the fix: all 4 responses averaged = (0+1+0+1)/4 = 0.5
    expect(accuracy).toBe(1.0);
  });

  it("should return 0 when no responses exist for a concept", async () => {
    // Create a concept with no responses
    const emptyConcept = await prisma.concept.create({
      data: {
        module_id: moduleId,
        order_index: 99,
        title: "Empty Concept",
        definition: "def",
        why_it_works: "why",
      },
    });

    const accuracy = await medalRepo.getConceptAvgAccuracy(testUserId, emptyConcept.id);
    expect(accuracy).toBe(0);

    // Cleanup
    await prisma.concept.delete({ where: { id: emptyConcept.id } });
  });
});
