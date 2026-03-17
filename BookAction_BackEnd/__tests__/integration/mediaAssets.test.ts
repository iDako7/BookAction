/**
 * Integration test for Bug 6: Missing default.png.
 *
 * The static middleware serves /media/* from public/media/, but
 * public/media/default.png does not exist (only archive/default.png does).
 * After the fix, GET /media/default.png should return 200.
 */
import request from "supertest";
import { app } from "../../tests/setup.js";

describe("Bug 6 — GET /media/default.png", () => {
  it("should return 200 for /media/default.png", async () => {
    const response = await request(app).get("/media/default.png");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/image/);
  });

  it("should return a non-empty body", async () => {
    const response = await request(app).get("/media/default.png");

    expect(response.status).toBe(200);
    expect(response.body.length).toBeGreaterThan(0);
  });
});
