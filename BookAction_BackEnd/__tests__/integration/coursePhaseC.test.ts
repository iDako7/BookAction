/**
 * Integration tests for Phase C improvements to Course Generation Pipeline.
 *
 * FR-4.13: PDF multi-file upload (slides + quizzes) → 201, source_type="pdf"
 * FR-4.14: Upload without slides file → 400
 * FR-4.19: POST /:draftId/generate-images → 200, IMAGES_READY status + image URL map
 * FR-4.20: generate-images on non-REVIEW draft → 400
 * FR-4.21: POST /:draftId/regenerate-image with imageKey → 200, updated URL in DB
 * FR-4.22: regenerate-image with customPrompt → customPrompt forwarded to service
 * FR-4.23: Publish from IMAGES_READY → module created with good_media_url from generated_images
 *
 * ESM mocking: jest.unstable_mockModule must be called before dynamic import of setup.
 */
import { jest } from "@jest/globals";

const mockGenerateStructure = jest.fn();
const mockCompleteVisionJSON = jest.fn();
const mockGenerateImage = jest.fn();
const mockGenerateAll = jest.fn();
const mockRegenerateOne = jest.fn();

// Mock 1: AIProvider — same pattern as Phase B tests
jest.unstable_mockModule("../../src/services/ai/AIProviderFactory.js", () => ({
  createAIProvider: () => ({
    generateStructure: mockGenerateStructure,
    completeVisionJSON: mockCompleteVisionJSON,
    generateImage: mockGenerateImage,
  }),
}));

// Mock 2: ImageGenerationService — prevents real disk writes / AI calls
jest.unstable_mockModule("../../src/services/ImageGenerationService.js", () => ({
  ImageGenerationService: jest.fn().mockImplementation(() => ({
    generateAll: mockGenerateAll,
    regenerateOne: mockRegenerateOne,
  })),
}));

// Dynamic import AFTER mock registration (ESM requirement)
const { app, prisma } = await import("../../tests/setup.js");
const { default: request } = await import("supertest");
const { default: bcrypt } = await import("bcrypt");

// ─── Mock Data ────────────────────────────────────────────────────────────────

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

// Image URL map returned by the mocked ImageGenerationService.generateAll
const MOCK_GENERATED_IMAGES: Record<string, string> = {
  theme: "/media/courses/1/theme.png",
  "concept-0-good": "/media/courses/1/concept-0-good.png",
  "concept-0-bad": "/media/courses/1/concept-0-bad.png",
  "concept-1-good": "/media/courses/1/concept-1-good.png",
  "concept-1-bad": "/media/courses/1/concept-1-bad.png",
};

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe("Course Generation Phase C Integration Tests", () => {
  let teacherToken: string;
  let teacherId: number;

  let createdDraftIds: number[] = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("password123", 10);

    const teacher = await prisma.user.create({
      data: {
        email: "phase-c-teacher1@test.com",
        username: "phase_c_teacher1",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacherId = teacher.id;

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "phase-c-teacher1@test.com", password: "password123" });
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
        where: { email: "phase-c-teacher1@test.com" },
      });
    } catch (_) {}

    await prisma.$disconnect();
  });

  beforeEach(() => {
    mockGenerateStructure.mockClear();
    mockCompleteVisionJSON.mockClear();
    mockGenerateImage.mockClear();
    mockGenerateAll.mockClear();
    mockRegenerateOne.mockClear();
  });

  // ─── FR-4.13: PDF multi-file upload ──────────────────────────────────────

  describe("FR-4.13: POST /api/courses/upload — PDF multi-file upload", () => {
    it("should accept slides + quizzes PDF upload, return 201 with source_type=pdf", async () => {
      const slidesBuffer = Buffer.from("%PDF-1.4 slides content");
      const quizBuffer = Buffer.from("%PDF-1.4 quiz content");

      const response = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacherToken}`)
        .field("title", "PDF Course Upload Test")
        .attach("slides", slidesBuffer, {
          filename: "slides.pdf",
          contentType: "application/pdf",
        })
        .attach("quizzes", quizBuffer, {
          filename: "quiz.pdf",
          contentType: "application/pdf",
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty("draftId");
      expect(response.body.status).toBe("DRAFT");

      const draftId = response.body.draftId;
      createdDraftIds.push(draftId);

      // DB should reflect source_type="pdf" and have source_files metadata
      const draft = await prisma.course_draft.findUnique({ where: { id: draftId } });
      expect(draft).not.toBeNull();
      expect(draft!.source_type).toBe("pdf");
      expect(draft!.source_files).not.toBeNull();
    });
  });

  // ─── FR-4.14: Upload without slides file ─────────────────────────────────

  describe("FR-4.14: POST /api/courses/upload — missing slides file", () => {
    it("should return 400 when no slides file is attached", async () => {
      const response = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacherToken}`)
        .field("title", "No Slides Test");

      expect(response.status).toBe(400);
    });
  });

  // ─── FR-4.19: Generate images ─────────────────────────────────────────────

  describe("FR-4.19: POST /api/courses/:draftId/generate-images", () => {
    it("should return 200 with IMAGES_READY status and image URL map", async () => {
      // Step 1: create a REVIEW-status draft directly in DB
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacherId,
          title: "Phase C Generate Images Test",
          source_content: "",
          source_type: "pdf",
          status: "REVIEW",
          generated_json: MOCK_COURSE_JSON_V2 as any,
        },
      });
      createdDraftIds.push(draft.id);

      // Step 2: mock generateAll to return image URL map
      mockGenerateAll.mockResolvedValueOnce(MOCK_GENERATED_IMAGES);

      // Step 3: call generate-images
      const response = await request(app)
        .post(`/api/courses/${draft.id}/generate-images`)
        .set("Authorization", `Bearer ${teacherToken}`);

      // Step 4: expect 200 with IMAGES_READY and image map
      expect(response.status).toBe(200);
      expect(response.body.status).toBe("IMAGES_READY");
      expect(response.body.images).toEqual(MOCK_GENERATED_IMAGES);

      // Step 5: DB reflects updated state
      const updatedDraft = await prisma.course_draft.findUnique({ where: { id: draft.id } });
      expect(updatedDraft!.status).toBe("IMAGES_READY");
      expect(updatedDraft!.generated_images).toEqual(MOCK_GENERATED_IMAGES);
    });
  });

  // ─── FR-4.20: Generate images on non-REVIEW draft ────────────────────────

  describe("FR-4.20: POST /api/courses/:draftId/generate-images — wrong status", () => {
    it("should return 400 when draft is not in REVIEW status", async () => {
      // Step 1: create a DRAFT-status draft (not yet REVIEW)
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacherId,
          title: "Phase C Wrong Status Test",
          source_content: "",
          source_type: "pdf",
          status: "DRAFT",
        },
      });
      createdDraftIds.push(draft.id);

      // Step 2: call generate-images on DRAFT (not REVIEW)
      const response = await request(app)
        .post(`/api/courses/${draft.id}/generate-images`)
        .set("Authorization", `Bearer ${teacherToken}`);

      // Step 3: expect 400
      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("error");

      // Step 4: ImageGenerationService.generateAll must NOT have been called
      expect(mockGenerateAll).not.toHaveBeenCalled();
    });
  });

  // ─── FR-4.21: Regenerate single image ────────────────────────────────────

  describe("FR-4.21: POST /api/courses/:draftId/regenerate-image — by key", () => {
    it("should return 200 and update only the specified image URL in DB", async () => {
      const updatedImageUrl = "/media/courses/1/theme-v2.png";

      // Step 1: create an IMAGES_READY draft with generated_images
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacherId,
          title: "Phase C Regenerate Image Test",
          source_content: "",
          source_type: "pdf",
          status: "IMAGES_READY",
          generated_json: MOCK_COURSE_JSON_V2 as any,
          generated_images: MOCK_GENERATED_IMAGES as any,
        },
      });
      createdDraftIds.push(draft.id);

      // Step 2: mock regenerateOne to return new URL
      mockRegenerateOne.mockResolvedValueOnce(updatedImageUrl);

      // Step 3: call regenerate-image for "theme" key
      const response = await request(app)
        .post(`/api/courses/${draft.id}/regenerate-image`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ imageKey: "theme" });

      // Step 4: expect 200
      expect(response.status).toBe(200);

      // Step 5: DB reflects updated theme URL, others unchanged
      const updatedDraft = await prisma.course_draft.findUnique({ where: { id: draft.id } });
      const images = updatedDraft!.generated_images as Record<string, string>;
      expect(images["theme"]).toBe(updatedImageUrl);
      expect(images["concept-0-good"]).toBe(MOCK_GENERATED_IMAGES["concept-0-good"]);
    });
  });

  // ─── FR-4.22: Regenerate with custom prompt ───────────────────────────────

  describe("FR-4.22: POST /api/courses/:draftId/regenerate-image — customPrompt forwarding", () => {
    it("should forward customPrompt to the service when provided", async () => {
      const customPrompt = "A bright sunny pizza with kids celebrating around it";

      // Step 1: create an IMAGES_READY draft
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacherId,
          title: "Phase C Custom Prompt Test",
          source_content: "",
          source_type: "pdf",
          status: "IMAGES_READY",
          generated_json: MOCK_COURSE_JSON_V2 as any,
          generated_images: MOCK_GENERATED_IMAGES as any,
        },
      });
      createdDraftIds.push(draft.id);

      // Step 2: mock regenerateOne
      mockRegenerateOne.mockResolvedValueOnce("/media/courses/1/theme-custom.png");

      // Step 3: call regenerate-image with customPrompt
      const response = await request(app)
        .post(`/api/courses/${draft.id}/regenerate-image`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ imageKey: "theme", customPrompt });

      // Step 4: expect 200
      expect(response.status).toBe(200);

      // Step 5: verify mockRegenerateOne was called with the customPrompt
      expect(mockRegenerateOne).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.objectContaining({ key: "theme", prompt: customPrompt }),
      );
    });
  });

  // ─── FR-4.23: Publish from IMAGES_READY ──────────────────────────────────

  describe("FR-4.23: POST /api/courses/:draftId/publish — from IMAGES_READY", () => {
    it("should create module with good_media_url from generated_images", async () => {
      // Step 1: create an IMAGES_READY draft
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacherId,
          title: "Phase C Publish IMAGES_READY Test",
          source_content: "",
          source_type: "pdf",
          status: "IMAGES_READY",
          generated_json: MOCK_COURSE_JSON_V2 as any,
          generated_images: MOCK_GENERATED_IMAGES as any,
        },
      });
      createdDraftIds.push(draft.id);

      // Step 2: publish from IMAGES_READY
      const response = await request(app)
        .post(`/api/courses/${draft.id}/publish`)
        .set("Authorization", `Bearer ${teacherToken}`);

      // Step 3: expect 201 with moduleId
      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty("moduleId");

      const moduleId = response.body.moduleId;

      // Step 4: verify tutorial has good_media_url from generated_images
      const concept = await prisma.concept.findFirst({
        where: { module_id: moduleId },
        include: { tutorials: true },
      });
      expect(concept).not.toBeNull();
      expect(concept!.tutorials[0].good_media_url).toBe(
        MOCK_GENERATED_IMAGES["concept-0-good"],
      );

      // Step 5: clean up the created module
      await prisma.module.delete({ where: { id: moduleId } }).catch(() => {});
    });
  });
});
