/**
 * Integration tests for Phase A improvements to Course Generation Pipeline.
 *
 * FR-4.17: POST /api/courses/:draftId/generate — ownership check (403 for non-owner)
 * FR-4.18: PUT  /api/courses/:draftId          — ownership check (403 for non-owner)
 * FR-4.16: POST /api/courses/:draftId/generate — Zod validation of AI output (502 on invalid)
 *
 * ESM mocking: jest.unstable_mockModule must be called before dynamic import of setup.
 */
import { jest } from "@jest/globals";

const mockGenerateStructure = jest.fn();

jest.unstable_mockModule("../../src/services/ai/AIProviderFactory.js", () => ({
  createAIProvider: () => ({ generateStructure: mockGenerateStructure }),
}));

// Dynamic import AFTER mock registration (ESM requirement)
const { app, prisma } = await import("../../tests/setup.js");
const { default: request } = await import("supertest");
const { default: bcrypt } = await import("bcrypt");

// ─── V2 Valid Mock JSON ───────────────────────────────────────────────────────

const MOCK_COURSE_JSON_V2 = {
  title: "Fractions in Everyday Life",
  theme: {
    title: "Pizza Party Math",
    context: "We use fractions every time we share food or split a bill.",
    media_prompt: "Children sharing a pizza divided into 8 slices",
  },
  concepts: [
    {
      title: "What is a Fraction?",
      definition: "A fraction represents a part of a whole.",
      why_it_works: "Equal parts let us compare portions precisely.",
      order_index: 1,
      tutorials: [
        {
          good_story: "Maria ate 1/4 of her apple.",
          good_media_prompt: "Apple cut into four equal quarters",
          bad_story: "Maria broke her apple and ate some.",
          bad_media_prompt: "Messily broken apple",
          order_index: 1,
        },
      ],
      quizzes: [
        {
          question: "Q1?",
          options: ["A", "B", "C", "D"],
          correct_option_index: 0,
          explanation: "A is correct",
          order_index: 1,
        },
        {
          question: "Q2?",
          options: ["A", "B", "C", "D"],
          correct_option_index: 1,
          explanation: "B is correct",
          order_index: 2,
        },
      ],
      summaries: [{ content: "Summary.", order_index: 1 }],
    },
    {
      title: "Comparing Fractions",
      definition: "Comparing fractions means deciding which is larger or smaller.",
      why_it_works: "Common denominators make comparison straightforward.",
      order_index: 2,
      tutorials: [
        {
          good_story: "Jake compared 1/3 and 1/4 of a cake.",
          good_media_prompt: "Two cakes with different slice sizes",
          bad_story: "Jake guessed which piece was bigger.",
          bad_media_prompt: "Confused student looking at cake",
          order_index: 1,
        },
      ],
      quizzes: [
        {
          question: "Which is larger: 1/3 or 1/4?",
          options: ["1/3", "1/4", "They are equal", "Cannot tell"],
          correct_option_index: 0,
          explanation: "1/3 is larger because thirds are bigger than quarters",
          order_index: 1,
        },
      ],
      summaries: [{ content: "Comparing fractions summary.", order_index: 1 }],
    },
  ],
};

// ─── Invalid AI output for FR-4.16 tests ────────────────────────────────────

const INVALID_AI_OUTPUT = {
  // Missing root `title`
  theme: {
    title: "Bad Theme",
    context: "Some context",
    // Missing `media_prompt` — uses old field
    media_url: "http://example.com/image.png",
    media_type: "image",
  },
  concepts: [
    {
      title: "A Concept",
      definition: "Definition",
      why_it_works: "Reason",
      order_index: 1,
      tutorials: [
        {
          // Old V1 shape — uses `content` instead of good_story/bad_story
          content: "Tutorial content",
          media_url: "",
          order_index: 1,
        },
      ],
      // Only 1 quiz — violates minimum of 2
      quizzes: [
        {
          question: "Only quiz?",
          options: ["A", "B", "C", "D"],
          correct_option_index: 0,
          explanation: "A",
          order_index: 1,
        },
      ],
      summaries: [{ content: "Summary", order_index: 1 }],
    },
  ],
};

const ONE_QUIZ_VARIANT = {
  ...MOCK_COURSE_JSON_V2,
  concepts: [
    {
      ...MOCK_COURSE_JSON_V2.concepts[0],
      quizzes: [MOCK_COURSE_JSON_V2.concepts[0].quizzes[0]], // only 1 quiz
    },
    MOCK_COURSE_JSON_V2.concepts[1],
  ],
};

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe("Course Generation V2 Integration Tests", () => {
  let teacher1Token: string;
  let teacher1Id: number;
  let teacher2Token: string;

  let createdDraftIds: number[] = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("password123", 10);

    const teacher1 = await prisma.user.create({
      data: {
        email: "v2-teacher1@test.com",
        username: "v2_teacher1",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacher1Id = teacher1.id;

    await prisma.user.create({
      data: {
        email: "v2-teacher2@test.com",
        username: "v2_teacher2",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });

    const t1Login = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "v2-teacher1@test.com", password: "password123" });
    teacher1Token = t1Login.body.data.accessToken;

    const t2Login = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "v2-teacher2@test.com", password: "password123" });
    teacher2Token = t2Login.body.data.accessToken;
  });

  afterAll(async () => {
    try {
      await prisma.course_draft.deleteMany({
        where: { id: { in: createdDraftIds } },
      });
    } catch (_) {}

    try {
      await prisma.user.deleteMany({
        where: {
          email: { in: ["v2-teacher1@test.com", "v2-teacher2@test.com"] },
        },
      });
    } catch (_) {}

    await prisma.$disconnect();
  });

  beforeEach(() => {
    mockGenerateStructure.mockClear();
  });

  // ─── FR-4.17: generate — ownership check ─────────────────────────────────

  describe("FR-4.17: POST /api/courses/:draftId/generate — ownership check", () => {
    it("should return 403 when teacher2 calls generate on teacher1's draft", async () => {
      // Step 1: teacher1 uploads a draft
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Teacher1 Ownership Course")
        .attach("file", Buffer.from("# Ownership Test\n\nSome content."), {
          filename: "ownership.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      // Step 2: teacher2 attempts to generate on teacher1's draft
      const response = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacher2Token}`);

      // Step 3: expect 403
      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty("error");

      // Step 4: AI provider must NOT have been called
      expect(mockGenerateStructure).not.toHaveBeenCalled();

      // Step 5: DB state unchanged
      const draft = await prisma.course_draft.findUnique({ where: { id: draftId } });
      expect(draft!.status).toBe("DRAFT");
      expect(draft!.generated_json).toBeNull();
    });
  });

  // ─── FR-4.18: edit draft — ownership check ───────────────────────────────

  describe("FR-4.18: PUT /api/courses/:draftId — ownership check", () => {
    it("should return 403 when teacher2 calls edit on teacher1's draft", async () => {
      // Step 1: teacher1 uploads a draft
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Teacher1 Edit Ownership Course")
        .attach("file", Buffer.from("# Edit Ownership\n\nContent."), {
          filename: "edit-ownership.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      // Step 2: teacher2 attempts to edit teacher1's draft
      const response = await request(app)
        .put(`/api/courses/${draftId}`)
        .set("Authorization", `Bearer ${teacher2Token}`)
        .send({ edited_json: { ...MOCK_COURSE_JSON_V2, title: "Hijacked Title" } });

      // Step 3: expect 403
      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty("error");

      // Step 4: DB state unchanged — edited_json still null
      const draft = await prisma.course_draft.findUnique({ where: { id: draftId } });
      expect(draft!.edited_json).toBeNull();
    });
  });

  // ─── FR-4.16: generate — Zod validation of AI output ────────────────────

  describe("FR-4.16: POST /api/courses/:draftId/generate — Zod validation", () => {
    it("should return 502 when AI returns a structure that fails Zod validation", async () => {
      // Step 1: mock returns invalid output
      mockGenerateStructure.mockResolvedValueOnce(INVALID_AI_OUTPUT);

      // Step 2: teacher1 uploads a draft
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Zod Validation Test Course")
        .attach("file", Buffer.from("# Zod Test\n\nContent."), {
          filename: "zod-test.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      // Step 3: call generate
      const response = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      // Step 4: expect 502 (bad gateway — upstream AI returned garbage)
      expect(response.status).toBe(502);
      expect(response.body).toHaveProperty("error");

      // Step 5: DB state unchanged
      const draft = await prisma.course_draft.findUnique({ where: { id: draftId } });
      expect(draft!.status).toBe("DRAFT");
      expect(draft!.generated_json).toBeNull();
    });

    it("should accept AI output with 1 quiz per concept (relaxed minimum)", async () => {
      // Step 1: mock returns structure with only 1 quiz per concept (now valid)
      mockGenerateStructure.mockResolvedValueOnce(ONE_QUIZ_VARIANT);

      // Step 2: teacher1 uploads a draft
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Min Quiz Test Course")
        .attach("file", Buffer.from("# Min Quiz Test\n\nContent."), {
          filename: "min-quiz.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      // Step 3: call generate
      const response = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      // Step 4: expect 200 — 1 quiz per concept is now valid
      expect(response.status).toBe(200);
      expect(response.body.status).toBe("REVIEW");
    });
  });

  // ─── FR-4.19: publish — ownership check ─────────────────────────────────

  describe("FR-4.19: POST /api/courses/:draftId/publish — ownership check", () => {
    it("should return 403 when teacher2 calls publish on teacher1's draft", async () => {
      // Step 1: teacher1 uploads a draft and generates (moves to REVIEW)
      mockGenerateStructure.mockResolvedValueOnce(MOCK_COURSE_JSON_V2);

      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Teacher1 Publish Ownership Course")
        .attach("file", Buffer.from("# Publish Ownership Test\n\nContent."), {
          filename: "publish-ownership.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      const genRes = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);
      expect(genRes.status).toBe(200);
      expect(genRes.body.status).toBe("REVIEW");

      // Step 2: teacher2 attempts to publish teacher1's REVIEW draft
      const response = await request(app)
        .post(`/api/courses/${draftId}/publish`)
        .set("Authorization", `Bearer ${teacher2Token}`);

      // Step 3: expect 403
      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty("error");

      // Step 4: DB state unchanged — still REVIEW, no module created
      const draft = await prisma.course_draft.findUnique({ where: { id: draftId } });
      expect(draft!.status).toBe("REVIEW");
      expect(draft!.published_module_id).toBeNull();
    });
  });
});
