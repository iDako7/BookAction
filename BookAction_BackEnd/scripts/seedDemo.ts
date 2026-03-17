/**
 * Demo Seed Script
 *
 * Populates the backend with real AI-generated course content and student
 * profiles for frontend testing. Calls the live API endpoints via fetch.
 *
 * Usage:
 *   npm run seed:demo
 *   SEED_BASE_URL=http://backend:3000 npm run seed:demo
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import pg from "pg";

const BASE_URL = process.env.SEED_BASE_URL ?? "http://localhost:3000";

// ─── Types ───────────────────────────────────────────────────────────────────

type UnitContent = {
  title: string;
  slidesPath: string;
  quizzesPath: string;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function log(msg: string) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

async function waitForBackend(maxAttempts = 60, intervalMs = 2000) {
  log("Waiting for backend to be ready...");
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/modules`);
      if (res.status > 0) {
        log("Backend is ready!");
        return;
      }
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error("Backend did not become ready in time");
}

async function api(
  method: string,
  endpoint: string,
  opts: { body?: unknown; token?: string; timeoutMs?: number } = {},
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {};
  if (opts.token) headers["Authorization"] = `Bearer ${opts.token}`;
  if (opts.body && !(opts.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    opts.timeoutMs ?? 30_000,
  );

  try {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      method,
      headers,
      body:
        opts.body instanceof FormData
          ? opts.body
          : opts.body
            ? JSON.stringify(opts.body)
            : undefined,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  } finally {
    clearTimeout(timeout);
  }
}

async function register(
  email: string,
  username: string,
  password: string,
): Promise<string> {
  // Try register first, fall back to login if already exists
  const reg = await api("POST", "/api/auth/register", {
    body: { email, username, password },
  });
  if (reg.status === 201) {
    return reg.data.data.accessToken;
  }

  // Already exists — just login
  const login = await api("POST", "/api/auth/login", {
    body: { emailOrUsername: email, password },
  });
  if (login.status !== 200) {
    throw new Error(
      `Failed to login ${email}: ${login.status} ${JSON.stringify(login.data)}`,
    );
  }
  return login.data.data.accessToken;
}

// ─── Database cleanup ────────────────────────────────────────────────────────

async function cleanDatabase(pool: pg.Pool) {
  log("Cleaning database...");
  await pool.query(`
    TRUNCATE TABLE
      "User_module_medal", "User_concept_medal", "AI_practice_cache",
      "Course_draft", "User_learning_profile", "User_response",
      "User_concept_progress", "concept_embeddings", "RefreshToken",
      "Quiz", "Summary", "Tutorial", "Reflection", "Concept",
      "Theme", "Module", "User"
    RESTART IDENTITY CASCADE
  `);
  log("Database cleaned — all tables truncated, IDs restarted.");
}

// ─── Course content discovery ────────────────────────────────────────────────

function discoverUnits(): UnitContent[] {
  const candidates = [
    "./course content",
    "/app/course-content",
    path.join(process.cwd(), "course content"),
  ];

  let contentDir: string | null = null;
  for (const dir of candidates) {
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
      contentDir = dir;
      break;
    }
  }
  if (!contentDir) {
    throw new Error(
      "Course content directory not found. Ensure 'course content/' directory exists.",
    );
  }

  const units: UnitContent[] = [];
  const subdirs = fs
    .readdirSync(contentDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const subdir of subdirs) {
    const dirPath = path.join(contentDir, subdir);
    const files = fs.readdirSync(dirPath);

    const slidesFile = files.find((f) => f.includes("Teaching Notes") && f.endsWith(".pdf"));
    const quizzesFile = files.find((f) => /Pre[- ]/.test(f) && f.endsWith(".pdf"));

    if (!slidesFile || !quizzesFile) {
      log(`Skipping "${subdir}" — missing required PDFs (slides: ${!!slidesFile}, quizzes: ${!!quizzesFile})`);
      continue;
    }

    // Extract title from slides filename: strip " - Teaching Notes.pdf"
    const title = slidesFile.replace(/ - Teaching Notes\.pdf$/i, "");

    units.push({
      title,
      slidesPath: path.join(dirPath, slidesFile),
      quizzesPath: path.join(dirPath, quizzesFile),
    });
  }

  if (units.length === 0) {
    throw new Error("No valid unit folders found in course content directory.");
  }

  return units;
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  log("=== BookAction Demo Seed ===");
  log(`Base URL: ${BASE_URL}`);

  // 1. Wait for backend
  await waitForBackend();

  // 2. Clean database
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await cleanDatabase(pool);

    // 3. Create teacher
    log("Creating teacher account...");
    let teacherToken = await register(
      "teacher@demo.local",
      "demo_teacher",
      "password123",
    );
    log("Teacher ready. Promoting to TEACHER role...");
    await pool.query(
      `UPDATE "User" SET role = 'TEACHER' WHERE email = $1`,
      ["teacher@demo.local"],
    );
    // Re-login to get token with updated role
    const loginRes = await api("POST", "/api/auth/login", {
      body: { emailOrUsername: "teacher@demo.local", password: "password123" },
    });
    teacherToken = loginRes.data.data.accessToken;
    log("Teacher promoted and re-authenticated.");

    // 4. Discover units
    const units = discoverUnits();
    log(`Discovered ${units.length} unit(s): ${units.map((u) => u.title).join(", ")}`);

    // 5. Process each unit through the AI pipeline
    const allConceptIds: number[] = [];
    const publishedModules: { title: string; moduleId: number }[] = [];

    for (let i = 0; i < units.length; i++) {
      const unit = units[i];
      const progress = `[${i + 1}/${units.length}]`;

      try {
        // Upload PDFs
        log(`${progress} Uploading "${unit.title}"...`);
        const form = new FormData();
        form.append("title", unit.title);
        form.append(
          "slides",
          new Blob([fs.readFileSync(unit.slidesPath)], { type: "application/pdf" }),
          "Teaching Notes.pdf",
        );
        form.append(
          "quizzes",
          new Blob([fs.readFileSync(unit.quizzesPath)], { type: "application/pdf" }),
          "Pre-Lesson Assessment.pdf",
        );

        const uploadRes = await api("POST", "/api/courses/upload", {
          body: form,
          token: teacherToken,
          timeoutMs: 60_000,
        });
        if (uploadRes.status !== 201) {
          throw new Error(
            `Upload failed: ${uploadRes.status} ${JSON.stringify(uploadRes.data)}`,
          );
        }
        const draftId = uploadRes.data.draftId;
        log(`${progress} Draft created: id=${draftId}`);

        // Generate course structure (AI vision)
        log(`${progress} Generating course structure (AI vision)... this may take a few minutes`);
        const genRes = await api("POST", `/api/courses/${draftId}/generate`, {
          token: teacherToken,
          timeoutMs: 180_000,
        });
        if (genRes.status !== 200) {
          throw new Error(
            `Generate failed: ${genRes.status} ${JSON.stringify(genRes.data)}`,
          );
        }
        log(`${progress} Course structure generated. Status: ${genRes.data.status}`);

        // Generate images
        log(`${progress} Generating images... this may take several minutes`);
        const imgRes = await api(
          "POST",
          `/api/courses/${draftId}/generate-images`,
          {
            token: teacherToken,
            timeoutMs: 600_000,
          },
        );
        if (imgRes.status !== 200) {
          throw new Error(
            `Image generation failed: ${imgRes.status} ${JSON.stringify(imgRes.data)}`,
          );
        }
        log(`${progress} Images generated. Status: ${imgRes.data.status}`);

        // Publish
        log(`${progress} Publishing "${unit.title}"...`);
        const pubRes = await api("POST", `/api/courses/${draftId}/publish`, {
          token: teacherToken,
          timeoutMs: 60_000,
        });
        if (pubRes.status !== 201) {
          throw new Error(
            `Publish failed: ${pubRes.status} ${JSON.stringify(pubRes.data)}`,
          );
        }
        const moduleId = pubRes.data.moduleId;
        publishedModules.push({ title: unit.title, moduleId });
        log(`${progress} Published! moduleId=${moduleId}`);

        // Collect concept IDs
        const modulesRes = await api("GET", "/api/modules/overview", {
          token: teacherToken,
        });
        const modules = modulesRes.data?.modules ?? modulesRes.data;
        const targetModule = Array.isArray(modules)
          ? modules.find((m: any) => m.id === moduleId)
          : null;
        if (targetModule?.concepts) {
          const ids = targetModule.concepts.map((c: any) => c.id);
          allConceptIds.push(...ids);
          log(`${progress} Found ${ids.length} concepts: ${ids.join(", ")}`);
        }
      } catch (err) {
        log(`${progress} ERROR processing "${unit.title}": ${err}`);
        log(`${progress} Skipping to next unit...`);
      }
    }

    log(`Total concepts across all units: ${allConceptIds.length}`);

    // 6. Create students with different learning styles
    const students = [
      {
        email: "student_visual@demo.local",
        username: "student_visual",
        style: "VISUAL",
      },
      {
        email: "student_verbal@demo.local",
        username: "student_verbal",
        style: "VERBAL",
      },
      {
        email: "student_scenario@demo.local",
        username: "student_scenario",
        style: "SCENARIO",
      },
    ];

    for (const student of students) {
      log(`Setting up ${student.username} (${student.style})...`);

      const token = await register(
        student.email,
        student.username,
        "password123",
      );

      // Submit learning style — 8 responses all the same style
      const responses = Array(8).fill(student.style);
      const styleRes = await api("POST", "/api/learning-style/submit", {
        body: { responses },
        token,
      });
      if (styleRes.status !== 200) {
        log(
          `  Warning: learning style submit returned ${styleRes.status}: ${JSON.stringify(styleRes.data)}`,
        );
      } else {
        log(`  Learning style set: ${styleRes.data.primaryStyle}`);
      }

      // Generate practice for each concept
      for (const conceptId of allConceptIds) {
        const practiceRes = await api("POST", "/api/practice/generate", {
          body: { conceptId },
          token,
          timeoutMs: 60_000,
        });
        if (practiceRes.status === 200) {
          log(
            `  Practice generated for concept ${conceptId} (${practiceRes.data.questions?.length ?? 0} questions)`,
          );
        } else {
          log(
            `  Warning: practice generation for concept ${conceptId} returned ${practiceRes.status}`,
          );
        }
      }
    }

    // 7. Print summary
    log("");
    log("=== SEED COMPLETE ===");
    log("");
    log("Credentials:");
    log("  Teacher:  teacher@demo.local / password123");
    log("  Student:  student_visual@demo.local / password123  (VISUAL)");
    log("  Student:  student_verbal@demo.local / password123  (VERBAL)");
    log("  Student:  student_scenario@demo.local / password123  (SCENARIO)");
    log("");
    log("Published modules:");
    for (const mod of publishedModules) {
      log(`  ID ${mod.moduleId}: ${mod.title}`);
    }
    log(`Total concepts: ${allConceptIds.join(", ")}`);
    log(`API: ${BASE_URL}/api/modules`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
