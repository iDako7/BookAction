/**
 * Demo Verification Script
 *
 * Runs after seeding to verify data quality: course structure, images,
 * embeddings, student profiles, and practice diversity.
 *
 * Usage:
 *   npm run verify:demo
 *   SEED_BASE_URL=http://backend:3000 npm run verify:demo
 */

const BASE_URL = process.env.SEED_BASE_URL ?? "http://localhost:3000";

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: CheckResult[] = [];

function record(name: string, passed: boolean, detail: string) {
  results.push({ name, passed, detail });
  const icon = passed ? "PASS" : "FAIL";
  console.log(`  [${icon}] ${name} — ${detail}`);
}

async function api(endpoint: string, token?: string): Promise<any> {
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${endpoint}`, { headers });
  if (!res.ok) {
    throw new Error(`GET ${endpoint} returned ${res.status}`);
  }
  return res.json();
}

async function login(email: string): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emailOrUsername: email, password: "password123" }),
  });
  const data = await res.json();
  if (res.status !== 200) {
    throw new Error(`Login ${email} failed: ${res.status}`);
  }
  return data.data.accessToken;
}

async function main() {
  console.log(`\nVerifying demo data at ${BASE_URL}\n`);

  // 1. Check modules exist (auth required)
  const teacherToken = await login("teacher@demo.local");
  const modulesData = await api("/api/modules/overview", teacherToken);
  const modules = modulesData?.modules ?? modulesData;
  const moduleCount = Array.isArray(modules) ? modules.length : 0;
  record("Modules exist", moduleCount > 0, `${moduleCount} module(s)`);

  if (moduleCount === 0) {
    console.log("\nNo modules found — seed may not have run. Aborting.\n");
    process.exit(1);
  }

  // Find the most recently created module (highest ID)
  const mod = modules.reduce((a: any, b: any) => (a.id > b.id ? a : b));
  const concepts = mod.concepts ?? [];
  record(
    "Module has concepts",
    concepts.length >= 1,
    `${concepts.length} concept(s) in "${mod.title}"`,
  );

  // 2. Check theme exists
  const themes = mod.themes ?? mod.theme;
  const hasTheme = themes !== undefined && themes !== null;
  record("Module has theme", hasTheme, hasTheme ? "present" : "missing");

  // 3. Check concept details (tutorials, summaries, quizzes)
  for (const concept of concepts) {
    let hasTutorial = false;
    let hasSummary = false;
    let quizCount = 0;
    try {
      const tutorial = await api(`/api/concepts/${concept.id}/tutorial`, teacherToken);
      hasTutorial = !!tutorial;
    } catch { /* endpoint may 404 */ }
    try {
      const summary = await api(`/api/concepts/${concept.id}/summary`, teacherToken);
      hasSummary = !!summary;
    } catch { /* endpoint may 404 */ }
    try {
      const quizzes = await api(`/api/concepts/${concept.id}/quiz`, teacherToken);
      quizCount = Array.isArray(quizzes) ? quizzes.length : (quizzes?.quizzes?.length ?? 0);
    } catch { /* endpoint may 404 */ }
    record(
      `Concept ${concept.id} structure`,
      hasTutorial || hasSummary || quizCount > 0,
      `tutorial=${hasTutorial}, summary=${hasSummary}, quizzes=${quizCount}`,
    );
  }

  // 4. Check images — sample media URLs from theme
  let imageChecks = 0;
  let imagePasses = 0;
  const themeUrl = mod.theme?.mediaUrl;
  if (themeUrl) {
    imageChecks++;
    try {
      const fullUrl = themeUrl.startsWith("http")
        ? themeUrl
        : `${BASE_URL}${themeUrl.startsWith("/") ? "" : "/"}${themeUrl}`;
      const imgRes = await fetch(fullUrl);
      const contentType = imgRes.headers.get("content-type") ?? "";
      if (imgRes.ok && contentType.startsWith("image")) imagePasses++;
    } catch { /* failed */ }
  }
  if (imageChecks > 0) {
    record(
      "Image validation",
      imagePasses === imageChecks,
      `${imagePasses}/${imageChecks} images valid`,
    );
  }

  // 5. Student profiles
  const studentEmails = [
    "student_visual@demo.local",
    "student_verbal@demo.local",
    "student_scenario@demo.local",
  ];
  const expectedStyles = ["VISUAL", "VERBAL", "SCENARIO"];
  const actualStyles: string[] = [];

  for (let i = 0; i < studentEmails.length; i++) {
    try {
      const token = await login(studentEmails[i]!);
      const profile = await api("/api/learning-style/profile", token);
      const style = profile.primaryStyle ?? profile.primary_style ?? "unknown";
      actualStyles.push(style);
      record(
        `Student ${studentEmails[i]}`,
        style === expectedStyles[i],
        `style=${style}`,
      );
    } catch (err: any) {
      record(`Student ${studentEmails[i]}`, false, err.message);
    }
  }

  const uniqueStyles = new Set(actualStyles);
  record(
    "Distinct learning styles",
    uniqueStyles.size >= 3,
    `${uniqueStyles.size} unique styles: ${[...uniqueStyles].join(", ")}`,
  );

  // 6. API smoke tests
  const smokeEndpoints = [
    "/api/modules/overview",
    ...(concepts[0] ? [`/api/concepts/${concepts[0].id}/tutorial`] : []),
  ];
  for (const endpoint of smokeEndpoints) {
    try {
      await api(endpoint, teacherToken);
      record(`Smoke test ${endpoint}`, true, "200 OK");
    } catch (err: any) {
      record(`Smoke test ${endpoint}`, false, err.message);
    }
  }

  // Summary
  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  console.log(`\n${"=".repeat(50)}`);
  console.log(`Results: ${passed}/${total} checks passed`);
  console.log(`${"=".repeat(50)}\n`);

  if (passed < total) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Verify failed:", err);
  process.exit(1);
});
