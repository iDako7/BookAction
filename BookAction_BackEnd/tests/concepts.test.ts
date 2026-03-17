import request from "supertest";
import { app, prisma, getAuthToken, authGet, authPost } from "./setup.js";

describe("Concept Endpoints", () => {
  let authToken: string;
  let moduleId: number;
  let conceptId: number;
  let quizId: number;
  let studentUserId: number;

  beforeAll(async () => {
    authToken = await getAuthToken();

    const student = await prisma.user.findUnique({
      where: { email: "student@example.com" },
      select: { id: true },
    });
    studentUserId = student!.id;

    // Create isolated test module + concept hierarchy
    const mod = await prisma.module.create({
      data: {
        title: "Concept Test Module",
        description: "Module for concept integration tests",
        order_index: 9901,
      },
    });
    moduleId = mod.id;

    const concept = await prisma.concept.create({
      data: {
        module_id: moduleId,
        order_index: 1,
        title: "Test Concept",
        definition: "Test definition",
        why_it_works: "Test why it works",
      },
    });
    conceptId = concept.id;

    // Tutorial
    await prisma.tutorial.create({
      data: {
        concept_id: conceptId,
        order_index: 1,
        good_story: "Good example story",
        good_media_url: "https://example.com/good.png",
        bad_story: "Bad example story",
        bad_media_url: "https://example.com/bad.png",
      },
    });

    // Summary
    await prisma.summary.create({
      data: {
        concept_id: conceptId,
        order_index: 1,
        summary_content: "Test summary content",
        next_chapter_intro: "Next chapter intro text",
      },
    });

    // Quiz
    const quiz = await prisma.quiz.create({
      data: {
        concept_id: conceptId,
        order_index: 1,
        question: "What is the answer?",
        question_type: "single_choice",
        media_url: "",
        options: ["Answer A", "Answer B", "Answer C"],
        correct_option_index: [0],
        explanation: "A is correct because...",
      },
    });
    quizId = quiz.id;
  });

  afterAll(async () => {
    try {
      await prisma.user_response.deleteMany({
        where: { quiz_id: quizId },
      });
      await prisma.user_concept_progress.deleteMany({
        where: { concept_id: conceptId },
      });
      await prisma.quiz.deleteMany({ where: { concept_id: conceptId } });
      await prisma.summary.deleteMany({ where: { concept_id: conceptId } });
      await prisma.tutorial.deleteMany({ where: { concept_id: conceptId } });
      await prisma.concept.deleteMany({ where: { module_id: moduleId } });
      await prisma.module.delete({ where: { id: moduleId } });
    } catch (_) {}
    await prisma.$disconnect();
  });

  describe("GET /api/concepts/:conceptId/tutorial", () => {
    it("should return tutorial for valid concept ID", async () => {
      const response = await authGet(
        `/api/concepts/${conceptId}/tutorial`,
        authToken
      );

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("title");
      expect(response.body).toHaveProperty("definition");
      expect(response.body).toHaveProperty("whyItWorks");
      expect(response.body).toHaveProperty("tutorial");
      expect(response.body.tutorial).toHaveProperty("goodExample");
      expect(response.body.tutorial).toHaveProperty("badExample");
    });

    it("should return 404 for non-existent concept", async () => {
      const response = await authGet(
        "/api/concepts/9999/tutorial",
        authToken
      );

      expect(response.status).toBe(404);
    });

    it("should return 400 for invalid concept ID", async () => {
      const response = await authGet(
        "/api/concepts/invalid/tutorial",
        authToken
      );

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Invalid concept ID");
    });

    it("should reject request without auth token", async () => {
      const response = await request(app).get(
        `/api/concepts/${conceptId}/tutorial`
      );

      expect(response.status).toBe(401);
    });
  });

  describe("GET /api/concepts/:conceptId/quiz", () => {
    it("should return quizzes for valid concept ID", async () => {
      const response = await authGet(
        `/api/concepts/${conceptId}/quiz`,
        authToken
      );

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("questions");
      expect(Array.isArray(response.body.questions)).toBe(true);

      if (response.body.questions.length > 0) {
        expect(response.body.questions[0]).toHaveProperty("question");
        expect(response.body.questions[0]).toHaveProperty("options");
        expect(response.body.questions[0]).toHaveProperty("questionType");
      }
    });

    it("should return 400 for invalid concept ID", async () => {
      const response = await authGet("/api/concepts/abc/quiz", authToken);

      expect(response.status).toBe(400);
    });
  });

  describe("GET /api/concepts/:conceptId/summary", () => {
    it("should return summary for valid concept ID", async () => {
      const response = await authGet(
        `/api/concepts/${conceptId}/summary`,
        authToken
      );

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("summaryContent");
      expect(response.body).toHaveProperty("nextConceptIntro");
    });

    it("should return 400 for invalid concept ID", async () => {
      const response = await authGet("/api/concepts/xyz/summary", authToken);

      expect(response.status).toBe(400);
    });
  });

  describe("POST /api/concepts/quiz/:quizId/answer", () => {
    it("should save quiz answer with valid data", async () => {
      const response = await authPost(
        `/api/concepts/quiz/${quizId}/answer`,
        authToken,
        {
          responseType: "quiz",
          userId: studentUserId,
          userAnswerIndices: [0],
          timeSpent: 30,
        }
      );

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("userAnswerIndices");
      expect(response.body).toHaveProperty("correctOptionIndices");
      expect(response.body).toHaveProperty("score");
    });

    it("should reject quiz answer without required fields", async () => {
      const response = await authPost(
        `/api/concepts/quiz/${quizId}/answer`,
        authToken,
        {
          responseType: "quiz",
        }
      );

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Missing required field(s)");
    });

    it("should return 400 for invalid quiz ID", async () => {
      const response = await authPost(
        "/api/concepts/quiz/invalid/answer",
        authToken,
        {
          responseType: "quiz",
          userId: studentUserId,
          userAnswerIndices: [0],
        }
      );

      expect(response.status).toBe(400);
    });
  });

  describe("POST /api/concepts/:conceptId/progress", () => {
    it("should update progress with valid data", async () => {
      const response = await authPost(
        `/api/concepts/${conceptId}/progress`,
        authToken,
        {
          userId: studentUserId,
          isCompleted: true,
          timeSpent: 300,
        }
      );

      expect(response.status).toBe(200);
    });

    it("should reject progress update without required fields", async () => {
      const response = await authPost(
        `/api/concepts/${conceptId}/progress`,
        authToken,
        {
          timeSpent: 100,
        }
      );

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Missing userId or isCompleted");
    });
  });
});
