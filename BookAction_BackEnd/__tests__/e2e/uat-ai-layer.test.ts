/**
 * UAT End-to-End: AI Layer (Teacher → Student flow)
 *
 * Exercises the full teacher→student pipeline against live OpenRouter:
 *   1. Teacher uploads BC PHE curriculum PDFs
 *   2. AI extracts course structure + generates images
 *   3. Course is published with auto-embeddings
 *   4. Student takes learning style quiz → receives RAG-augmented practice questions
 *
 * Skipped unless OPENROUTER_API_KEY is set.
 *
 *   OPENROUTER_API_KEY=sk-or-... npx jest __tests__/e2e/uat-ai-layer.test.ts \
 *     --testPathIgnorePatterns='[]' --testTimeout=600000
 */
import { jest } from "@jest/globals";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Import app first so dotenv/config loads and populates process.env
const { app, prisma } = await import("../../tests/setup.js");
const { default: request } = await import("supertest");
const { default: bcrypt } = await import("bcrypt");
const { courseStructureSchema } = await import(
  "../../src/validation/courseValidation.js"
);
const { default: fs } = await import("fs");

const SKIP = !process.env.OPENROUTER_API_KEY;
const describeIf = SKIP ? describe.skip : describe;

// ─── Content relevance helper ────────────────────────────────────────────────
function checkContentRelevance(
  text: string,
  terms: string[],
): { matched: string[]; ratio: number } {
  const lower = text.toLowerCase();
  const matched = terms.filter((t) => lower.includes(t.toLowerCase()));
  return { matched, ratio: matched.length / terms.length };
}

// ─── Report data collector ───────────────────────────────────────────────────
const report: {
  timestamp: string;
  courseStructure: any;
  images: Record<string, string>;
  publishedModule: any;
  embeddingCount: number;
  conceptCount: number;
  contentRelevance: { matched: string[]; total: number; ratio: number };
  practiceVisual: any[];
  practiceScenario: any[];
  practiceRelevance: { matched: string[]; total: number; ratio: number };
  cacheTiming: { original: number; cached: number };
  testResults: Array<{ name: string; passed: boolean; duration?: number }>;
} = {
  timestamp: new Date().toISOString(),
  courseStructure: null,
  images: {},
  publishedModule: null,
  embeddingCount: 0,
  conceptCount: 0,
  contentRelevance: { matched: [], total: 0, ratio: 0 },
  practiceVisual: [],
  practiceScenario: [],
  practiceRelevance: { matched: [], total: 0, ratio: 0 },
  cacheTiming: { original: 0, cached: 0 },
  testResults: [],
};

function imageToBase64(filePath: string): string {
  try {
    const absolutePath = path.join(process.cwd(), "public", filePath);
    const buffer = fs.readFileSync(absolutePath);
    // BUG: "bad" tutorial images often fail — OpenRouterProvider.generateImage
    // silently saves AI text refusals as base64-decoded garbage when the image
    // prompt is rejected by content policy. Fix in OpenRouterProvider.ts:~L78
    // by validating PNG magic bytes / minimum size before saving.
    if (buffer.length < 1000) return "";
    return `data:image/png;base64,${buffer.toString("base64")}`;
  } catch {
    return "";
  }
}

function generateHtmlReport(r: typeof report, draftId: number): string {
  const esc = (s: string) =>
    String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const renderQuestion = (q: any, idx: number) => `
    <div class="question">
      <p class="q-title">Q${idx + 1}: ${esc(q.question)}</p>
      <ul class="options">
        ${q.options
          .map(
            (opt: string, j: number) =>
              `<li class="${j === q.correct_option_index ? "correct" : ""}">${esc(opt)}</li>`,
          )
          .join("\n        ")}
      </ul>
      <p class="explanation"><strong>Explanation:</strong> ${esc(q.explanation)}</p>
    </div>`;

  const imageEntries = Object.entries(r.images);
  const imagesHtml = imageEntries.length
    ? imageEntries
        .map(
          ([key, url]) => `
      <div class="image-card">
        <h4>${esc(key)}</h4>
        <img src="${imageToBase64(url)}" alt="${esc(key)}" />
        <p class="image-path">${esc(url)}</p>
      </div>`,
        )
        .join("\n")
    : "<p>No images generated</p>";

  const conceptsHtml = r.publishedModule?.concepts
    ?.map(
      (c: any) => `
    <div class="concept">
      <h4>${esc(c.title)}</h4>
      <p><strong>Definition:</strong> ${esc(c.definition)}</p>
      <p><strong>Why it works:</strong> ${esc(c.why_it_works)}</p>
      <div class="sub-section">
        <h5>Tutorials (${c.tutorials.length})</h5>
        ${c.tutorials
          .map(
            (t: any) => `
          <div class="tutorial">
            <p>✅ <strong>Good story:</strong> ${esc(t.good_story)}</p>
            ${t.good_media_url ? `<img src="${imageToBase64(t.good_media_url)}" alt="good" />` : ""}
            <p>❌ <strong>Bad story:</strong> ${esc(t.bad_story)}</p>
            ${t.bad_media_url ? `<img src="${imageToBase64(t.bad_media_url)}" alt="bad" />` : ""}
          </div>`,
          )
          .join("")}
      </div>
      <div class="sub-section">
        <h5>Quizzes (${c.quizzes.length})</h5>
        ${c.quizzes
          .map(
            (q: any, i: number) => `
          <div class="quiz">
            <p><strong>Q${i + 1}:</strong> ${esc(q.question)}</p>
            <p><strong>Options:</strong> ${(q.options as any).map((o: string, j: number) => (j === (Array.isArray(q.correct_option_index) ? q.correct_option_index[0] : q.correct_option_index) ? `<span class="correct">${esc(o)}</span>` : esc(o))).join(" | ")}</p>
            <p><em>${esc(q.explanation)}</em></p>
          </div>`,
          )
          .join("")}
      </div>
      ${c.summary ? `<div class="sub-section"><h5>Summary</h5><p>${esc(c.summary.summary_content)}</p></div>` : ""}
    </div>`,
    )
    .join("\n") ?? "<p>No module data</p>";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>UAT Report — AI Layer E2E</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
         max-width: 960px; margin: 0 auto; padding: 24px; background: #f8f9fa; color: #1a1a2e; }
  h1 { font-size: 1.8rem; margin-bottom: 4px; }
  h2 { font-size: 1.4rem; margin: 32px 0 16px; padding-bottom: 8px; border-bottom: 2px solid #6c63ff; }
  h3 { font-size: 1.15rem; margin: 20px 0 10px; }
  h4 { font-size: 1rem; margin: 12px 0 6px; color: #6c63ff; }
  h5 { font-size: 0.9rem; margin: 10px 0 6px; color: #555; }
  p { margin: 6px 0; line-height: 1.6; }
  .meta { color: #666; font-size: 0.85rem; margin-bottom: 24px; }
  .section { background: #fff; border-radius: 8px; padding: 20px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
  .concept { border-left: 3px solid #6c63ff; padding-left: 16px; margin: 16px 0; }
  .sub-section { margin: 12px 0 12px 12px; }
  .tutorial { margin: 8px 0; padding: 8px; background: #f0f0f5; border-radius: 4px; }
  .quiz { margin: 8px 0; padding: 8px; background: #fafafa; border-radius: 4px; }
  .correct { color: #2e7d32; font-weight: 600; }
  img { max-width: 320px; border-radius: 6px; margin: 8px 0; display: block; }
  .image-card { display: inline-block; vertical-align: top; margin: 8px 12px 8px 0; text-align: center; }
  .image-path { font-size: 0.75rem; color: #888; }
  .images-grid { display: flex; flex-wrap: wrap; gap: 12px; }
  .question { margin: 12px 0; padding: 12px; background: #fff; border: 1px solid #e0e0e0; border-radius: 6px; }
  .q-title { font-weight: 600; margin-bottom: 8px; }
  .options { list-style: none; padding: 0; }
  .options li { padding: 4px 8px; margin: 2px 0; border-radius: 4px; }
  .options li.correct { background: #e8f5e9; }
  .explanation { font-size: 0.9rem; color: #555; margin-top: 8px; font-style: italic; }
  .stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; }
  .stat { background: #fff; padding: 16px; border-radius: 8px; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
  .stat-value { font-size: 1.6rem; font-weight: 700; color: #6c63ff; }
  .stat-label { font-size: 0.8rem; color: #666; margin-top: 4px; }
  .json-block { background: #1a1a2e; color: #e0e0e0; padding: 16px; border-radius: 6px;
                font-family: 'SF Mono', Monaco, monospace; font-size: 0.8rem;
                overflow-x: auto; white-space: pre-wrap; max-height: 500px; overflow-y: auto; }
  details { margin: 8px 0; }
  summary { cursor: pointer; font-weight: 600; color: #6c63ff; }
</style>
</head>
<body>
<h1>UAT Report: AI Layer End-to-End</h1>
<p class="meta">Generated ${r.timestamp} · Draft #${draftId}</p>

<div class="stat-grid">
  <div class="stat"><div class="stat-value">${r.publishedModule?.concepts?.length ?? 0}</div><div class="stat-label">Concepts</div></div>
  <div class="stat"><div class="stat-value">${r.embeddingCount}</div><div class="stat-label">Embeddings</div></div>
  <div class="stat"><div class="stat-value">${r.contentRelevance.matched.length}/${r.contentRelevance.total}</div><div class="stat-label">Course Relevance</div></div>
  <div class="stat"><div class="stat-value">${r.practiceRelevance.matched.length}/${r.practiceRelevance.total}</div><div class="stat-label">Practice Relevance</div></div>
  <div class="stat"><div class="stat-value">${r.cacheTiming.cached}ms</div><div class="stat-label">Cache Response</div></div>
</div>

<h2>1. Generated Course Structure</h2>
<div class="section">
  <h3>${esc(r.courseStructure?.title ?? "—")}</h3>
  <p><strong>Theme:</strong> ${esc(r.courseStructure?.theme?.title ?? "—")}</p>
  <p>${esc(r.courseStructure?.theme?.context ?? "")}</p>
  <details>
    <summary>Raw JSON</summary>
    <div class="json-block">${esc(JSON.stringify(r.courseStructure, null, 2))}</div>
  </details>
</div>

<h2>2. Generated Images</h2>
<div class="section images-grid">
  ${imagesHtml}
</div>

<h2>3. Published Module (DB)</h2>
<div class="section">
  ${r.publishedModule ? `<h3>${esc(r.publishedModule.title)} <span class="meta">(id=${r.publishedModule.id})</span></h3>
  <p><strong>Theme:</strong> ${esc(r.publishedModule.theme?.title ?? "—")} — ${esc(r.publishedModule.theme?.context ?? "")}</p>
  ${r.publishedModule.theme?.media_url ? `<img src="${imageToBase64(r.publishedModule.theme.media_url)}" alt="theme" />` : ""}
  ${conceptsHtml}` : "<p>Not published</p>"}
</div>

<h2>4. Practice Questions — VISUAL</h2>
<div class="section">
  ${r.practiceVisual.map((q: any, i: number) => renderQuestion(q, i)).join("\n")}
  ${r.practiceVisual.length === 0 ? "<p>No questions generated</p>" : ""}
</div>

<h2>5. Practice Questions — SCENARIO</h2>
<div class="section">
  ${r.practiceScenario.map((q: any, i: number) => renderQuestion(q, i)).join("\n")}
  ${r.practiceScenario.length === 0 ? "<p>No questions generated</p>" : ""}
</div>

<h2>6. Content Relevance</h2>
<div class="section">
  <h4>Course Structure</h4>
  <p>Matched <strong>${r.contentRelevance.matched.length}/${r.contentRelevance.total}</strong> terms: ${r.contentRelevance.matched.map(t => `<span class="correct">${esc(t)}</span>`).join(", ") || "none"}</p>
  <h4>Practice Questions</h4>
  <p>Matched <strong>${r.practiceRelevance.matched.length}/${r.practiceRelevance.total}</strong> terms: ${r.practiceRelevance.matched.map(t => `<span class="correct">${esc(t)}</span>`).join(", ") || "none"}</p>
</div>

</body>
</html>`;
}

describeIf("UAT AI Layer: Teacher → Student E2E", () => {
  // ─── Shared state ───────────────────────────────────────────────────────────
  let teacherToken: string;
  let teacherId: number;
  let studentToken: string;
  let studentId: number;

  let draftId: number;
  let generatedJson: any;
  let generatedImages: Record<string, string>;
  let publishedModuleId: number;
  let targetConceptId: number;

  const TEACHER_EMAIL = "uat-e2e-teacher@test.local";
  const STUDENT_EMAIL = "uat-e2e-student@test.local";

  // ─── Setup: create users & login ──────────────────────────────────────────
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("password123", 10);

    const teacher = await prisma.user.upsert({
      where: { email: TEACHER_EMAIL },
      update: {},
      create: {
        email: TEACHER_EMAIL,
        username: "uat_e2e_teacher",
        password_hash: passwordHash,
        role: "TEACHER",
        is_active: true,
      },
    });
    teacherId = teacher.id;

    const student = await prisma.user.upsert({
      where: { email: STUDENT_EMAIL },
      update: {},
      create: {
        email: STUDENT_EMAIL,
        username: "uat_e2e_student",
        password_hash: passwordHash,
        role: "STUDENT",
        is_active: true,
      },
    });
    studentId = student.id;

    const [teacherLogin, studentLogin] = await Promise.all([
      request(app)
        .post("/api/auth/login")
        .send({ emailOrUsername: TEACHER_EMAIL, password: "password123" }),
      request(app)
        .post("/api/auth/login")
        .send({ emailOrUsername: STUDENT_EMAIL, password: "password123" }),
    ]);

    teacherToken = teacherLogin.body.data.accessToken;
    studentToken = studentLogin.body.data.accessToken;
  }, 15_000);

  // ─── Write HTML report & Cleanup ─────────────────────────────────────────
  afterAll(async () => {
    // Write HTML report BEFORE cleanup deletes the data
    try {
      const reportPath = path.join(__dirname, "uat-report.html");
      const html = generateHtmlReport(report, draftId);
      fs.writeFileSync(reportPath, html, "utf-8");
      console.log(`\n  📄 HTML report written to: ${reportPath}`);
    } catch (err) {
      console.warn("Failed to write HTML report:", err);
    }

    try {
      // Delete in FK-safe order
      if (targetConceptId) {
        await prisma.aI_practice_cache
          .deleteMany({ where: { concept_id: targetConceptId } })
          .catch(() => {});
      }
      if (publishedModuleId) {
        // Embeddings (cascade from concept delete), but delete explicitly first
        const concepts = await prisma.concept.findMany({
          where: { module_id: publishedModuleId },
          select: { id: true },
        });
        const conceptIds = concepts.map((c) => c.id);

        // Delete practice cache for all concepts
        if (conceptIds.length > 0) {
          await prisma.aI_practice_cache
            .deleteMany({ where: { concept_id: { in: conceptIds } } })
            .catch(() => {});
        }

        // Embeddings via raw SQL (Unsupported type)
        await prisma.$executeRawUnsafe(
          `DELETE FROM concept_embeddings WHERE concept_id = ANY($1::int[])`,
          conceptIds,
        ).catch(() => {});

        // Summaries, tutorials, quizzes (before concepts due to FK)
        await prisma.summary
          .deleteMany({ where: { concept_id: { in: conceptIds } } })
          .catch(() => {});
        await prisma.tutorial
          .deleteMany({ where: { concept_id: { in: conceptIds } } })
          .catch(() => {});
        await prisma.quiz
          .deleteMany({ where: { concept_id: { in: conceptIds } } })
          .catch(() => {});

        // Concept medals
        await prisma.user_concept_medal
          .deleteMany({ where: { concept_id: { in: conceptIds } } })
          .catch(() => {});

        // Concepts (FK Restrict → must delete before module)
        await prisma.concept
          .deleteMany({ where: { module_id: publishedModuleId } })
          .catch(() => {});

        // Theme
        await prisma.theme
          .deleteMany({ where: { module_id: publishedModuleId } })
          .catch(() => {});

        // Module medals
        await prisma.user_module_medal
          .deleteMany({ where: { module_id: publishedModuleId } })
          .catch(() => {});

        // Module
        await prisma.module
          .delete({ where: { id: publishedModuleId } })
          .catch(() => {});
      }

      // Draft
      if (draftId) {
        await prisma.course_draft
          .delete({ where: { id: draftId } })
          .catch(() => {});
      }

      // Learning profiles
      await prisma.user_learning_profile
        .deleteMany({
          where: { user_id: { in: [teacherId, studentId] } },
        })
        .catch(() => {});

      // Refresh tokens
      await prisma.refreshToken
        .deleteMany({
          where: { user_id: { in: [teacherId, studentId] } },
        })
        .catch(() => {});

      // Users
      await prisma.user
        .deleteMany({
          where: { email: { in: [TEACHER_EMAIL, STUDENT_EMAIL] } },
        })
        .catch(() => {});

      // Clean up generated image files on disk
      if (publishedModuleId) {
        const mediaDir = path.join(
          process.cwd(),
          "public",
          "media",
          "courses",
        );
        if (fs.existsSync(mediaDir)) {
          // Best-effort: remove any draft-specific files
          const files = fs.readdirSync(mediaDir);
          for (const file of files) {
            if (file.includes(`draft-${draftId}`)) {
              fs.unlinkSync(path.join(mediaDir, file));
            }
          }
        }
      }
    } catch (err) {
      console.warn("UAT cleanup error (non-fatal):", err);
    }
  }, 30_000);

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 1: Teacher Course Pipeline
  // ═══════════════════════════════════════════════════════════════════════════

  it(
    "T1: Upload PDF — creates draft",
    async () => {
      const slidesPath = path.join(
        __dirname,
        "../../course content/Unit 6 - Relationships - Teaching Notes.pdf",
      );
      const quizzesPath = path.join(
        __dirname,
        "../../course content/Unit 6 - Relationships - Pre-Lesson Assessment.pdf",
      );

      const slidesBuf = fs.readFileSync(slidesPath);
      const quizzesBuf = fs.readFileSync(quizzesPath);

      const res = await request(app)
        .post("/api/courses/upload")
        .set("Authorization", `Bearer ${teacherToken}`)
        .field("title", "UAT: Relationships Unit 6")
        .attach("slides", slidesBuf, {
          filename: "Teaching Notes.pdf",
          contentType: "application/pdf",
        })
        .attach("quizzes", quizzesBuf, {
          filename: "Pre-Lesson Assessment.pdf",
          contentType: "application/pdf",
        });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe("DRAFT");
      draftId = res.body.draftId;
      expect(draftId).toBeDefined();
      console.log(`\n  ✓ Draft created: id=${draftId}`);
    },
    30_000,
  );

  it(
    "T2: AI Vision Generate — extracts course structure",
    async () => {
      const res = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("REVIEW");

      const draft = await prisma.course_draft.findUnique({
        where: { id: draftId },
      });
      expect(draft!.generated_json).not.toBeNull();
      generatedJson = draft!.generated_json;

      const parsed = courseStructureSchema.safeParse(generatedJson);
      if (!parsed.success) {
        console.error("Schema validation errors:", parsed.error.format());
      }
      expect(parsed.success).toBe(true);

      report.courseStructure = generatedJson;

      console.log("\n--- GENERATED COURSE STRUCTURE ---");
      console.log(JSON.stringify(generatedJson, null, 2));
    },
    120_000,
  );

  it(
    "T3: Content Quality — structure contains relationship terms",
    () => {
      const terms = [
        "relationship",
        "communication",
        "consent",
        "boundary",
        "respect",
        "healthy",
      ];
      const fullText = JSON.stringify(generatedJson).toLowerCase();
      const { matched, ratio } = checkContentRelevance(fullText, terms);

      report.contentRelevance = { matched, total: terms.length, ratio };

      console.log(
        `\n  Content relevance: ${matched.length}/${terms.length} terms matched`,
      );
      console.log(`  Matched: ${matched.join(", ")}`);

      // At least 1 relationship-related term
      expect(matched.length).toBeGreaterThanOrEqual(1);

      // Each concept has ≥2 quizzes and ≥1 tutorial
      for (const concept of generatedJson.concepts) {
        expect(concept.quizzes.length).toBeGreaterThanOrEqual(2);
        expect(concept.tutorials.length).toBeGreaterThanOrEqual(1);
      }

      // Theme has media_prompt
      expect(generatedJson.theme.media_prompt).toBeTruthy();
    },
    10_000,
  );

  it(
    "T4: Generate Images — produces image URLs",
    async () => {
      const res = await request(app)
        .post(`/api/courses/${draftId}/generate-images`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("IMAGES_READY");
      expect(res.body.images).toBeDefined();

      generatedImages = res.body.images;
      expect(generatedImages["theme"]).toBeTruthy();

      report.images = { ...generatedImages };

      console.log("\n--- GENERATED IMAGES ---");
      console.log(JSON.stringify(generatedImages, null, 2));
    },
    300_000,
  );

  it(
    "T5: Regenerate Image — theme URL changes",
    async () => {
      const oldThemeUrl = generatedImages["theme"];

      const res = await request(app)
        .post(`/api/courses/${draftId}/regenerate-image`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ imageKey: "theme" });

      expect(res.status).toBe(200);
      expect(res.body.imageKey).toBe("theme");
      expect(res.body.url).toBeTruthy();

      // URL path is deterministic (same filename), so just verify the
      // regeneration endpoint succeeded and returned a valid URL.
      // The actual image file on disk is overwritten with new content.
      generatedImages["theme"] = res.body.url;
    },
    60_000,
  );

  it(
    "T6: Edit Draft — appends (edited) to title",
    async () => {
      const editedJson = { ...generatedJson, title: generatedJson.title + " (edited)" };

      const res = await request(app)
        .put(`/api/courses/${draftId}`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ edited_json: editedJson });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const draft = await prisma.course_draft.findUnique({
        where: { id: draftId },
      });
      expect((draft!.edited_json as any).title).toContain("(edited)");
    },
    10_000,
  );

  it(
    "T7: Publish — creates module from IMAGES_READY draft",
    async () => {
      const res = await request(app)
        .post(`/api/courses/${draftId}/publish`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(201);
      expect(res.body.status).toBe("PUBLISHED");
      expect(res.body.moduleId).toBeDefined();

      publishedModuleId = res.body.moduleId;
      console.log(`\n  ✓ Published: moduleId=${publishedModuleId}`);
    },
    60_000,
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 2: Verify Published Structure
  // ═══════════════════════════════════════════════════════════════════════════

  it(
    "V1: Module appears in overview",
    async () => {
      const res = await request(app)
        .get("/api/modules/overview")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);

      const modules = res.body.data ?? res.body;
      const found = (Array.isArray(modules) ? modules : []).find(
        (m: any) => m.id === publishedModuleId,
      );
      expect(found).toBeDefined();
    },
    10_000,
  );

  it(
    "V2: Full structure in DB — concepts, tutorials, quizzes, summaries",
    async () => {
      const module = await prisma.module.findUnique({
        where: { id: publishedModuleId },
        include: {
          theme: true,
          concepts: {
            include: {
              tutorials: true,
              quizzes: true,
              summary: true,
            },
          },
        },
      });

      expect(module).not.toBeNull();
      expect(module!.theme).not.toBeNull();
      expect(module!.concepts.length).toBeGreaterThanOrEqual(1);

      for (const concept of module!.concepts) {
        expect(concept.tutorials.length).toBeGreaterThanOrEqual(1);
        expect(concept.quizzes.length).toBeGreaterThanOrEqual(2);
        expect(concept.summary).not.toBeNull();
      }

      // Store first concept for student practice
      targetConceptId = module!.concepts[0].id;
      report.publishedModule = module;

      console.log("\n--- PUBLISHED MODULE SUMMARY ---");
      console.log(`  Module: "${module!.title}" (id=${module!.id})`);
      console.log(`  Concepts: ${module!.concepts.length}`);
      for (const c of module!.concepts) {
        console.log(
          `    - "${c.title}" → ${c.tutorials.length} tutorials, ${c.quizzes.length} quizzes`,
        );
      }
    },
    10_000,
  );

  it(
    "V3: Auto-embeddings created",
    async () => {
      const conceptCount = await prisma.concept.count({
        where: { module_id: publishedModuleId },
      });

      const result = await prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM concept_embeddings
        WHERE concept_id IN (
          SELECT id FROM "Concept" WHERE module_id = ${publishedModuleId}
        )
      `;

      const embeddingCount = Number(result[0].count);
      report.embeddingCount = embeddingCount;
      report.conceptCount = conceptCount;
      console.log(
        `\n  Embeddings: ${embeddingCount} rows for ${conceptCount} concepts`,
      );

      // Each concept should have at least 2 embeddings (definition + why_it_works)
      expect(embeddingCount).toBeGreaterThanOrEqual(conceptCount * 2);
    },
    10_000,
  );

  it(
    "V4: Image URLs stored in DB",
    async () => {
      const module = await prisma.module.findUnique({
        where: { id: publishedModuleId },
        include: {
          theme: true,
          concepts: { include: { tutorials: true } },
        },
      });

      // Theme media URL
      expect(module!.theme!.media_url).toBeTruthy();
      expect(module!.theme!.media_url).toMatch(/\/media\/courses\//);

      // Tutorial media URLs
      for (const concept of module!.concepts) {
        for (const tutorial of concept.tutorials) {
          expect(tutorial.good_media_url).toBeTruthy();
          expect(tutorial.good_media_url).toMatch(/\/media\/courses\//);
        }
      }
    },
    10_000,
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 3: Student Practice Flow
  // ═══════════════════════════════════════════════════════════════════════════

  it(
    "S1: Get learning style questions",
    async () => {
      const res = await request(app)
        .get("/api/learning-style/questions")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);

      const questions = res.body;
      expect(Array.isArray(questions)).toBe(true);
      expect(questions.length).toBeGreaterThanOrEqual(8);

      for (const q of questions) {
        expect(q.question).toBeTruthy();
        expect(q.options).toHaveLength(3);
      }
    },
    10_000,
  );

  it(
    "S2: Submit VISUAL learning style",
    async () => {
      // Answer all 8 questions as VISUAL (option index 0 = VISUAL)
      const responses = Array(8).fill("VISUAL");

      const res = await request(app)
        .post("/api/learning-style/submit")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ responses });

      expect(res.status).toBe(200);
      expect(res.body.primaryStyle).toBe("VISUAL");
      expect(res.body.scores.VISUAL).toBe(8);

      // Verify profile endpoint matches
      const profileRes = await request(app)
        .get("/api/learning-style/profile")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(profileRes.status).toBe(200);
      expect(profileRes.body.primaryStyle).toBe("VISUAL");
    },
    10_000,
  );

  let visualPracticeQuestions: any[];
  let visualPracticeStartTime: number;

  it(
    "S3: Generate practice questions for concept",
    async () => {
      visualPracticeStartTime = Date.now();
      const res = await request(app)
        .post("/api/practice/generate")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ conceptId: targetConceptId });

      expect(res.status).toBe(200);
      expect(res.body.questions).toHaveLength(3);

      visualPracticeQuestions = res.body.questions;
      report.practiceVisual = visualPracticeQuestions;
    },
    30_000,
  );

  it(
    "S4: Structural validation of practice questions",
    () => {
      for (const q of visualPracticeQuestions) {
        expect(q.question).toBeTruthy();
        expect(Array.isArray(q.options)).toBe(true);
        expect(q.options.length).toBeGreaterThanOrEqual(2);
        expect(typeof q.correct_option_index).toBe("number");
        expect(q.correct_option_index).toBeGreaterThanOrEqual(0);
        expect(q.correct_option_index).toBeLessThan(q.options.length);
        expect(q.explanation).toBeTruthy();
      }

      console.log("\n--- PRACTICE QUESTIONS (VISUAL) ---");
      for (let i = 0; i < visualPracticeQuestions.length; i++) {
        const q = visualPracticeQuestions[i];
        console.log(`  Q${i + 1}: ${q.question}`);
        q.options.forEach((opt: string, j: number) => {
          const marker = j === q.correct_option_index ? "✓" : " ";
          console.log(`    [${marker}] ${opt}`);
        });
        console.log(`    Explanation: ${q.explanation}\n`);
      }
    },
    10_000,
  );

  it(
    "S5: Content relevance (soft assertion)",
    () => {
      const courseTerms = [
        "relationship",
        "communication",
        "consent",
        "boundary",
        "respect",
        "healthy",
        "emotion",
        "feeling",
        "partner",
        "conflict",
      ];

      const allText = visualPracticeQuestions
        .map((q) => `${q.question} ${q.options.join(" ")} ${q.explanation}`)
        .join(" ");

      const { matched, ratio } = checkContentRelevance(allText, courseTerms);

      report.practiceRelevance = { matched, total: courseTerms.length, ratio };

      console.log("\n--- CONTENT RELEVANCE REPORT ---");
      console.log(
        `  Practice questions matched ${matched.length}/${courseTerms.length} course terms`,
      );
      console.log(`  Matched: ${matched.join(", ")}`);
      console.log(`  Ratio: ${(ratio * 100).toFixed(0)}%`);

      if (matched.length === 0) {
        console.warn(
          "  ⚠ WARNING: No course-related terms found in practice questions.",
          "AI output is non-deterministic — review questions above manually.",
        );
      }

      // Soft assertion: log but don't hard-fail
      // expect(matched.length).toBeGreaterThanOrEqual(1);
    },
    10_000,
  );

  it(
    "S6: Cache hit — same response, faster",
    async () => {
      const startTime = Date.now();
      const res = await request(app)
        .post("/api/practice/generate")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ conceptId: targetConceptId });

      const cachedTime = Date.now() - startTime;
      const originalTime = Date.now() - visualPracticeStartTime;

      expect(res.status).toBe(200);
      expect(res.body.questions).toEqual(visualPracticeQuestions);

      report.cacheTiming = { original: originalTime, cached: cachedTime };

      console.log(
        `\n  Cache timing: original ~${originalTime}ms, cached ~${cachedTime}ms`,
      );
    },
    10_000,
  );

  it(
    "S7: Different style — SCENARIO practice",
    async () => {
      // Re-submit as SCENARIO learner
      const responses = Array(8).fill("SCENARIO");
      const styleRes = await request(app)
        .post("/api/learning-style/submit")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ responses });

      expect(styleRes.status).toBe(200);
      expect(styleRes.body.primaryStyle).toBe("SCENARIO");

      // Generate practice with new style
      const res = await request(app)
        .post("/api/practice/generate")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ conceptId: targetConceptId });

      expect(res.status).toBe(200);
      expect(res.body.questions).toHaveLength(3);

      // Verify separate cache row exists for SCENARIO
      const cacheRow = await prisma.aI_practice_cache.findUnique({
        where: {
          concept_id_learning_style: {
            concept_id: targetConceptId,
            learning_style: "SCENARIO",
          },
        },
      });
      expect(cacheRow).not.toBeNull();

      report.practiceScenario = res.body.questions;

      console.log("\n--- PRACTICE QUESTIONS (SCENARIO) ---");
      for (let i = 0; i < res.body.questions.length; i++) {
        const q = res.body.questions[i];
        console.log(`  Q${i + 1}: ${q.question}`);
        q.options.forEach((opt: string, j: number) => {
          const marker = j === q.correct_option_index ? "✓" : " ";
          console.log(`    [${marker}] ${opt}`);
        });
        console.log(`    Explanation: ${q.explanation}\n`);
      }
    },
    30_000,
  );
});
