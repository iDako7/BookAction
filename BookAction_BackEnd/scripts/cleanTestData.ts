/**
 * Clean Test Data Script
 *
 * Removes test modules and all related data while keeping users intact.
 *
 * Usage:
 *   npx tsx scripts/cleanTestData.ts --list              # Show all modules
 *   npx tsx scripts/cleanTestData.ts --keep 5,12         # Delete all except modules 5 and 12
 */

import "dotenv/config";
import pg from "pg";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function log(msg: string) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

function parseArgs(): { mode: "list" } | { mode: "keep"; ids: number[] } {
  const args = process.argv.slice(2);

  if (args.includes("--list")) {
    return { mode: "list" };
  }

  const keepIdx = args.indexOf("--keep");
  if (keepIdx !== -1 && args[keepIdx + 1]) {
    const ids = args[keepIdx + 1]
      .split(",")
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !isNaN(n));
    if (ids.length === 0) {
      console.error("Error: --keep requires comma-separated module IDs");
      process.exit(1);
    }
    return { mode: "keep", ids };
  }

  console.error("Usage:");
  console.error("  npx tsx scripts/cleanTestData.ts --list");
  console.error("  npx tsx scripts/cleanTestData.ts --keep <id1,id2,...>");
  process.exit(1);
}

// ─── List mode ───────────────────────────────────────────────────────────────

async function listModules(pool: pg.Pool) {
  const result = await pool.query(`
    SELECT
      m.id,
      m.title,
      m.is_published,
      m.created_at,
      COUNT(c.id)::int AS concept_count
    FROM "Module" m
    LEFT JOIN "Concept" c ON c.module_id = m.id
    GROUP BY m.id
    ORDER BY m.id
  `);

  if (result.rows.length === 0) {
    log("No modules found in the database.");
    return;
  }

  console.log("\n  ID | Published | Concepts | Created              | Title");
  console.log("  ---|-----------|----------|----------------------|------");
  for (const row of result.rows) {
    const published = row.is_published ? "yes" : "no ";
    const created = new Date(row.created_at).toISOString().slice(0, 19);
    console.log(
      `  ${String(row.id).padStart(2)} | ${published.padEnd(9)} | ${String(row.concept_count).padStart(8)} | ${created} | ${row.title}`,
    );
  }
  console.log(`\n  Total: ${result.rows.length} module(s)\n`);
}

// ─── Cleanup mode ────────────────────────────────────────────────────────────

async function cleanup(pool: pg.Pool, keepIds: number[]) {
  // Verify keep IDs exist
  const existing = await pool.query(
    `SELECT id, title FROM "Module" WHERE id = ANY($1)`,
    [keepIds],
  );
  if (existing.rows.length !== keepIds.length) {
    const found = existing.rows.map((r: { id: number }) => r.id);
    const missing = keepIds.filter((id) => !found.includes(id));
    console.error(`Error: Module IDs not found: ${missing.join(", ")}`);
    process.exit(1);
  }

  log(`Keeping modules: ${existing.rows.map((r: { id: number; title: string }) => `${r.id} (${r.title})`).join(", ")}`);

  // Find modules to delete
  const toDelete = await pool.query(
    `SELECT id, title FROM "Module" WHERE id != ALL($1) ORDER BY id`,
    [keepIds],
  );
  if (toDelete.rows.length === 0) {
    log("Nothing to delete — all modules are in the keep list.");
    return;
  }

  const deleteIds = toDelete.rows.map((r: { id: number }) => r.id);
  log(`Deleting ${toDelete.rows.length} module(s): ${toDelete.rows.map((r: { id: number; title: string }) => `${r.id} (${r.title})`).join(", ")}`);

  // Get concept IDs for deleted modules
  const concepts = await pool.query(
    `SELECT id FROM "Concept" WHERE module_id = ANY($1)`,
    [deleteIds],
  );
  const conceptIds = concepts.rows.map((r: { id: number }) => r.id);

  // Get quiz IDs for deleted modules' concepts
  const quizzes = await pool.query(
    `SELECT id FROM "Quiz" WHERE concept_id = ANY($1)`,
    [conceptIds],
  );
  const quizIds = quizzes.rows.map((r: { id: number }) => r.id);

  // Get reflection IDs for deleted modules
  const reflections = await pool.query(
    `SELECT id FROM "Reflection" WHERE module_id = ANY($1)`,
    [deleteIds],
  );
  const reflectionIds = reflections.rows.map((r: { id: number }) => r.id);

  // Delete in FK-safe order
  const steps: { label: string; query: string; params: unknown[] }[] = [
    {
      label: "User_response (quiz)",
      query: `DELETE FROM "User_response" WHERE quiz_id = ANY($1)`,
      params: [quizIds],
    },
    {
      label: "User_response (reflection)",
      query: `DELETE FROM "User_response" WHERE reflection_id = ANY($1)`,
      params: [reflectionIds],
    },
    {
      label: "User_concept_progress",
      query: `DELETE FROM "User_concept_progress" WHERE concept_id = ANY($1)`,
      params: [conceptIds],
    },
    {
      label: "User_concept_medal",
      query: `DELETE FROM "User_concept_medal" WHERE concept_id = ANY($1)`,
      params: [conceptIds],
    },
    {
      label: "User_module_medal",
      query: `DELETE FROM "User_module_medal" WHERE module_id = ANY($1)`,
      params: [deleteIds],
    },
    {
      label: "AI_practice_cache",
      query: `DELETE FROM "AI_practice_cache" WHERE concept_id = ANY($1)`,
      params: [conceptIds],
    },
    {
      label: "concept_embeddings",
      query: `DELETE FROM "concept_embeddings" WHERE concept_id = ANY($1)`,
      params: [conceptIds],
    },
    {
      label: "Reflection",
      query: `DELETE FROM "Reflection" WHERE module_id = ANY($1)`,
      params: [deleteIds],
    },
    {
      label: "Quiz",
      query: `DELETE FROM "Quiz" WHERE concept_id = ANY($1)`,
      params: [conceptIds],
    },
    {
      label: "Summary",
      query: `DELETE FROM "Summary" WHERE concept_id = ANY($1)`,
      params: [conceptIds],
    },
    {
      label: "Tutorial",
      query: `DELETE FROM "Tutorial" WHERE concept_id = ANY($1)`,
      params: [conceptIds],
    },
    {
      label: "Concept",
      query: `DELETE FROM "Concept" WHERE module_id = ANY($1)`,
      params: [deleteIds],
    },
    {
      label: "Theme",
      query: `DELETE FROM "Theme" WHERE module_id = ANY($1)`,
      params: [deleteIds],
    },
    {
      label: "Module",
      query: `DELETE FROM "Module" WHERE id = ANY($1)`,
      params: [deleteIds],
    },
    {
      label: "Course_draft (orphaned)",
      query: `DELETE FROM "Course_draft" WHERE published_module_id = ANY($1)`,
      params: [deleteIds],
    },
  ];

  for (const step of steps) {
    const result = await pool.query(step.query, step.params);
    if (result.rowCount && result.rowCount > 0) {
      log(`  Deleted ${result.rowCount} row(s) from ${step.label}`);
    }
  }

  log("Cleanup complete.");
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const config = parseArgs();
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

  try {
    if (config.mode === "list") {
      await listModules(pool);
    } else {
      await cleanup(pool, config.ids);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Script failed:", err);
  process.exit(1);
});
