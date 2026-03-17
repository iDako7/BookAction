import request from "supertest";
import bcrypt from "bcrypt";
import { app, prisma } from "../src/app.js";

export { app, prisma };

export const TEST_USER = {
  email: "student@example.com",
  username: "demo_student",
  password: "password123",
};

export const NEW_USER = {
  email: "newuser@test.com",
  username: "newuser",
  password: "Test123!@#",
};

/**
 * Upsert the shared test student so tests never depend on external seed data.
 */
export async function ensureTestUser(): Promise<void> {
  const hash = await bcrypt.hash(TEST_USER.password, 10);
  await prisma.user.upsert({
    where: { email: TEST_USER.email },
    update: { password_hash: hash, username: TEST_USER.username },
    create: {
      email: TEST_USER.email,
      username: TEST_USER.username,
      password_hash: hash,
      role: "STUDENT",
      is_active: true,
    },
  });
}

/**
 * Helper: Login and get access token
 */
export async function getAuthToken(): Promise<string> {
  await ensureTestUser();

  const response = await request(app)
    .post("/api/auth/login")
    .send({
      emailOrUsername: TEST_USER.email,
      password: TEST_USER.password,
    });

  if (response.status !== 200) {
    throw new Error(`Login failed: ${JSON.stringify(response.body)}`);
  }

  return response.body.data.accessToken;
}

/**
 * Helper: Make authenticated GET request
 */
export async function authGet(url: string, token: string) {
  return request(app).get(url).set("Authorization", `Bearer ${token}`);
}

/**
 * Helper: Make authenticated POST request
 */
export async function authPost(url: string, token: string, body: object) {
  return request(app)
    .post(url)
    .set("Authorization", `Bearer ${token}`)
    .send(body);
}

/**
 * Cleanup: Delete test user created during registration tests
 */
export async function cleanupTestUser(email: string): Promise<void> {
  try {
    await prisma.user.delete({
      where: { email },
    });
  } catch (error) {
    // User might not exist, ignore error
  }
}
