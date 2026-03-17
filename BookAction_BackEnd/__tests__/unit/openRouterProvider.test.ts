/**
 * Unit tests for OpenRouterProvider.
 *
 * Tests the OpenRouter-specific AI provider that uses the OpenAI SDK
 * with a custom baseURL pointing at api.openrouter.ai.
 *
 * All tests are RED until src/services/ai/OpenRouterProvider.ts is created.
 */
import { jest } from "@jest/globals";

const mockChatCreate = jest.fn();

jest.unstable_mockModule("openai", () => ({
  default: jest.fn().mockReturnValue({
    chat: { completions: { create: mockChatCreate } },
  }),
}));

// Dynamic import AFTER mock registration (ESM requirement)
const { OpenRouterProvider } = await import("../../src/services/ai/OpenRouterProvider.js");
const { default: OpenAI } = await import("openai");

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe("OpenRouterProvider", () => {
  beforeEach(() => {
    mockChatCreate.mockClear();
    (OpenAI as jest.Mock).mockClear();
  });

  it("should instantiate OpenAI client with OpenRouter baseURL", () => {
    new OpenRouterProvider();

    expect(OpenAI).toHaveBeenCalledWith(
      expect.objectContaining({
        baseURL: expect.stringContaining("openrouter.ai"),
      }),
    );
  });

  it("should complete() via chat completions and return text", async () => {
    mockChatCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "Hello, world!" } }],
    });

    const provider = new OpenRouterProvider();
    const result = await provider.complete([{ role: "user", content: "Say hello" }]);

    expect(result).toBe("Hello, world!");
    expect(mockChatCreate).toHaveBeenCalledTimes(1);
  });

  it("should completeJSON() and return parsed object", async () => {
    const mockJson = { answer: 42 };
    mockChatCreate.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify(mockJson) } }],
    });

    const provider = new OpenRouterProvider();
    const result = await provider.completeJSON([{ role: "user", content: "Give me JSON" }]);

    expect(result).toEqual(mockJson);
  });

  it("should completeVisionJSON() sending AIContentPart[] messages with image_url parts", async () => {
    mockChatCreate.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify({ title: "Test" }) } }],
    });

    const imageParts = [
      { type: "image_url" as const, image_url: { url: "data:image/png;base64,abc123" } },
    ];

    const provider = new OpenRouterProvider();
    await provider.completeVisionJSON([{ role: "user", content: imageParts }]);

    expect(mockChatCreate).toHaveBeenCalledTimes(1);
    const callArgs = mockChatCreate.mock.calls[0][0] as any;
    const userMessage = callArgs.messages.find((m: any) => m.role === "user");
    expect(userMessage).toBeDefined();
    expect(Array.isArray(userMessage.content)).toBe(true);
    const imageUrlPart = userMessage.content.find((p: any) => p.type === "image_url");
    expect(imageUrlPart).toBeDefined();
    expect(imageUrlPart.image_url.url).toBe("data:image/png;base64,abc123");
  });

  it("should completeVisionJSON() parse and return the JSON response", async () => {
    const expectedCourse = { title: "Vision Course", concepts: [] };
    mockChatCreate.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify(expectedCourse) } }],
    });

    const provider = new OpenRouterProvider();
    const result = await provider.completeVisionJSON([
      { role: "user", content: [{ type: "image_url", image_url: { url: "data:image/png;base64,xyz" } }] },
    ]);

    expect(result).toEqual(expectedCourse);
  });

  it("should generateImage() and return base64 + mimeType", async () => {
    mockChatCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "iVBORw0KGgo..." } }],
    });

    const provider = new OpenRouterProvider();
    const result = await provider.generateImage({ prompt: "A beautiful sunset" });

    expect(mockChatCreate).toHaveBeenCalledTimes(1);
    expect(result).toHaveProperty("base64");
    expect(result).toHaveProperty("mimeType");
    expect(typeof result.base64).toBe("string");
    expect(typeof result.mimeType).toBe("string");
  });

  it("should respect OPENROUTER_VISION_MODEL env var for model selection", async () => {
    const originalEnv = process.env.OPENROUTER_VISION_MODEL;
    process.env.OPENROUTER_VISION_MODEL = "google/gemini-pro-vision";

    mockChatCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "{}" } }],
    });

    const provider = new OpenRouterProvider();
    await provider.completeVisionJSON([
      { role: "user", content: [{ type: "image_url", image_url: { url: "data:image/png;base64,test" } }] },
    ]);

    const callArgs = mockChatCreate.mock.calls[0][0] as any;
    expect(callArgs.model).toBe("google/gemini-pro-vision");

    process.env.OPENROUTER_VISION_MODEL = originalEnv;
  });
});
