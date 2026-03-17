/**
 * Phase D — Consolidated Integration Tests for Course Generation Pipeline.
 *
 * Single authoritative file covering FR-4.13 through FR-4.24 and FR-PDF-1 through FR-PDF-4.
 *
 * FR-4.13: PDF multi-file upload → 201, source_type="pdf"
 * FR-4.14: Upload without slides file → 400
 * FR-4.15: Generate from PDF → calls completeVisionJSON, REVIEW status
 *   FR-4.15a: should call completeVisionJSON (not generateStructure) for pdf-type draft
 *   FR-4.15b: should return 200 and REVIEW status when vision model returns valid JSON
 *   FR-4.15c: should still use generateStructure for non-pdf drafts (backward compat)
 * FR-4.16: Invalid AI output → 502
 * FR-4.17: Ownership check on generate → 403
 * FR-4.18: Ownership check on edit → 403
 * FR-4.19: Generate images → IMAGES_READY status + image URL map
 * FR-4.20: Generate images on non-REVIEW draft → 400
 * FR-4.21: Regenerate single image by key → updated URL in DB
 * FR-4.22: Regenerate with customPrompt → forwarded to service
 * FR-4.23: Publish from IMAGES_READY → module with image URLs
 * FR-4.24: Backward compat: .md upload → 201, source_type="markdown"
 * FR-PDF-1: Upload slides + quizzes PDFs → files saved on disk at tmp/uploads/<draftId>/
 * FR-PDF-2: generateStructure with PDF source → calls completeVisionJSON with system+user messages
 * FR-PDF-3: generateStructure messages include image_url parts when pages are extracted
 * FR-PDF-4: completeVisionJSON strips markdown fences before JSON.parse
 *
 * ESM mocking: jest.unstable_mockModule must be called before dynamic import of setup.
 */
import { jest } from "@jest/globals";

const mockGenerateStructure = jest.fn();
const mockCompleteVisionJSON = jest.fn();
const mockGenerateImage = jest.fn();
const mockGenerateAll = jest.fn();
const mockRegenerateOne = jest.fn();

// Mock 1: AIProvider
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

// Mock 3: PdfProcessor — prevents real PDF file I/O in FR-PDF-2/3 tests
const mockExtractPages = jest.fn();
jest.unstable_mockModule("../../src/services/PdfProcessor.js", () => ({
  PdfProcessor: jest.fn().mockImplementation(() => ({
    extractPages: mockExtractPages,
  })),
}));

// Dynamic import AFTER mock registration (ESM requirement)
const { app, prisma } = await import("../../tests/setup.js");
const { default: request } = await import("supertest");
const { default: bcrypt } = await import("bcrypt");
const { promises: fsPromises } = await import("fs");
const { default: path } = await import("path");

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

const MOCK_GENERATED_IMAGES: Record<string, string> = {
  theme: "/media/courses/1/theme.png",
  "concept-0-good": "/media/courses/1/concept-0-good.png",
  "concept-0-bad": "/media/courses/1/concept-0-bad.png",
  "concept-1-good": "/media/courses/1/concept-1-good.png",
  "concept-1-bad": "/media/courses/1/concept-1-bad.png",
};

const INVALID_AI_OUTPUT = {
  // Missing root `title`
  theme: {
    title: "Bad Theme",
    context: "Some context",
    // Missing `media_prompt` — uses old field name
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

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe("Course Generation Phase D Consolidated Integration Tests", () => {
  let teacher1Token: string;
  let teacher1Id: number;
  let teacher2Token: string;

  let createdDraftIds: number[] = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("password123", 10);

    const teacher1 = await prisma.user.create({
      data: {
        email: "phase-d-teacher1@test.com",
        username: "phase_d_teacher1",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacher1Id = teacher1.id;

    await prisma.user.create({
      data: {
        email: "phase-d-teacher2@test.com",
        username: "phase_d_teacher2",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });

    const t1Login = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "phase-d-teacher1@test.com", password: "password123" });
    teacher1Token = t1Login.body.data.accessToken;

    const t2Login = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "phase-d-teacher2@test.com", password: "password123" });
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
          email: { in: ["phase-d-teacher1@test.com", "phase-d-teacher2@test.com"] },
        },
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
    mockExtractPages.mockClear();
  });

  // ─── FR-4.13: PDF multi-file upload ──────────────────────────────────────

  describe("FR-4.13: POST /api/courses/upload — PDF multi-file upload", () => {
    it("should accept slides + quizzes PDF upload, return 201 with source_type=pdf", async () => {
      const slidesBuffer = Buffer.from("%PDF-1.4 slides content");
      const quizBuffer = Buffer.from("%PDF-1.4 quiz content");

      const response = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Phase D PDF Upload Test")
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
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Phase D No Slides Test");

      expect(response.status).toBe(400);
    });
  });

  // ─── FR-4.15: Generate from PDF — vision model routing ───────────────────

  describe("FR-4.15: POST /api/courses/:draftId/generate — PDF vision routing", () => {
    it("FR-4.15a: should call completeVisionJSON (not generateStructure) for pdf-type draft", async () => {
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacher1Id,
          title: "Phase D PDF Vision Test",
          source_content: "",
          source_type: "pdf",
          status: "DRAFT",
        },
      });
      createdDraftIds.push(draft.id);

      mockCompleteVisionJSON.mockResolvedValueOnce(MOCK_COURSE_JSON_V2);

      await request(app)
        .post(`/api/courses/${draft.id}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(mockCompleteVisionJSON).toHaveBeenCalledTimes(1);
      expect(mockGenerateStructure).not.toHaveBeenCalled();
    });

    it("FR-4.15b: should return 200 and REVIEW status when vision model returns valid JSON", async () => {
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacher1Id,
          title: "Phase D PDF Valid JSON Test",
          source_content: "",
          source_type: "pdf",
          status: "DRAFT",
        },
      });
      createdDraftIds.push(draft.id);

      mockCompleteVisionJSON.mockResolvedValueOnce(MOCK_COURSE_JSON_V2);

      const response = await request(app)
        .post(`/api/courses/${draft.id}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("REVIEW");

      const updatedDraft = await prisma.course_draft.findUnique({ where: { id: draft.id } });
      expect(updatedDraft!.status).toBe("REVIEW");
      expect(updatedDraft!.generated_json).not.toBeNull();
    });

    it("FR-4.15c: should still use generateStructure for non-pdf drafts (backward compat)", async () => {
      mockGenerateStructure.mockResolvedValueOnce(MOCK_COURSE_JSON_V2);

      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Phase D Backward Compat Course")
        .attach("file", Buffer.from("# Backward Compat\n\nSome content."), {
          filename: "compat.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      const response = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(200);
      expect(mockGenerateStructure).toHaveBeenCalledTimes(1);
      expect(mockCompleteVisionJSON).not.toHaveBeenCalled();
    });
  });

  // ─── FR-4.16: Invalid AI output → 502 ────────────────────────────────────

  describe("FR-4.16: POST /api/courses/:draftId/generate — Zod validation of AI output", () => {
    it("should return 502 when AI returns a structure that fails Zod validation", async () => {
      mockGenerateStructure.mockResolvedValueOnce(INVALID_AI_OUTPUT);

      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Phase D Zod Validation Test")
        .attach("file", Buffer.from("# Zod Test\n\nContent."), {
          filename: "zod-test.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      const response = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(502);
      expect(response.body).toHaveProperty("error");

      const draft = await prisma.course_draft.findUnique({ where: { id: draftId } });
      expect(draft!.status).toBe("DRAFT");
      expect(draft!.generated_json).toBeNull();
    });
  });

  // ─── FR-4.17: Ownership check on generate → 403 ──────────────────────────

  describe("FR-4.17: POST /api/courses/:draftId/generate — ownership check", () => {
    it("should return 403 when teacher2 calls generate on teacher1's draft", async () => {
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Phase D Ownership Generate Course")
        .attach("file", Buffer.from("# Ownership Test\n\nSome content."), {
          filename: "ownership.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      const response = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacher2Token}`);

      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty("error");
      expect(mockGenerateStructure).not.toHaveBeenCalled();

      const draft = await prisma.course_draft.findUnique({ where: { id: draftId } });
      expect(draft!.status).toBe("DRAFT");
      expect(draft!.generated_json).toBeNull();
    });
  });

  // ─── FR-4.18: Ownership check on edit → 403 ──────────────────────────────

  describe("FR-4.18: PUT /api/courses/:draftId — ownership check", () => {
    it("should return 403 when teacher2 calls edit on teacher1's draft", async () => {
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Phase D Edit Ownership Course")
        .attach("file", Buffer.from("# Edit Ownership\n\nContent."), {
          filename: "edit-ownership.md",
          contentType: "text/markdown",
        });

      expect(uploadRes.status).toBe(201);
      const draftId = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      const response = await request(app)
        .put(`/api/courses/${draftId}`)
        .set("Authorization", `Bearer ${teacher2Token}`)
        .send({ edited_json: { ...MOCK_COURSE_JSON_V2, title: "Hijacked Title" } });

      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty("error");

      const draft = await prisma.course_draft.findUnique({ where: { id: draftId } });
      expect(draft!.edited_json).toBeNull();
    });
  });

  // ─── FR-4.19: Generate images → IMAGES_READY + URL map ───────────────────

  describe("FR-4.19: POST /api/courses/:draftId/generate-images", () => {
    it("should return 200 with IMAGES_READY status and image URL map", async () => {
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacher1Id,
          title: "Phase D Generate Images Test",
          source_content: "",
          source_type: "pdf",
          status: "REVIEW",
          generated_json: MOCK_COURSE_JSON_V2 as any,
        },
      });
      createdDraftIds.push(draft.id);

      mockGenerateAll.mockResolvedValueOnce(MOCK_GENERATED_IMAGES);

      const response = await request(app)
        .post(`/api/courses/${draft.id}/generate-images`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("IMAGES_READY");
      expect(response.body.images).toEqual(MOCK_GENERATED_IMAGES);

      const updatedDraft = await prisma.course_draft.findUnique({ where: { id: draft.id } });
      expect(updatedDraft!.status).toBe("IMAGES_READY");
      expect(updatedDraft!.generated_images).toEqual(MOCK_GENERATED_IMAGES);
    });
  });

  // ─── FR-4.20: Generate images on non-REVIEW draft → 400 ──────────────────

  describe("FR-4.20: POST /api/courses/:draftId/generate-images — wrong status", () => {
    it("should return 400 when draft is not in REVIEW status", async () => {
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacher1Id,
          title: "Phase D Wrong Status Test",
          source_content: "",
          source_type: "pdf",
          status: "DRAFT",
        },
      });
      createdDraftIds.push(draft.id);

      const response = await request(app)
        .post(`/api/courses/${draft.id}/generate-images`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("error");
      expect(mockGenerateAll).not.toHaveBeenCalled();
    });
  });

  // ─── FR-4.21: Regenerate single image by key ─────────────────────────────

  describe("FR-4.21: POST /api/courses/:draftId/regenerate-image — by key", () => {
    it("should return 200 and update only the specified image URL in DB", async () => {
      const updatedImageUrl = "/media/courses/1/theme-v2.png";

      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacher1Id,
          title: "Phase D Regenerate Image Test",
          source_content: "",
          source_type: "pdf",
          status: "IMAGES_READY",
          generated_json: MOCK_COURSE_JSON_V2 as any,
          generated_images: MOCK_GENERATED_IMAGES as any,
        },
      });
      createdDraftIds.push(draft.id);

      mockRegenerateOne.mockResolvedValueOnce(updatedImageUrl);

      const response = await request(app)
        .post(`/api/courses/${draft.id}/regenerate-image`)
        .set("Authorization", `Bearer ${teacher1Token}`)
        .send({ imageKey: "theme" });

      expect(response.status).toBe(200);

      const updatedDraft = await prisma.course_draft.findUnique({ where: { id: draft.id } });
      const images = updatedDraft!.generated_images as Record<string, string>;
      expect(images["theme"]).toBe(updatedImageUrl);
      expect(images["concept-0-good"]).toBe(MOCK_GENERATED_IMAGES["concept-0-good"]);
    });
  });

  // ─── FR-4.22: Regenerate with customPrompt ────────────────────────────────

  describe("FR-4.22: POST /api/courses/:draftId/regenerate-image — customPrompt forwarding", () => {
    it("should forward customPrompt to the service when provided", async () => {
      const customPrompt = "A bright sunny pizza with kids celebrating around it";

      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacher1Id,
          title: "Phase D Custom Prompt Test",
          source_content: "",
          source_type: "pdf",
          status: "IMAGES_READY",
          generated_json: MOCK_COURSE_JSON_V2 as any,
          generated_images: MOCK_GENERATED_IMAGES as any,
        },
      });
      createdDraftIds.push(draft.id);

      mockRegenerateOne.mockResolvedValueOnce("/media/courses/1/theme-custom.png");

      const response = await request(app)
        .post(`/api/courses/${draft.id}/regenerate-image`)
        .set("Authorization", `Bearer ${teacher1Token}`)
        .send({ imageKey: "theme", customPrompt });

      expect(response.status).toBe(200);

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
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacher1Id,
          title: "Phase D Publish IMAGES_READY Test",
          source_content: "",
          source_type: "pdf",
          status: "IMAGES_READY",
          generated_json: MOCK_COURSE_JSON_V2 as any,
          generated_images: MOCK_GENERATED_IMAGES as any,
        },
      });
      createdDraftIds.push(draft.id);

      const response = await request(app)
        .post(`/api/courses/${draft.id}/publish`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty("moduleId");

      const moduleId = response.body.moduleId;

      const concept = await prisma.concept.findFirst({
        where: { module_id: moduleId },
        include: { tutorials: true },
      });
      expect(concept).not.toBeNull();
      expect(concept!.tutorials[0].good_media_url).toBe(
        MOCK_GENERATED_IMAGES["concept-0-good"],
      );

      await prisma.module.delete({ where: { id: moduleId } }).catch(() => {});
    });
  });

  // ─── FR-4.24: Backward compat — .md upload → source_type="markdown" ──────

  describe("FR-4.24: POST /api/courses/upload — markdown backward compatibility", () => {
    it("should return 201 with source_type=markdown when a .md file is uploaded", async () => {
      const response = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Phase D Markdown Compat Course")
        .attach("file", Buffer.from("# Lesson\n\nSome content here."), {
          filename: "lesson.md",
          contentType: "text/markdown",
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty("draftId");

      const draftId = response.body.draftId;
      createdDraftIds.push(draftId);

      const draft = await prisma.course_draft.findUnique({ where: { id: draftId } });
      expect(draft).not.toBeNull();
      expect(draft!.source_type).toBe("markdown");
    });
  });

  // ─── FR-PDF-1: Upload slides + quizzes PDFs → files saved on disk ────────

  describe("FR-PDF-1: POST /api/courses/upload — PDF files persisted to disk", () => {
    it("should save slides.pdf and quizzes.pdf to tmp/uploads/<draftId>/ on disk", async () => {
      const slidesBuffer = Buffer.from("%PDF-1.4 slides content for disk test");
      const quizzesBuffer = Buffer.from("%PDF-1.4 quizzes content for disk test");

      const response = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "FR-PDF-1 Disk Save Test")
        .attach("slides", slidesBuffer, {
          filename: "slides.pdf",
          contentType: "application/pdf",
        })
        .attach("quizzes", quizzesBuffer, {
          filename: "quizzes.pdf",
          contentType: "application/pdf",
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty("draftId");

      const draftId = response.body.draftId;
      createdDraftIds.push(draftId);

      // Files must exist on disk at the expected paths
      const uploadDir = path.resolve(`tmp/uploads/${draftId}`);
      const slidesPath = path.join(uploadDir, "slides.pdf");
      const quizzesPath = path.join(uploadDir, "quizzes.pdf");

      await expect(fsPromises.access(slidesPath)).resolves.toBeUndefined();
      await expect(fsPromises.access(quizzesPath)).resolves.toBeUndefined();

      // Cleanup
      await fsPromises.rm(uploadDir, { recursive: true, force: true });
    });
  });

  // ─── FR-PDF-2: generateStructure → completeVisionJSON with system+user msgs ─

  describe("FR-PDF-2: POST /api/courses/:draftId/generate — messages include system role", () => {
    it("should call completeVisionJSON with a system message when source_type is pdf", async () => {
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacher1Id,
          title: "FR-PDF-2 System Message Test",
          source_content: "",
          source_type: "pdf",
          status: "DRAFT",
        },
      });
      createdDraftIds.push(draft.id);

      // extractPages returns empty array — no file I/O needed
      mockExtractPages.mockResolvedValueOnce([]);
      mockCompleteVisionJSON.mockResolvedValueOnce(MOCK_COURSE_JSON_V2);

      await request(app)
        .post(`/api/courses/${draft.id}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(mockCompleteVisionJSON).toHaveBeenCalledTimes(1);

      const callArgs = mockCompleteVisionJSON.mock.calls[0] as any[];
      const messages = callArgs[0] as Array<{ role: string; content: unknown }>;

      // Must include a system message — not just a plain user message
      const systemMessage = messages.find((m) => m.role === "system");
      expect(systemMessage).toBeDefined();
    });
  });

  // ─── FR-PDF-3: generateStructure messages include image_url parts ─────────

  describe("FR-PDF-3: POST /api/courses/:draftId/generate — messages include image_url parts", () => {
    it("should include image_url content parts when PDF pages are extracted", async () => {
      const draft = await prisma.course_draft.create({
        data: {
          teacher_id: teacher1Id,
          title: "FR-PDF-3 Image URL Parts Test",
          source_content: "",
          source_type: "pdf",
          status: "DRAFT",
        },
      });
      createdDraftIds.push(draft.id);

      // extractPages returns one page with a base64 image
      mockExtractPages.mockResolvedValueOnce([
        {
          pageNumber: 1,
          base64: "abc",
          dataUrl: "data:image/png;base64,abc",
        },
      ]);
      mockCompleteVisionJSON.mockResolvedValueOnce(MOCK_COURSE_JSON_V2);

      await request(app)
        .post(`/api/courses/${draft.id}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(mockCompleteVisionJSON).toHaveBeenCalledTimes(1);

      const callArgs = mockCompleteVisionJSON.mock.calls[0] as any[];
      const messages = callArgs[0] as Array<{ role: string; content: unknown }>;

      // The user message content must be an array containing an image_url part
      const userMessage = messages.find((m) => m.role === "user");
      expect(userMessage).toBeDefined();
      expect(Array.isArray(userMessage!.content)).toBe(true);

      const contentParts = userMessage!.content as Array<{ type: string }>;
      const imageUrlPart = contentParts.find((p) => p.type === "image_url");
      expect(imageUrlPart).toBeDefined();
    });
  });

  // ─── FR-PDF-4: completeVisionJSON strips markdown fences ─────────────────

  describe("FR-PDF-4: OpenRouterProvider.completeVisionJSON — strips markdown fences", () => {
    it("should strip ```json ... ``` fences before parsing the AI response", async () => {
      // This is a unit-style test exercising OpenRouterProvider directly.
      // We mock the OpenAI client via jest.unstable_mockModule at the module level
      // is not feasible here (already loaded), so we mock via dynamic import
      // of a fresh module scope using a separate describe-level mock.
      //
      // Strategy: mock the chat.completions.create on the instance using
      // jest.spyOn after constructing the provider with a spy on the constructor.

      const mockChatCreate = jest.fn<() => Promise<any>>().mockResolvedValueOnce({
        choices: [{ message: { content: "```json\n{\"title\":\"Test\"}\n```" } }],
      });

      // Dynamically import OpenRouterProvider — it was NOT mocked at module level
      // in this file, so the real module is used. We spy on the OpenAI client
      // instance created inside the constructor.
      const { OpenRouterProvider } = await import("../../src/services/ai/OpenRouterProvider.js");

      const provider = new OpenRouterProvider();

      // Access the private client and replace its chat.completions.create
      const clientAny = (provider as any).client;
      jest.spyOn(clientAny.chat.completions, "create").mockImplementationOnce(mockChatCreate);

      const result = await provider.completeVisionJSON([{ role: "user", content: "test" }]);

      expect(result).toEqual({ title: "Test" });
    });
  });
});
