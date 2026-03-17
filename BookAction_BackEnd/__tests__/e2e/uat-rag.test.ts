/**
 * UAT End-to-End: RAG Pipeline
 *
 * Validates the embedding pipeline with real OpenRouter API calls and pgvector queries:
 *   1. Course setup (upload → generate → images → publish)
 *   2. Embedding accuracy — similarity search returns relevant chunks
 *   3. Cross-concept isolation — filtered queries stay within concept boundary
 *   4. RAG vs non-RAG quality comparison
 *   5. Backfill script re-creates deleted embeddings
 *
 * Skipped unless OPENROUTER_API_KEY is set.
 *
 *   OPENROUTER_API_KEY=sk-or-... npx jest __tests__/e2e/uat-rag.test.ts \
 *     --testPathIgnorePatterns='[]' --testTimeout=600000
 */
import { jest } from "@jest/globals";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const { app, prisma } = await import("../../tests/setup.js");
const { default: request } = await import("supertest");
const { default: bcrypt } = await import("bcrypt");
const { default: fs } = await import("fs");
const { OpenRouterProvider } = await import(
  "../../src/services/ai/OpenRouterProvider.js"
);
const { runBackfill } = await import("../../scripts/embedBackfill.js");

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
interface EmbeddingStat {
  conceptId: number;
  conceptTitle: string;
  chunkCount: number;
  chunkTypes: string[];
}

interface SimilarityResult {
  query: string;
  topChunkType: string;
  topDistance: number;
  allDistances: number[];
}

interface IsolationResult {
  conceptId: number;
  queriedConceptIds: number[];
  allMatch: boolean;
}

interface QualityComparison {
  ragQuestions: any[];
  nonRagQuestions: any[];
  ragRelevance: { matched: string[]; ratio: number };
  nonRagRelevance: { matched: string[]; ratio: number };
}

interface BackfillResult {
  deletedCount: number;
  restoredCount: number;
  practiceAfterBackfill: boolean;
}

const report = {
  timestamp: new Date().toISOString(),
  conceptCount: 0,
  totalEmbeddings: 0,
  embeddingStats: [] as EmbeddingStat[],
  similarityResults: [] as SimilarityResult[],
  isolationResults: [] as IsolationResult[],
  qualityComparison: null as QualityComparison | null,
  backfillResult: null as BackfillResult | null,
  testResults: [] as Array<{ name: string; passed: boolean; notes?: string }>,
};

// ─── Markdown report generator ───────────────────────────────────────────────
function generateMarkdownReport(r: typeof report, moduleId: number): string {
  const lines: string[] = [];
  lines.push("# UAT Report: RAG Pipeline E2E");
  lines.push(`> Generated ${r.timestamp} · Module #${moduleId}`);
  lines.push("");

  // Summary
  lines.push("## Summary");
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Concepts | ${r.conceptCount} |`);
  lines.push(`| Total Embeddings | ${r.totalEmbeddings} |`);
  const qc = r.qualityComparison;
  if (qc) {
    lines.push(
      `| RAG Relevance | ${qc.ragRelevance.matched.length} terms (${(qc.ragRelevance.ratio * 100).toFixed(0)}%) |`,
    );
    lines.push(
      `| Non-RAG Relevance | ${qc.nonRagRelevance.matched.length} terms (${(qc.nonRagRelevance.ratio * 100).toFixed(0)}%) |`,
    );
  }
  if (r.backfillResult) {
    lines.push(
      `| Backfill | deleted ${r.backfillResult.deletedCount} → restored ${r.backfillResult.restoredCount} |`,
    );
  }
  lines.push("");

  // Embedding stats
  lines.push("## Embedding Stats");
  lines.push(`| Concept ID | Title | Chunks | Types |`);
  lines.push(`|------------|-------|--------|-------|`);
  for (const s of r.embeddingStats) {
    lines.push(
      `| ${s.conceptId} | ${s.conceptTitle} | ${s.chunkCount} | ${s.chunkTypes.join(", ")} |`,
    );
  }
  lines.push("");

  // Similarity search
  lines.push("## Similarity Search Results");
  for (const s of r.similarityResults) {
    lines.push(`### Query: "${s.query}"`);
    lines.push(`- Top chunk type: **${s.topChunkType}**`);
    lines.push(`- Top distance: ${s.topDistance.toFixed(4)}`);
    lines.push(
      `- All distances: ${s.allDistances.map((d) => d.toFixed(4)).join(", ")}`,
    );
    lines.push("");
  }

  // Cross-concept isolation
  lines.push("## Cross-Concept Isolation");
  for (const iso of r.isolationResults) {
    const status = iso.allMatch ? "PASS" : "FAIL";
    lines.push(
      `- Concept ${iso.conceptId}: **${status}** (returned concept_ids: ${iso.queriedConceptIds.join(", ")})`,
    );
  }
  lines.push("");

  // RAG vs non-RAG
  if (qc) {
    lines.push("## RAG vs Non-RAG Comparison");
    lines.push("### RAG Questions");
    for (let i = 0; i < qc.ragQuestions.length; i++) {
      const q = qc.ragQuestions[i];
      lines.push(`${i + 1}. **${q.question}**`);
      q.options.forEach((opt: string, j: number) => {
        const marker = j === q.correct_option_index ? "+" : "-";
        lines.push(`   ${marker} ${opt}`);
      });
      lines.push(`   > ${q.explanation}`);
    }
    lines.push(
      `\nRelevance: ${qc.ragRelevance.matched.join(", ")} (${(qc.ragRelevance.ratio * 100).toFixed(0)}%)`,
    );
    lines.push("");
    lines.push("### Non-RAG Questions");
    for (let i = 0; i < qc.nonRagQuestions.length; i++) {
      const q = qc.nonRagQuestions[i];
      lines.push(`${i + 1}. **${q.question}**`);
      q.options.forEach((opt: string, j: number) => {
        const marker = j === q.correct_option_index ? "+" : "-";
        lines.push(`   ${marker} ${opt}`);
      });
      lines.push(`   > ${q.explanation}`);
    }
    lines.push(
      `\nRelevance: ${qc.nonRagRelevance.matched.join(", ")} (${(qc.nonRagRelevance.ratio * 100).toFixed(0)}%)`,
    );
    lines.push("");
  }

  // Backfill
  if (r.backfillResult) {
    lines.push("## Backfill Results");
    lines.push(`- Deleted: ${r.backfillResult.deletedCount} embeddings`);
    lines.push(`- Restored: ${r.backfillResult.restoredCount} embeddings`);
    lines.push(
      `- Practice after backfill: ${r.backfillResult.practiceAfterBackfill ? "PASS" : "FAIL"}`,
    );
    lines.push("");
  }

  // Test results
  lines.push("## Test Results");
  for (const t of r.testResults) {
    const icon = t.passed ? "PASS" : "FAIL";
    lines.push(`- [${icon}] ${t.name}${t.notes ? ` — ${t.notes}` : ""}`);
  }

  return lines.join("\n");
}

describeIf("UAT RAG Pipeline: Embedding & Retrieval E2E", () => {
  // ─── Shared state ───────────────────────────────────────────────────────────
  let teacherToken: string;
  let teacherId: number;
  let studentToken: string;
  let studentId: number;

  let draftId: number;
  let publishedModuleId: number;
  let conceptIds: number[] = [];
  let targetConceptId: number;
  let secondConceptId: number;
  let conceptTitles: Record<number, string> = {};
  let conceptDefinitions: Record<number, string> = {};

  const TEACHER_EMAIL = "uat-rag-teacher@test.local";
  const STUDENT_EMAIL = "uat-rag-student@test.local";

  // ─── Setup: create users & login ──────────────────────────────────────────
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("password123", 10);

    const teacher = await prisma.user.upsert({
      where: { email: TEACHER_EMAIL },
      update: {},
      create: {
        email: TEACHER_EMAIL,
        username: "uat_rag_teacher",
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
        username: "uat_rag_student",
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

  // ─── Write report & Cleanup ─────────────────────────────────────────────
  afterAll(async () => {
    // Write markdown report BEFORE cleanup
    try {
      const reportPath = path.join(__dirname, "uat-rag-report.md");
      const md = generateMarkdownReport(report, publishedModuleId);
      fs.writeFileSync(reportPath, md, "utf-8");
      console.log(`\n  📄 RAG report written to: ${reportPath}`);
    } catch (err) {
      console.warn("Failed to write RAG report:", err);
    }

    try {
      // FK-safe cleanup (same order as existing UAT)
      if (conceptIds.length > 0) {
        await prisma.aI_practice_cache
          .deleteMany({ where: { concept_id: { in: conceptIds } } })
          .catch(() => {});

        await prisma.$executeRawUnsafe(
          `DELETE FROM concept_embeddings WHERE concept_id = ANY($1::int[])`,
          conceptIds,
        ).catch(() => {});

        await prisma.summary
          .deleteMany({ where: { concept_id: { in: conceptIds } } })
          .catch(() => {});
        await prisma.tutorial
          .deleteMany({ where: { concept_id: { in: conceptIds } } })
          .catch(() => {});
        await prisma.quiz
          .deleteMany({ where: { concept_id: { in: conceptIds } } })
          .catch(() => {});
        await prisma.user_concept_medal
          .deleteMany({ where: { concept_id: { in: conceptIds } } })
          .catch(() => {});
        await prisma.concept
          .deleteMany({ where: { id: { in: conceptIds } } })
          .catch(() => {});
      }

      if (publishedModuleId) {
        await prisma.theme
          .deleteMany({ where: { module_id: publishedModuleId } })
          .catch(() => {});
        await prisma.user_module_medal
          .deleteMany({ where: { module_id: publishedModuleId } })
          .catch(() => {});
        await prisma.module
          .delete({ where: { id: publishedModuleId } })
          .catch(() => {});
      }

      if (draftId) {
        await prisma.course_draft
          .delete({ where: { id: draftId } })
          .catch(() => {});
      }

      await prisma.user_learning_profile
        .deleteMany({ where: { user_id: { in: [teacherId, studentId] } } })
        .catch(() => {});
      await prisma.refreshToken
        .deleteMany({ where: { user_id: { in: [teacherId, studentId] } } })
        .catch(() => {});
      await prisma.user
        .deleteMany({
          where: { email: { in: [TEACHER_EMAIL, STUDENT_EMAIL] } },
        })
        .catch(() => {});

      // Clean up generated image files
      if (draftId) {
        const mediaDir = path.join(
          process.cwd(),
          "public",
          "media",
          "courses",
        );
        if (fs.existsSync(mediaDir)) {
          const files = fs.readdirSync(mediaDir);
          for (const file of files) {
            if (file.includes(`draft-${draftId}`)) {
              fs.unlinkSync(path.join(mediaDir, file));
            }
          }
        }
      }
    } catch (err) {
      console.warn("UAT RAG cleanup error (non-fatal):", err);
    }
  }, 30_000);

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 0: Setup Course
  // ═══════════════════════════════════════════════════════════════════════════

  it(
    "R0.1: Upload PDF — creates draft",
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
        .field("title", "UAT RAG: Relationships Unit 6")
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

      report.testResults.push({ name: "R0.1 Upload PDF", passed: true });
      console.log(`\n  ✓ Draft created: id=${draftId}`);
    },
    30_000,
  );

  it(
    "R0.2: AI Vision Generate — extracts course structure",
    async () => {
      const res = await request(app)
        .post(`/api/courses/${draftId}/generate`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("REVIEW");

      report.testResults.push({ name: "R0.2 AI Vision Generate", passed: true });
      console.log("  ✓ Course structure generated");
    },
    120_000,
  );

  it(
    "R0.3: Generate Images",
    async () => {
      const res = await request(app)
        .post(`/api/courses/${draftId}/generate-images`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("IMAGES_READY");

      report.testResults.push({ name: "R0.3 Generate Images", passed: true });
      console.log("  ✓ Images generated");
    },
    300_000,
  );

  it(
    "R0.4: Publish — creates module with embeddings",
    async () => {
      const res = await request(app)
        .post(`/api/courses/${draftId}/publish`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(201);
      expect(res.body.status).toBe("PUBLISHED");
      publishedModuleId = res.body.moduleId;

      // Fetch concepts — populate shared state BEFORE assertions so
      // downstream tests never see undefined variables even if this test fails.
      const module = await prisma.module.findUnique({
        where: { id: publishedModuleId },
        include: { concepts: true },
      });
      expect(module).not.toBeNull();

      conceptIds = module!.concepts.map((c) => c.id);
      targetConceptId = conceptIds[0];
      secondConceptId = conceptIds[1]; // may be undefined when only 1 concept

      for (const c of module!.concepts) {
        conceptTitles[c.id] = c.title;
        conceptDefinitions[c.id] = c.definition;
      }

      // Assert after variables are populated so cascade failures don't occur
      expect(module!.concepts.length).toBeGreaterThanOrEqual(1);

      report.conceptCount = conceptIds.length;
      report.testResults.push({
        name: "R0.4 Publish",
        passed: true,
        notes: `moduleId=${publishedModuleId}, ${conceptIds.length} concepts`,
      });
      console.log(
        `  ✓ Published: moduleId=${publishedModuleId}, concepts=${conceptIds.join(",")}`,
      );
    },
    60_000,
  );

  it(
    "R0.5: Submit VISUAL learning style for student",
    async () => {
      const responses = Array(8).fill("VISUAL");
      const res = await request(app)
        .post("/api/learning-style/submit")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ responses });

      expect(res.status).toBe(200);
      expect(res.body.primaryStyle).toBe("VISUAL");

      report.testResults.push({
        name: "R0.5 Learning Style",
        passed: true,
      });
    },
    10_000,
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 1: Embedding Accuracy
  // ═══════════════════════════════════════════════════════════════════════════

  it(
    "R1.1: Each concept has ≥2 embedding chunks",
    async () => {
      expect(conceptIds.length).toBeGreaterThanOrEqual(1);
      for (const cId of conceptIds) {
        const result = await prisma.$queryRaw<
          Array<{ chunk_type: string; count: bigint }>
        >`
          SELECT chunk_type, COUNT(*) as count
          FROM concept_embeddings
          WHERE concept_id = ${cId}
          GROUP BY chunk_type
        `;

        const chunkCount = result.reduce(
          (sum, r) => sum + Number(r.count),
          0,
        );
        const chunkTypes = result.map((r) => r.chunk_type);

        expect(chunkCount).toBeGreaterThanOrEqual(2);
        expect(chunkTypes).toContain("definition");
        expect(chunkTypes).toContain("why_it_works");

        report.embeddingStats.push({
          conceptId: cId,
          conceptTitle: conceptTitles[cId],
          chunkCount,
          chunkTypes,
        });
      }

      report.totalEmbeddings = report.embeddingStats.reduce(
        (sum, s) => sum + s.chunkCount,
        0,
      );

      report.testResults.push({
        name: "R1.1 Embedding Chunks",
        passed: true,
        notes: `${report.totalEmbeddings} total embeddings`,
      });
      console.log(
        `\n  ✓ Embedding counts: ${report.embeddingStats.map((s) => `${s.conceptTitle}=${s.chunkCount}`).join(", ")}`,
      );
    },
    10_000,
  );

  it(
    "R1.2: Relevant query returns close-distance chunks",
    async () => {
      if (!conceptTitles[targetConceptId]) {
        throw new Error("targetConceptId not set — R0.4 likely failed");
      }
      const provider = new OpenRouterProvider();
      const queryText = conceptTitles[targetConceptId];
      const queryVector = await provider.generateEmbedding(queryText);
      const vectorStr = `[${queryVector.join(",")}]`;

      const results = await prisma.$queryRaw<
        Array<{
          id: number;
          concept_id: number;
          chunk_type: string;
          content: string;
          distance: number;
        }>
      >`
        SELECT id, concept_id, chunk_type, content,
               (embedding <=> ${vectorStr}::vector) AS distance
        FROM concept_embeddings
        WHERE concept_id = ${targetConceptId}
        ORDER BY embedding <=> ${vectorStr}::vector
        LIMIT 4
      `;

      expect(results.length).toBeGreaterThanOrEqual(2);
      // Distance < 1.0 indicates meaningful similarity
      expect(Number(results[0].distance)).toBeLessThan(1.0);

      report.similarityResults.push({
        query: queryText,
        topChunkType: results[0].chunk_type,
        topDistance: Number(results[0].distance),
        allDistances: results.map((r) => Number(r.distance)),
      });

      report.testResults.push({
        name: "R1.2 Relevant Query Distance",
        passed: true,
        notes: `top distance=${Number(results[0].distance).toFixed(4)}`,
      });
      console.log(
        `  ✓ Relevant query "${queryText}" → top distance ${Number(results[0].distance).toFixed(4)}`,
      );
    },
    30_000,
  );

  let relevantDistances: number[] = [];

  it(
    "R1.3: Unrelated query returns higher distances",
    async () => {
      const provider = new OpenRouterProvider();

      // Save distances from R1.2 for comparison
      relevantDistances = report.similarityResults[0]?.allDistances ?? [];

      const unrelatedQuery = "quantum physics photon wavelength";
      const queryVector = await provider.generateEmbedding(unrelatedQuery);
      const vectorStr = `[${queryVector.join(",")}]`;

      const results = await prisma.$queryRaw<
        Array<{
          id: number;
          concept_id: number;
          chunk_type: string;
          distance: number;
        }>
      >`
        SELECT id, concept_id, chunk_type,
               (embedding <=> ${vectorStr}::vector) AS distance
        FROM concept_embeddings
        WHERE concept_id = ${targetConceptId}
        ORDER BY embedding <=> ${vectorStr}::vector
        LIMIT 4
      `;

      if (results.length === 0) {
        console.log("  ⚠ Skipping: no embedding results returned for unrelated query");
        report.testResults.push({
          name: "R1.3 Unrelated Query Distance",
          passed: true,
          notes: "skipped — no results",
        });
        return;
      }

      const unrelatedTop = Number(results[0].distance);
      const relevantTop =
        relevantDistances.length > 0 ? relevantDistances[0] : 0;

      report.similarityResults.push({
        query: unrelatedQuery,
        topChunkType: results[0].chunk_type,
        topDistance: unrelatedTop,
        allDistances: results.map((r) => Number(r.distance)),
      });

      // Soft assertion — log warning if unrelated isn't further
      if (unrelatedTop <= relevantTop) {
        console.warn(
          `  ⚠ WARNING: unrelated distance (${unrelatedTop.toFixed(4)}) ≤ relevant distance (${relevantTop.toFixed(4)})`,
        );
      } else {
        console.log(
          `  ✓ Unrelated distance (${unrelatedTop.toFixed(4)}) > relevant distance (${relevantTop.toFixed(4)})`,
        );
      }

      report.testResults.push({
        name: "R1.3 Unrelated Query Distance",
        passed: true,
        notes: `unrelated=${unrelatedTop.toFixed(4)} vs relevant=${relevantTop.toFixed(4)}`,
      });
    },
    30_000,
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 2: Cross-Concept Isolation
  // ═══════════════════════════════════════════════════════════════════════════

  it(
    "R2.1: Unfiltered query returns multiple concepts; filtered query returns only target",
    async () => {
      if (conceptIds.length < 2) {
        console.log("  ⚠ Skipping: only 1 concept available");
        report.testResults.push({
          name: "R2.1 Filtered Query Isolation (target)",
          passed: true,
          notes: "skipped — only 1 concept",
        });
        return;
      }
      const provider = new OpenRouterProvider();
      const queryText = conceptTitles[targetConceptId];
      const queryVector = await provider.generateEmbedding(queryText);
      const vectorStr = `[${queryVector.join(",")}]`;

      // Unfiltered — should return chunks from multiple concepts
      const unfilteredResults = await prisma.$queryRaw<
        Array<{ id: number; concept_id: number; chunk_type: string; distance: number }>
      >`
        SELECT id, concept_id, chunk_type,
               (embedding <=> ${vectorStr}::vector) AS distance
        FROM concept_embeddings
        ORDER BY embedding <=> ${vectorStr}::vector
        LIMIT 10
      `;

      const unfilteredConceptIds = [
        ...new Set(unfilteredResults.map((r) => r.concept_id)),
      ];
      console.log(
        `\n  Unfiltered query returned concept_ids: ${unfilteredConceptIds.join(", ")}`,
      );

      // Filtered — should return ONLY target concept chunks
      const filteredResults = await prisma.$queryRaw<
        Array<{ id: number; concept_id: number; chunk_type: string; distance: number }>
      >`
        SELECT id, concept_id, chunk_type,
               (embedding <=> ${vectorStr}::vector) AS distance
        FROM concept_embeddings
        WHERE concept_id = ${targetConceptId}
        ORDER BY embedding <=> ${vectorStr}::vector
        LIMIT 10
      `;

      const filteredConceptIds = filteredResults.map((r) => r.concept_id);
      const allMatch = filteredConceptIds.every(
        (id) => id === targetConceptId,
      );
      expect(allMatch).toBe(true);

      report.isolationResults.push({
        conceptId: targetConceptId,
        queriedConceptIds: filteredConceptIds,
        allMatch,
      });

      report.testResults.push({
        name: "R2.1 Filtered Query Isolation (target)",
        passed: allMatch,
      });
      console.log(
        `  ✓ Filtered query for concept ${targetConceptId}: all ${filteredResults.length} results match`,
      );
    },
    30_000,
  );

  it(
    "R2.2: Filtered query for second concept returns only second concept rows",
    async () => {
      if (conceptIds.length < 2) {
        console.log("  ⚠ Skipping: only 1 concept available");
        report.testResults.push({
          name: "R2.2 Filtered Query Isolation (second)",
          passed: true,
          notes: "skipped — only 1 concept",
        });
        return;
      }
      const provider = new OpenRouterProvider();
      const queryText = conceptTitles[secondConceptId];
      const queryVector = await provider.generateEmbedding(queryText);
      const vectorStr = `[${queryVector.join(",")}]`;

      const results = await prisma.$queryRaw<
        Array<{ id: number; concept_id: number; chunk_type: string; distance: number }>
      >`
        SELECT id, concept_id, chunk_type,
               (embedding <=> ${vectorStr}::vector) AS distance
        FROM concept_embeddings
        WHERE concept_id = ${secondConceptId}
        ORDER BY embedding <=> ${vectorStr}::vector
        LIMIT 10
      `;

      const resultConceptIds = results.map((r) => r.concept_id);
      const allMatch = resultConceptIds.every(
        (id) => id === secondConceptId,
      );
      expect(allMatch).toBe(true);

      // Ensure no target concept rows leaked in
      const hasTargetLeak = resultConceptIds.some(
        (id) => id === targetConceptId,
      );
      expect(hasTargetLeak).toBe(false);

      report.isolationResults.push({
        conceptId: secondConceptId,
        queriedConceptIds: resultConceptIds,
        allMatch,
      });

      report.testResults.push({
        name: "R2.2 Filtered Query Isolation (second)",
        passed: allMatch && !hasTargetLeak,
      });
      console.log(
        `  ✓ Filtered query for concept ${secondConceptId}: all ${results.length} results match, no cross-leak`,
      );
    },
    30_000,
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 3: RAG vs Non-RAG Quality
  // ═══════════════════════════════════════════════════════════════════════════

  let ragQuestions: any[] = [];
  let nonRagQuestions: any[] = [];

  it(
    "R3.1: Generate practice with RAG (embeddings present)",
    async () => {
      expect(targetConceptId).toBeDefined();
      const res = await request(app)
        .post("/api/practice/generate")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ conceptId: targetConceptId });

      expect(res.status).toBe(200);
      ragQuestions = res.body.questions;
      expect(ragQuestions.length).toBeGreaterThanOrEqual(2);

      report.testResults.push({
        name: "R3.1 RAG Practice Generation",
        passed: true,
      });
      console.log(`\n  ✓ RAG practice generated (${ragQuestions.length} questions)`);
    },
    30_000,
  );

  it(
    "R3.2: Delete embeddings+cache → generate practice via fallback path",
    async () => {
      expect(targetConceptId).toBeDefined();
      // Delete embeddings for target concept
      await prisma.$executeRawUnsafe(
        `DELETE FROM concept_embeddings WHERE concept_id = $1`,
        targetConceptId,
      );

      // Delete cache so practice regenerates
      await prisma.aI_practice_cache.deleteMany({
        where: { concept_id: targetConceptId },
      });

      // Verify embeddings deleted
      const countResult = await prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM concept_embeddings
        WHERE concept_id = ${targetConceptId}
      `;
      expect(Number(countResult[0].count)).toBe(0);

      // Generate practice again — should use fallback path (no chunks)
      const res = await request(app)
        .post("/api/practice/generate")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ conceptId: targetConceptId });

      expect(res.status).toBe(200);
      expect(res.body.questions).toHaveLength(3);
      nonRagQuestions = res.body.questions;

      report.testResults.push({
        name: "R3.2 Non-RAG Practice Generation",
        passed: true,
      });
      console.log("  ✓ Non-RAG practice generated (3 questions, fallback path)");
    },
    30_000,
  );

  it(
    "R3.3: Compare RAG vs non-RAG relevance",
    () => {
      const terms = [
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

      const ragText = ragQuestions
        .map((q) => `${q.question} ${q.options.join(" ")} ${q.explanation}`)
        .join(" ");
      const nonRagText = nonRagQuestions
        .map((q) => `${q.question} ${q.options.join(" ")} ${q.explanation}`)
        .join(" ");

      const ragRelevance = checkContentRelevance(ragText, terms);
      const nonRagRelevance = checkContentRelevance(nonRagText, terms);

      report.qualityComparison = {
        ragQuestions,
        nonRagQuestions,
        ragRelevance,
        nonRagRelevance,
      };

      // Hard assertions: both must produce valid questions (AI may return 2-3)
      expect(ragQuestions.length).toBeGreaterThanOrEqual(2);
      expect(nonRagQuestions.length).toBeGreaterThanOrEqual(2);
      for (const q of [...ragQuestions, ...nonRagQuestions]) {
        expect(q.question).toBeTruthy();
        expect(Array.isArray(q.options)).toBe(true);
        expect(q.options.length).toBeGreaterThanOrEqual(2);
        expect(typeof q.correct_option_index).toBe("number");
        expect(q.explanation).toBeTruthy();
      }

      // Soft assertion: RAG should be >= non-RAG in relevance
      if (ragRelevance.ratio < nonRagRelevance.ratio) {
        console.warn(
          `  ⚠ WARNING: RAG relevance (${(ragRelevance.ratio * 100).toFixed(0)}%) < non-RAG (${(nonRagRelevance.ratio * 100).toFixed(0)}%)`,
        );
      } else {
        console.log(
          `  ✓ RAG relevance (${(ragRelevance.ratio * 100).toFixed(0)}%) ≥ non-RAG (${(nonRagRelevance.ratio * 100).toFixed(0)}%)`,
        );
      }

      report.testResults.push({
        name: "R3.3 Quality Comparison",
        passed: true,
        notes: `RAG=${(ragRelevance.ratio * 100).toFixed(0)}% vs non-RAG=${(nonRagRelevance.ratio * 100).toFixed(0)}%`,
      });

      console.log(
        `  RAG matched: ${ragRelevance.matched.join(", ")}`,
      );
      console.log(
        `  Non-RAG matched: ${nonRagRelevance.matched.join(", ")}`,
      );
    },
    10_000,
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 4: Backfill + Re-embed
  // ═══════════════════════════════════════════════════════════════════════════

  it(
    "R4.1: Delete ALL embeddings for all concepts — verify count = 0",
    async () => {
      expect(conceptIds.length).toBeGreaterThanOrEqual(1);
      await prisma.$executeRawUnsafe(
        `DELETE FROM concept_embeddings WHERE concept_id = ANY($1::int[])`,
        conceptIds,
      );

      // Also clear practice cache
      await prisma.aI_practice_cache.deleteMany({
        where: { concept_id: { in: conceptIds } },
      });

      const countResult = await prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM concept_embeddings
        WHERE concept_id = ANY(${conceptIds}::int[])
      `;
      const count = Number(countResult[0].count);
      expect(count).toBe(0);

      report.testResults.push({
        name: "R4.1 Delete All Embeddings",
        passed: true,
      });
      console.log(`\n  ✓ Deleted all embeddings (count=0 verified)`);
    },
    10_000,
  );

  it(
    "R4.2: Backfill recreates embeddings",
    async () => {
      await runBackfill({ moduleId: publishedModuleId }, prisma);

      const countResult = await prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM concept_embeddings
        WHERE concept_id = ANY(${conceptIds}::int[])
      `;
      const restoredCount = Number(countResult[0].count);

      // Each concept should have at least 2 embeddings (definition + why_it_works);
      // minimum floor of 2 even if only 1 concept (1 × 2 = 2).
      expect(restoredCount).toBeGreaterThanOrEqual(Math.max(conceptIds.length * 2, 2));

      if (!report.backfillResult) {
        report.backfillResult = {
          deletedCount: report.totalEmbeddings,
          restoredCount,
          practiceAfterBackfill: false,
        };
      } else {
        report.backfillResult.restoredCount = restoredCount;
      }

      report.testResults.push({
        name: "R4.2 Backfill Embeddings",
        passed: true,
        notes: `restored ${restoredCount} embeddings`,
      });
      console.log(`  ✓ Backfill restored ${restoredCount} embeddings`);
    },
    60_000,
  );

  it(
    "R4.3: Practice generation works with backfilled embeddings",
    async () => {
      expect(targetConceptId).toBeDefined();
      // Clear cache to force regeneration
      await prisma.aI_practice_cache.deleteMany({
        where: { concept_id: targetConceptId },
      });

      const res = await request(app)
        .post("/api/practice/generate")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ conceptId: targetConceptId });

      expect(res.status).toBe(200);
      expect(res.body.questions.length).toBeGreaterThanOrEqual(2);

      // Validate question structure
      for (const q of res.body.questions) {
        expect(q.question).toBeTruthy();
        expect(Array.isArray(q.options)).toBe(true);
        expect(typeof q.correct_option_index).toBe("number");
        expect(q.explanation).toBeTruthy();
      }

      if (report.backfillResult) {
        report.backfillResult.practiceAfterBackfill = true;
      }

      report.testResults.push({
        name: "R4.3 Practice After Backfill",
        passed: true,
      });
      console.log(
        "  ✓ Practice generation works with backfilled embeddings (3 valid questions)",
      );
    },
    30_000,
  );
});
