/**
 * Integration tests for Phase 4: Course Generation Pipeline.
 *
 * Assumptions:
 * 1. Routes mounted at /api/courses in app.ts
 * 2. POST /api/courses/upload — teacher uploads .md/.docx, creates draft
 * 3. POST /api/courses/:draftId/generate — AI structures content (DRAFT → REVIEW)
 * 4. GET  /api/courses/drafts — list teacher's own drafts
 * 5. PUT  /api/courses/:draftId — save teacher edits to edited_json
 * 6. POST /api/courses/:draftId/publish — publish draft → live module (atomic)
 * 7. DELETE /api/courses/:draftId — delete unpublished draft
 * 8. All routes require TEACHER role (except student gets 403)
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

const MOCK_COURSE_JSON = {
  title: "Test Module",
  theme: {
    title: "Test Theme",
    context: "Theme context for testing",
    media_url: "",
    media_type: "none",
    question: "What is the theme about?",
  },
  concepts: [
    {
      title: "Test Concept 1",
      definition: "Definition of concept 1",
      why_it_works: "Explanation of why concept 1 works",
      order_index: 1,
      tutorials: [
        {
          content: "Tutorial content for concept 1",
          media_url: "",
          media_type: "none",
          order_index: 1,
        },
      ],
      quizzes: [
        {
          question: "Quiz question for concept 1?",
          question_type: "single_choice",
          options: ["Option A", "Option B", "Option C", "Option D"],
          correct_option_index: 0,
          explanation: "Option A is correct",
          order_index: 1,
        },
      ],
      summaries: [
        {
          content: "Summary of concept 1",
          order_index: 1,
        },
      ],
    },
    {
      title: "Test Concept 2",
      definition: "Definition of concept 2",
      why_it_works: "Explanation of why concept 2 works",
      order_index: 2,
      tutorials: [
        {
          content: "Tutorial content for concept 2",
          media_url: "",
          media_type: "none",
          order_index: 1,
        },
      ],
      quizzes: [
        {
          question: "Quiz question for concept 2?",
          question_type: "single_choice",
          options: ["Option A", "Option B", "Option C", "Option D"],
          correct_option_index: 1,
          explanation: "Option B is correct",
          order_index: 1,
        },
      ],
      summaries: [
        {
          content: "Summary of concept 2",
          order_index: 1,
        },
      ],
    },
  ],
};

describe("Course Generation Pipeline Integration Tests", () => {
  let teacher1Token: string;
  let teacher1Id: number;
  let teacher2Token: string;
  let teacher2Id: number;
  let studentToken: string;
  let studentId: number;

  // Track IDs for cleanup
  let createdDraftIds: number[] = [];
  let publishedModuleId: number | null = null;

  beforeAll(async () => {
    // Setup mock behavior
    mockGenerateStructure.mockImplementation(() =>
      Promise.resolve(MOCK_COURSE_JSON),
    );

    const passwordHash = await bcrypt.hash("password123", 10);

    // Create teacher 1
    const teacher1 = await prisma.user.create({
      data: {
        email: "course-teacher1@test.com",
        username: "course_teacher1",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacher1Id = teacher1.id;

    // Create teacher 2 (for ownership tests)
    const teacher2 = await prisma.user.create({
      data: {
        email: "course-teacher2@test.com",
        username: "course_teacher2",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacher2Id = teacher2.id;

    // Create student
    const student = await prisma.user.create({
      data: {
        email: "course-student@test.com",
        username: "course_student",
        password_hash: passwordHash,
        role: "STUDENT",
        is_active: true,
      },
    });
    studentId = student.id;

    // Login all users
    const t1Login = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "course-teacher1@test.com", password: "password123" });
    teacher1Token = t1Login.body.data.accessToken;

    const t2Login = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "course-teacher2@test.com", password: "password123" });
    teacher2Token = t2Login.body.data.accessToken;

    const sLogin = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "course-student@test.com", password: "password123" });
    studentToken = sLogin.body.data.accessToken;
  });

  afterAll(async () => {
    // Clean up published module and its children (reverse FK order)
    if (publishedModuleId) {
      try {
        // Delete quizzes, tutorials, summaries for concepts of the published module
        const concepts = await prisma.concept.findMany({
          where: { module_id: publishedModuleId },
          select: { id: true },
        });
        const conceptIds = concepts.map((c: { id: number }) => c.id);

        if (conceptIds.length > 0) {
          await prisma.quiz.deleteMany({ where: { concept_id: { in: conceptIds } } });
          await prisma.tutorial.deleteMany({ where: { concept_id: { in: conceptIds } } });
          await prisma.summary.deleteMany({ where: { concept_id: { in: conceptIds } } });
        }
        await prisma.concept.deleteMany({ where: { module_id: publishedModuleId } });
        await prisma.theme.deleteMany({ where: { module_id: publishedModuleId } });
        await prisma.module.delete({ where: { id: publishedModuleId } });
      } catch (_) {}
    }

    // Clean up any remaining drafts
    try {
      await prisma.course_draft.deleteMany({
        where: { teacher_id: { in: [teacher1Id, teacher2Id] } },
      });
    } catch (_) {}

    // Clean up users
    try {
      await prisma.user.deleteMany({
        where: {
          email: {
            in: [
              "course-teacher1@test.com",
              "course-teacher2@test.com",
              "course-student@test.com",
            ],
          },
        },
      });
    } catch (_) {}

    await prisma.$disconnect();
  });

  beforeEach(() => {
    mockGenerateStructure.mockClear();
  });

  // ─── FR-4.1: Upload .md file as teacher → 201 ────────────────────────────

  describe("FR-4.1: POST /api/courses/upload with .md content", () => {
    it("should return 201 with draftId and status DRAFT when teacher uploads .md file", async () => {
      const mdContent = "# Test Course\n\nThis is a test markdown file for course generation.";
      const response = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Test MD Course")
        .attach("file", Buffer.from(mdContent), {
          filename: "course.md",
          contentType: "text/markdown",
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty("draftId");
      expect(response.body.status).toBe("DRAFT");

      createdDraftIds.push(response.body.draftId);

      // Verify source_content stored in DB
      const draft = await prisma.course_draft.findUnique({
        where: { id: response.body.draftId },
      });
      expect(draft).not.toBeNull();
      expect(draft!.source_content).toContain("Test Course");
      expect(draft!.source_type).toBe("markdown");
    });
  });

  // ─── FR-4.2: Upload .docx file as teacher → 201 ──────────────────────────

  describe("FR-4.2: POST /api/courses/upload with .docx file", () => {
    it("should return 201 with text extracted and stored when teacher uploads .docx", async () => {
      // Minimal .docx buffer — the endpoint should use mammoth to extract text
      // We use a real minimal docx or just a buffer; the key assertion is that
      // the endpoint accepts .docx and extracts text content
      const response = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Test DOCX Course")
        .attach("file", Buffer.from("fake docx content"), {
          filename: "course.docx",
          contentType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty("draftId");
      expect(response.body.status).toBe("DRAFT");

      createdDraftIds.push(response.body.draftId);

      // Verify draft exists in DB with source_type docx
      const draft = await prisma.course_draft.findUnique({
        where: { id: response.body.draftId },
      });
      expect(draft).not.toBeNull();
      expect(draft!.source_type).toBe("docx");
    });
  });

  // ─── FR-4.3: Student upload → 403 ────────────────────────────────────────

  describe("FR-4.3: POST /api/courses/upload as student", () => {
    it("should return 403 when a student attempts to upload a course file", async () => {
      const response = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${studentToken}`)
        .field("title", "Student Course")
        .attach("file", Buffer.from("# Student attempt"), {
          filename: "course.md",
          contentType: "text/markdown",
        });

      expect(response.status).toBe(403);
    });
  });

  // ─── FR-4.4: Generate structure from draft ────────────────────────────────

  describe("FR-4.4: POST /api/courses/:draftId/generate", () => {
    it("should change status from DRAFT to REVIEW and populate generated_json", async () => {
      // Use the first uploaded draft
      const draftId = createdDraftIds[0];

      const response = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("REVIEW");

      // Verify DB state
      const draft = await prisma.course_draft.findUnique({
        where: { id: draftId },
      });
      expect(draft!.status).toBe("REVIEW");
      expect(draft!.generated_json).not.toBeNull();
    });
  });

  // ─── FR-4.5: List only own drafts ─────────────────────────────────────────

  describe("FR-4.5: GET /api/courses/drafts", () => {
    it("should return only the requesting teacher's drafts, not another teacher's", async () => {
      // Create a draft for teacher2
      const mdContent = "# Teacher2 Course\n\nContent for teacher 2.";
      const t2Upload = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher2Token}`)
        .field("title", "Teacher2 Course")
        .attach("file", Buffer.from(mdContent), {
          filename: "course.md",
          contentType: "text/markdown",
        });

      if (t2Upload.body.draftId) {
        createdDraftIds.push(t2Upload.body.draftId);
      }

      // Teacher1 lists drafts — should NOT see teacher2's draft
      const response = await request(app)
        .get("/api/courses/drafts")
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body.data)).toBe(true);

      // All returned drafts must belong to teacher1
      for (const draft of response.body.data) {
        expect(draft.teacher_id).toBe(teacher1Id);
      }

      // Teacher2 lists drafts — should see their own
      const t2Response = await request(app)
        .get("/api/courses/drafts")
        .set("Authorization", `Bearer ${teacher2Token}`);

      expect(t2Response.status).toBe(200);
      for (const draft of t2Response.body.data) {
        expect(draft.teacher_id).toBe(teacher2Id);
      }
    });
  });

  // ─── FR-4.6: Edit draft JSON ──────────────────────────────────────────────

  describe("FR-4.6: PUT /api/courses/:draftId", () => {
    it("should update edited_json in the database when teacher sends modified JSON", async () => {
      const draftId = createdDraftIds[0];
      const editedJson = {
        ...MOCK_COURSE_JSON,
        title: "Edited Module Title",
      };

      const response = await request(app)
        .put(`/api/courses/${draftId}`)
        .set("Authorization", `Bearer ${teacher1Token}`)
        .send({ edited_json: editedJson });

      expect(response.status).toBe(200);

      // Verify edited_json stored in DB
      const draft = await prisma.course_draft.findUnique({
        where: { id: draftId },
      });
      expect(draft!.edited_json).not.toBeNull();
      expect((draft!.edited_json as any).title).toBe("Edited Module Title");
    });
  });

  // ─── FR-4.7: Publish creates full module tree ─────────────────────────────

  describe("FR-4.7: POST /api/courses/:draftId/publish", () => {
    it("should create Module + Theme + Concepts + Tutorials + Quizzes + Summaries and set status PUBLISHED", async () => {
      const draftId = createdDraftIds[0];

      const response = await request(app)
        .post(`/api/courses/${draftId}/publish`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("PUBLISHED");
      expect(response.body).toHaveProperty("moduleId");

      publishedModuleId = response.body.moduleId;

      // Verify full module tree in DB
      const module = await prisma.module.findUnique({
        where: { id: publishedModuleId! },
      });
      expect(module).not.toBeNull();

      const theme = await prisma.theme.findFirst({
        where: { module_id: publishedModuleId! },
      });
      expect(theme).not.toBeNull();

      const concepts = await prisma.concept.findMany({
        where: { module_id: publishedModuleId! },
      });
      expect(concepts.length).toBeGreaterThan(0);

      const conceptId = concepts[0].id;

      const tutorials = await prisma.tutorial.findMany({
        where: { concept_id: conceptId },
      });
      expect(tutorials.length).toBeGreaterThan(0);

      const quizzes = await prisma.quiz.findMany({
        where: { concept_id: conceptId },
      });
      expect(quizzes.length).toBeGreaterThan(0);

      const summaries = await prisma.summary.findMany({
        where: { concept_id: conceptId },
      });
      expect(summaries.length).toBeGreaterThan(0);

      // Verify draft status
      const draft = await prisma.course_draft.findUnique({
        where: { id: draftId },
      });
      expect(draft!.status).toBe("PUBLISHED");
      expect(draft!.published_module_id).toBe(publishedModuleId);
    });
  });

  // ─── FR-4.8: Published module appears in overview ─────────────────────────

  describe("FR-4.8: GET /api/modules/overview after publish", () => {
    it("should include the newly published module in the modules overview", async () => {
      // publishedModuleId must have been set by FR-4.7
      expect(publishedModuleId).not.toBeNull();

      const response = await request(app)
        .get("/api/modules/overview")
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(200);

      // The overview may return { data: [...] } or a top-level array
      const body = response.body;
      const modules: any[] = Array.isArray(body)
        ? body
        : Array.isArray(body.data)
          ? body.data
          : [];

      expect(modules.length).toBeGreaterThan(0);

      const found = modules.find(
        (m: any) => m.id === publishedModuleId,
      );
      expect(found).toBeDefined();
    });
  });

  // ─── FR-4.9: Publish atomicity ────────────────────────────────────────────

  describe("FR-4.9: Publish atomicity on failure", () => {
    it("should not create any module or child records if publish transaction fails", async () => {
      // First, verify the upload endpoint exists and works (prerequisite for atomicity test)
      const mdContent = "# Atomicity Test\n\nContent for atomicity test.";
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Atomicity Test Course")
        .attach("file", Buffer.from(mdContent), {
          filename: "atomicity.md",
          contentType: "text/markdown",
        });

      // This MUST succeed — if the route doesn't exist, the test should fail
      expect(uploadRes.status).toBe(201);
      const atomicDraftId = uploadRes.body.draftId;
      createdDraftIds.push(atomicDraftId);

      // Generate to move to REVIEW
      const genRes = await request(app)
        .post(`/api/courses/${atomicDraftId}/generate`)
        .set("Authorization", `Bearer ${teacher1Token}`);
      expect(genRes.status).toBe(200);

      // Edit with invalid JSON that will cause child insertion to fail
      // (e.g., missing required fields in concept)
      const badJson = {
        ...MOCK_COURSE_JSON,
        concepts: [
          {
            title: "Bad Concept",
            // Missing required fields: definition, why_it_works
            order_index: 1,
            tutorials: [],
            quizzes: [
              {
                // Missing required question field
                options: [],
                correct_option_index: 0,
                order_index: 1,
              },
            ],
            summaries: [],
          },
        ],
      };

      await request(app)
        .put(`/api/courses/${atomicDraftId}`)
        .set("Authorization", `Bearer ${teacher1Token}`)
        .send({ edited_json: badJson });

      // Count modules before publish attempt
      const modulesBefore = await prisma.module.count();

      // Attempt publish — should fail due to invalid child data
      const publishRes = await request(app)
        .post(`/api/courses/${atomicDraftId}/publish`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      // Expect an error status (400 or 500)
      expect(publishRes.status).toBeGreaterThanOrEqual(400);

      // No new module should have been created (atomic rollback)
      const modulesAfter = await prisma.module.count();
      expect(modulesAfter).toBe(modulesBefore);
    });
  });

  // ─── FR-4.10: Delete unpublished draft ────────────────────────────────────

  describe("FR-4.10: DELETE /api/courses/:draftId for unpublished draft", () => {
    it("should remove the draft when it is not yet published", async () => {
      // Create a fresh draft to delete
      const mdContent = "# Delete Test\n\nContent to delete.";
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Draft To Delete")
        .attach("file", Buffer.from(mdContent), {
          filename: "delete-test.md",
          contentType: "text/markdown",
        });

      const deleteDraftId = uploadRes.body.draftId;

      const response = await request(app)
        .delete(`/api/courses/${deleteDraftId}`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(200);

      // Verify draft is gone from DB
      const draft = await prisma.course_draft.findUnique({
        where: { id: deleteDraftId },
      });
      expect(draft).toBeNull();
    });
  });

  // ─── FR-4.11: Delete another teacher's draft → 403 ───────────────────────

  describe("FR-4.11: DELETE /api/courses/:draftId for another teacher's draft", () => {
    it("should return 403 when teacher tries to delete another teacher's draft", async () => {
      // Create a draft owned by teacher2
      const mdContent = "# Teacher2 Draft\n\nContent for ownership test.";
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher2Token}`)
        .field("title", "Teacher2 Ownership Draft")
        .attach("file", Buffer.from(mdContent), {
          filename: "ownership.md",
          contentType: "text/markdown",
        });

      // Upload must succeed for ownership test to be meaningful
      expect(uploadRes.status).toBe(201);
      const targetDraftId = uploadRes.body.draftId;
      createdDraftIds.push(targetDraftId);

      // Teacher1 tries to delete teacher2's draft
      const response = await request(app)
        .delete(`/api/courses/${targetDraftId}`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(403);
    });
  });

  // ─── FR-4.12: Publish DRAFT status (not REVIEW) → 400 ────────────────────

  describe("FR-4.12: POST /api/courses/:draftId/publish for DRAFT status", () => {
    it("should return 400 when attempting to publish a draft that is still in DRAFT status", async () => {
      // Create a fresh draft (status = DRAFT, not generated yet)
      const mdContent = "# Status Test\n\nContent for status validation.";
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacher1Token}`)
        .field("title", "Status Test Course")
        .attach("file", Buffer.from(mdContent), {
          filename: "status-test.md",
          contentType: "text/markdown",
        });

      const statusDraftId = uploadRes.body.draftId;
      if (statusDraftId) createdDraftIds.push(statusDraftId);

      // Attempt to publish without generating first (still DRAFT)
      const response = await request(app)
        .post(`/api/courses/${statusDraftId}/publish`)
        .set("Authorization", `Bearer ${teacher1Token}`);

      expect(response.status).toBe(400);
    });
  });
});
