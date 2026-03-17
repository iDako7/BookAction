/**
 * Integration test for Bug 3: Reflection 404/400.
 *
 * Problems:
 * 1. findModuleReflection filters by user_id (defaults to 1), so any user
 *    whose id != 1 gets a 404 on GET /api/modules/:moduleId/reflection.
 * 2. saveModuleReflection takes userId from req.body only — if omitted the
 *    request fails with 400 even though the JWT contains the userId.
 *
 * After the fix:
 * - GET reflection should query by moduleId only (reflections are module-level)
 * - POST reflection should fall back to req.user.userId when req.body.userId
 *   is not provided
 */
import request from "supertest";
import bcrypt from "bcrypt";
import { app, prisma } from "../../tests/setup.js";

describe("Bug 3 — Reflection 404/400 for non-user-1", () => {
  let authToken: string;
  let testUserId: number;
  let moduleId: number;
  let reflectionId: number;

  beforeAll(async () => {
    // Create a test user whose id is very unlikely to be 1
    const hash = await bcrypt.hash("password123", 10);
    const user = await prisma.user.create({
      data: {
        email: "reflection-bug3@test.com",
        username: "reflection_bug3_user",
        password_hash: hash,
        role: "STUDENT",
        is_active: true,
      },
    });
    testUserId = user.id;

    // Login
    const login = await request(app)
      .post("/api/auth/login")
      .send({ emailOrUsername: "reflection-bug3@test.com", password: "password123" });
    authToken = login.body.data.accessToken;

    // Create test module
    const mod = await prisma.module.create({
      data: {
        title: "Reflection Bug3 Test Module",
        description: "For reflection auth bug test",
        order_index: 9800,
      },
    });
    moduleId = mod.id;

    // Create a reflection owned by a DIFFERENT user (user_id = testUserId works,
    // but the bug is that the old code hardcodes user_id=1 in the query).
    // We create the reflection with user_id = testUserId so it exists in the DB,
    // but the old query would filter by user_id=1 and miss it.
    const reflection = await prisma.reflection.create({
      data: {
        user_id: testUserId,
        module_id: moduleId,
        order_index: 1,
        module_summary: "Test reflection prompt for bug 3",
        module_summary_media_url: "https://example.com/reflect-bug3.png",
        learning_advice: "Test learning advice",
      },
    });
    reflectionId = reflection.id;
  });

  afterAll(async () => {
    try {
      await prisma.user_response.deleteMany({ where: { reflection_id: reflectionId } });
    } catch (_) {}
    try {
      await prisma.reflection.deleteMany({ where: { module_id: moduleId } });
    } catch (_) {}
    try {
      await prisma.concept.deleteMany({ where: { module_id: moduleId } });
    } catch (_) {}
    try {
      await prisma.theme.deleteMany({ where: { module_id: moduleId } });
    } catch (_) {}
    try {
      await prisma.module.delete({ where: { id: moduleId } });
    } catch (_) {}
    try {
      await prisma.user.delete({ where: { id: testUserId } });
    } catch (_) {}
    await prisma.$disconnect();
  });

  it("GET /api/modules/:moduleId/reflection should return 200 for any authenticated user", async () => {
    // Before the fix, this returns 404 because the repo filters by user_id=1
    // and our test user's id != 1
    const response = await request(app)
      .get(`/api/modules/${moduleId}/reflection`)
      .set("Authorization", `Bearer ${authToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty("id");
    expect(response.body).toHaveProperty("prompt");
    expect(response.body.id).toBe(reflectionId);
  });

  it("POST /api/modules/:moduleId/reflection should succeed when userId is in body", async () => {
    const response = await request(app)
      .post(`/api/modules/${moduleId}/reflection`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        reflectionId,
        userId: testUserId,
        answer: "My reflection answer with explicit userId",
        timeSpent: 90,
      });

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Reflection saved successfully");
  });

  it("POST /api/modules/:moduleId/reflection should succeed using JWT userId as fallback", async () => {
    // Before the fix, omitting userId in the body causes 400 "Missing required field(s)"
    const response = await request(app)
      .post(`/api/modules/${moduleId}/reflection`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        reflectionId,
        // userId intentionally omitted — should fall back to req.user.userId
        answer: "My reflection answer with JWT fallback",
        timeSpent: 60,
      });

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Reflection saved successfully");
    expect(response.body.userId).toBe(testUserId);
  });
});
