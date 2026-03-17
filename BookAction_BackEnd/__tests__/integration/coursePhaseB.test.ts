/**
 * Integration tests for Phase B improvements to Course Generation Pipeline.
 *
 * FR-4.15: POST /api/courses/:draftId/generate — vision model for PDF-sourced drafts
 *   FR-4.15a: should call completeVisionJSON (not generateStructure) for pdf-type draft
 *   FR-4.15b: should return 200 and REVIEW status when vision model returns valid JSON
 *   FR-4.15c: should still use generateStructure for non-pdf drafts (backward compat)
 *
 * ESM mocking: jest.unstable_mockModule must be called before dynamic import of setup.
 */
import { jest } from "@jest/globals";

const mockGenerateStructure = jest.fn();
const mockCompleteVisionJSON = jest.fn();

jest.unstable_mockModule("../../src/services/ai/AIProviderFactory.js", () => ({
  createAIProvider: () => ({
    generateStructure: mockGenerateStructure,
    completeVisionJSON: mockCompleteVisionJSON,
  }),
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

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe("Course Generation Phase B Integration Tests", () => {
  let teacherToken: string;
  let teacherId: number;

  let createdDraftIds: number[] = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("password123", 10);

    const teacher = await prisma.user.create({
      data: {
        email: "phase-b-teacher1@test.com",
        username: "phase_b_teacher1",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacherId = teacher.id;

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "phase-b-teacher1@test.com", password: "password123" });
    teacherToken = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    try {
      await prisma.course_draft.deleteMany({
        where: { id: { in: createdDraftIds } },
      });
    } catch (_) {}

    try {
      await prisma.user.deleteMany({
        where: { email: "phase-b-teacher1@test.com" },
      });
    } catch (_) {}

    await prisma.$disconnect();
  });

  beforeEach(() => {
    mockGenerateStructure.mockClear();
    mockCompleteVisionJSON.mockClear();
  });

  // ─── FR-4.15: vision model dispatch for PDF drafts ───────────────────────

  describe("FR-4.15: POST /api/courses/:draftId/generate — PDF vision routing", () => {
    it("FR-4.15a: should call completeVisionJSON (not generateStructure) for pdf-type draft", async () => {
      // Step 1: create a pdf-type draft directly in DB
      // (source_content empty string — nullable migration not done yet)
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacherId,
          title: "Phase B PDF Vision Test",
          source_content: "",
          source_type: "pdf",
          status: "DRAFT",
        },
      });
      createdDraftIds.push(draft.id);

      // Step 2: set up vision mock to return valid course JSON
      mockCompleteVisionJSON.mockResolvedValueOnce(MOCK_COURSE_JSON_V2);

      // Step 3: call generate
      await request(app)
        .post(`/api/courses/${draft.id}/generate`)
        .set("Authorization", `Bearer ${teacherToken}`);

      // Step 4: completeVisionJSON must have been called, NOT generateStructure
      expect(mockCompleteVisionJSON).toHaveBeenCalledTimes(1);
      expect(mockGenerateStructure).not.toHaveBeenCalled();
    });

    it("FR-4.15b: should return 200 and REVIEW status when vision model returns valid JSON", async () => {
      // Step 1: create a pdf-type draft directly in DB
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacherId,
          title: "Phase B PDF Valid JSON Test",
          source_content: "",
          source_type: "pdf",
          status: "DRAFT",
        },
      });
      createdDraftIds.push(draft.id);

      // Step 2: vision mock returns valid V2 course JSON
      mockCompleteVisionJSON.mockResolvedValueOnce(MOCK_COURSE_JSON_V2);

      // Step 3: call generate
      const response = await request(app)
        .post(`/api/courses/${draft.id}/generate`)
        .set("Authorization", `Bearer ${teacherToken}`);

      // Step 4: expect 200 with REVIEW status
      expect(response.status).toBe(200);
      expect(response.body.status).toBe("REVIEW");

      // Step 5: DB reflects REVIEW state
      const updatedDraft = await prisma.course_draft.findUnique({ where: { id: draft.id } });
      expect(updatedDraft!.status).toBe("REVIEW");
      expect(updatedDraft!.generated_json).not.toBeNull();
    });

    it("FR-4.15c: should still use generateStructure for non-pdf drafts (backward compat)", async () => {
      // Step 1: upload a markdown draft (non-pdf)
      mockGenerateStructure.mockResolvedValueOnce(MOCK_COURSE_JSON_V2);

      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacherToken}`)
        .field("title", "Phase B Backward Compat Course")
        .attach("file", Buffer.from("# Backward Compat\n\nSome content."), {
          filename: "compat.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      // Step 2: call generate
      const response = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacherToken}`);

      // Step 3: generateStructure must have been called, NOT completeVisionJSON
      expect(response.status).toBe(200);
      expect(mockGenerateStructure).toHaveBeenCalledTimes(1);
      expect(mockCompleteVisionJSON).not.toHaveBeenCalled();
    });
  });
});
