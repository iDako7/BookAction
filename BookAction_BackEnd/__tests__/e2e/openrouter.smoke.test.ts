/**
 * E2E smoke test: OpenRouter live API
 *
 * Skipped unless OPENROUTER_API_KEY is set in the environment.
 * Run manually before deploying — NOT in CI.
 *
 *   OPENROUTER_API_KEY=sk-or-... npm test __tests__/e2e/
 */
import { jest } from "@jest/globals";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SKIP = !process.env.OPENROUTER_API_KEY;

const { app, prisma } = await import("../../tests/setup.js");
const { default: request } = await import("supertest");
const { default: bcrypt } = await import("bcrypt");
const { courseStructureSchema } = await import(
  "../../src/validation/courseValidation.js"
);
const { default: fs } = await import("fs");

const describeIf = SKIP ? describe.skip : describe;

describeIf("OpenRouter smoke test", () => {
  let teacherToken: string;
  let teacherId: number;
  let createdDraftIds: number[] = [];

  const EMAIL = "e2e-smoke-teacher@test.com";

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("password123", 10);
    const teacher = await prisma.user.upsert({
      where: { email: EMAIL },
      update: {},
      create: {
        email: EMAIL,
        username: "e2e_smoke_teacher",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacherId = teacher.id;

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: EMAIL, password: "password123" });
    teacherToken = loginRes.body.data.accessToken;
  }, 15000);

  afterAll(async () => {
    if (createdDraftIds.length > 0) {
      await prisma.course_draft
        .deleteMany({ where: { id: { in: createdDraftIds } } })
        .catch(() => {});
    }
    await prisma.user.deleteMany({ where: { email: EMAIL } }).catch(() => {});
    await prisma.$disconnect();
  });

  it(
    "generates valid course structure from a small PDF",
    async () => {
      const fixturePath = path.join(__dirname, "../fixtures/sample-slide.pdf");
      const pdfBuffer = fs.readFileSync(fixturePath);

      // 1. Upload the fixture PDF
      const uploadRes = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacherToken}`)
        .field("title", "Smoke Test: Intro to Fractions")
        .attach("slides", pdfBuffer, {
          filename: "sample-slide.pdf",
          contentType: "application/pdf",
        });

      expect(uploadRes.status).toBe(201);
      const draftId: number = uploadRes.body.draftId;
      createdDraftIds.push(draftId);

      // 2. Trigger generation (real OpenRouter call)
      const generateRes = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(generateRes.status).toBe(200);
      expect(generateRes.body.status).toBe("REVIEW");

      // 3. Fetch the draft and validate generated_json against Zod schema
      const draft = await prisma.course_draft.findUnique({
        where: { id: draftId },
      });
      expect(draft).not.toBeNull();
      expect(draft!.generated_json).not.toBeNull();

      // Zod parse passing = contract verified
      const parsed = courseStructureSchema.safeParse(draft!.generated_json);
      if (!parsed.success) {
        console.error("Schema validation errors:", parsed.error.format());
      }
      expect(parsed.success).toBe(true);
    },
    60000, // 60s timeout for real AI call
  );
});
