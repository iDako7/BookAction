/**
 * Integration test for Bug 2: PDF Upload via single 'file' field returns 500.
 *
 * The CourseController single-file path does buffer.toString("utf-8") on
 * every non-docx file, corrupting binary PDFs. After the fix, a PDF sent
 * through the 'file' field should be handled the same as one sent via 'slides'.
 */
import { jest } from "@jest/globals";

// Mock AI provider so generate never calls a real service
const mockGenerateStructure = jest.fn();
jest.unstable_mockModule("../../src/services/ai/AIProviderFactory.js", () => ({
  createAIProvider: () => ({ generateStructure: mockGenerateStructure }),
}));

const { app, prisma } = await import("../../tests/setup.js");
const { default: request } = await import("supertest");
const { default: bcrypt } = await import("bcrypt");

describe("Bug 2 — PDF upload via single 'file' field", () => {
  let teacherToken: string;
  let teacherId: number;
  const createdDraftIds: number[] = [];

  beforeAll(async () => {
    const hash = await bcrypt.hash("password123", 10);
    const teacher = await prisma.user.create({
      data: {
        email: "pdf-upload-test@test.com",
        username: "pdf_upload_tester",
        password_hash: hash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacherId = teacher.id;

    const login = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "pdf-upload-test@test.com", password: "password123" });
    teacherToken = login.body.data.accessToken;
  });

  afterAll(async () => {
    try {
      await prisma.course_draft.deleteMany({ where: { teacher_id: teacherId } });
    } catch (_) {}
    try {
      await prisma.user.delete({ where: { id: teacherId } });
    } catch (_) {}
    await prisma.$disconnect();
  });

  it("should return 201 when a PDF is uploaded via the 'file' field", async () => {
    // Minimal PDF-like buffer with correct header
    const pdfBuffer = Buffer.from("%PDF-1.4 minimal test content");

    const response = await request(app)
      .post("/api/courses/upload")
      .set("Authorization", `Bearer ${teacherToken}`)
      .field("title", "PDF Single File Test")
      .attach("file", pdfBuffer, {
        filename: "lecture.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(201);
    expect(response.body).toHaveProperty("draftId");
    expect(response.body.status).toBe("DRAFT");

    createdDraftIds.push(response.body.draftId);

    // Verify the draft was stored with source_type = "pdf"
    const draft = await prisma.course_draft.findUnique({
      where: { id: response.body.draftId },
    });
    expect(draft).not.toBeNull();
    expect(draft!.source_type).toBe("pdf");
  });

  it("should store source_files metadata for the PDF", async () => {
    const pdfBuffer = Buffer.from("%PDF-1.4 another test");

    const response = await request(app)
      .post("/api/courses/upload")
      .set("Authorization", `Bearer ${teacherToken}`)
      .field("title", "PDF Metadata Test")
      .attach("file", pdfBuffer, {
        filename: "slides.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(201);
    createdDraftIds.push(response.body.draftId);

    const draft = await prisma.course_draft.findUnique({
      where: { id: response.body.draftId },
    });
    expect(draft!.source_files).not.toBeNull();
    const sourceFiles = draft!.source_files as Record<string, any>;
    expect(sourceFiles.slides).toBeDefined();
    expect(sourceFiles.slides.name).toBe("slides.pdf");
  });
});
