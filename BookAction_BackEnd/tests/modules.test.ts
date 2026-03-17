import request from "supertest";
import bcrypt from "bcrypt";
import { app, prisma, getAuthToken, authGet, authPost } from "./setup.js";

describe("Module Endpoints", () => {
  let authToken: string;
  let moduleId: number;
  let conceptId: number;
  let reflectionId: number;
  let studentUserId: number;
  let reflectionUserId: number;

  beforeAll(async () => {
    authToken = await getAuthToken();

    // The GET reflection endpoint defaults to user_id=1 in the repo layer.
    // Ensure a user with id=1 exists, or use the student's id if it happens to be 1.
    let userOne = await prisma.user.findUnique({ where: { id: 1 } });
    if (!userOne) {
      // Create a placeholder user so we can attach a reflection to user_id=1
      const hash = await bcrypt.hash("placeholder123", 10);
      userOne = await prisma.user.create({
        data: {
          id: 1,
          email: "placeholder-user1@test.com",
          username: "placeholder_user1",
          password_hash: hash,
          role: "STUDENT",
          is_active: true,
        },
      });
    }
    reflectionUserId = userOne.id;

    const student = await prisma.user.findUnique({
      where: { email: "student@example.com" },
      select: { id: true },
    });
    studentUserId = student!.id;

    // Create isolated test module with all required related data
    const mod = await prisma.module.create({
      data: {
        title: "Test Module",
        description: "Module for integration tests",
        order_index: 9900,
      },
    });
    moduleId = mod.id;

    // Theme (required for GET /:moduleId/theme)
    await prisma.theme.create({
      data: {
        module_id: moduleId,
        title: "Test Theme",
        context: "Test context",
        media_url: "https://example.com/test.png",
        media_type: "image",
        question: "Test question?",
      },
    });

    // Concept (required for overview)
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
        summary_content: "Test summary",
        next_chapter_intro: "Next chapter intro",
      },
    });

    // Reflection (required for GET/POST /:moduleId/reflection)
    // The GET endpoint defaults to user_id=1, so create for that user.
    const reflection = await prisma.reflection.create({
      data: {
        user_id: reflectionUserId,
        module_id: moduleId,
        order_index: 1,
        module_summary: "Test reflection prompt",
        module_summary_media_url: "https://example.com/reflect.png",
        learning_advice: "Test learning advice",
      },
    });
    reflectionId = reflection.id;

    // Quiz
    await prisma.quiz.create({
      data: {
        concept_id: conceptId,
        order_index: 1,
        question: "Test question?",
        question_type: "single_choice",
        media_url: "",
        options: ["A", "B", "C"],
        correct_option_index: [0],
        explanation: "A is correct",
      },
    });
  });

  afterAll(async () => {
    // Clean up in reverse FK order
    try {
      await prisma.user_response.deleteMany({
        where: { reflection_id: reflectionId },
      });
      await prisma.reflection.deleteMany({ where: { module_id: moduleId } });
      await prisma.quiz.deleteMany({ where: { concept_id: conceptId } });
      await prisma.summary.deleteMany({ where: { concept_id: conceptId } });
      await prisma.tutorial.deleteMany({ where: { concept_id: conceptId } });
      await prisma.user_concept_progress.deleteMany({
        where: { concept_id: conceptId },
      });
      await prisma.concept.deleteMany({ where: { module_id: moduleId } });
      await prisma.theme.deleteMany({ where: { module_id: moduleId } });
      await prisma.module.delete({ where: { id: moduleId } });
    } catch (_) {}
    await prisma.$disconnect();
  });

  describe("GET /api/modules/:moduleId/theme", () => {
    it("should return theme for valid module ID", async () => {
      const response = await authGet(
        `/api/modules/${moduleId}/theme`,
        authToken
      );

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("title");
      expect(response.body).toHaveProperty("context");
      expect(response.body).toHaveProperty("mediaUrl");
      expect(response.body).toHaveProperty("mediaType");
      expect(response.body).toHaveProperty("question");
    });

    it("should return 404 for non-existent module", async () => {
      const response = await authGet("/api/modules/9999/theme", authToken);

      expect(response.status).toBe(404);
    });

    it("should return 400 for invalid module ID", async () => {
      const response = await authGet("/api/modules/invalid/theme", authToken);

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Invalid module ID");
    });

    it("should reject request without auth token", async () => {
      const response = await request(app).get(
        `/api/modules/${moduleId}/theme`
      );

      expect(response.status).toBe(401);
    });
  });

  describe("GET /api/modules/overview", () => {
    it("should return modules overview", async () => {
      const response = await authGet("/api/modules/overview", authToken);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("modules");
      expect(Array.isArray(response.body.modules)).toBe(true);
    });

    it("should reject request without auth token", async () => {
      const response = await request(app).get("/api/modules/overview");

      expect(response.status).toBe(401);
    });
  });

  describe("GET /api/modules/:moduleId/reflection", () => {
    it("should return reflection for valid module ID", async () => {
      const response = await authGet(
        `/api/modules/${moduleId}/reflection`,
        authToken
      );

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("type");
      expect(response.body).toHaveProperty("prompt");
    });

    it("should return 404 for non-existent module", async () => {
      const response = await authGet(
        "/api/modules/9999/reflection",
        authToken
      );

      expect(response.status).toBe(404);
    });
  });

  describe("POST /api/modules/:moduleId/reflection", () => {
    it("should save reflection with valid data", async () => {
      const response = await authPost(
        `/api/modules/${moduleId}/reflection`,
        authToken,
        {
          reflectionId: reflectionId,
          userId: studentUserId,
          answer: "This is my reflection answer for testing.",
          timeSpent: 120,
        }
      );

      expect(response.status).toBe(200);
      expect(response.body.message).toBe("Reflection saved successfully");
    });

    it("should reject reflection without required fields", async () => {
      const response = await authPost(
        `/api/modules/${moduleId}/reflection`,
        authToken,
        {
          reflectionId: reflectionId,
        }
      );

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Missing required field(s)");
    });
  });
});
