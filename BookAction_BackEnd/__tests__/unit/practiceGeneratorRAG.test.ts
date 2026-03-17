/**
 * Unit tests for buildPracticePromptMessages — RAG prompt construction helper.
 *
 * This function does NOT yet exist in PracticeGeneratorService.ts — the import
 * will fail, making all tests in this file red until the implementation is added.
 *
 * What buildPracticePromptMessages(concept, chunks, learningStyle) should return:
 * - AIMessage[] with at least two messages: system + user
 * - When chunks provided: user message body should include chunk_type as a label
 *   (e.g. "[definition]") and the chunk content text
 * - When no chunks: user message should include concept.definition and
 *   concept.why_it_works text directly (fallback context)
 */

// This import will throw because buildPracticePromptMessages doesn't exist yet —
// all tests in this file will be red until the export is added to PracticeGeneratorService.ts
import { buildPracticePromptMessages } from "../../src/services/PracticeGeneratorService.js";

// ─── Mock Fixtures ────────────────────────────────────────────────────────────

const mockConcept = {
  id: 1,
  title: "Test Concept",
  definition: "Test def",
  why_it_works: "Test why",
  module_id: 1,
  order_index: 1,
  created_at: new Date(),
  updated_at: new Date(),
  quizzes: [],
};

const chunk1 = {
  id: 1,
  concept_id: 1,
  chunk_type: "definition",
  content: "Chunk definition content",
  distance: 0.1,
};

const chunk2 = {
  id: 2,
  concept_id: 1,
  chunk_type: "tutorial_good",
  content: "Chunk tutorial_good content",
  distance: 0.2,
};

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe("buildPracticePromptMessages — RAG prompt construction", () => {
  it("should include labelled chunk sections in prompt when chunks are available", () => {
    const messages = buildPracticePromptMessages(mockConcept, [chunk1, chunk2], "VISUAL");

    // Must return an array of messages
    expect(Array.isArray(messages)).toBe(true);
    expect(messages.length).toBeGreaterThanOrEqual(2);

    // Find the user message
    const userMessage = messages.find((m) => m.role === "user");
    expect(userMessage).toBeDefined();

    const userContent = userMessage!.content as string;
    expect(typeof userContent).toBe("string");

    // User message must contain chunk_type labels and their content
    expect(userContent).toContain("[definition]");
    expect(userContent).toContain("Chunk definition content");
    expect(userContent).toContain("[tutorial_good]");
    expect(userContent).toContain("Chunk tutorial_good content");

    // When chunks are provided, the raw concept.definition should NOT appear directly
    // (it has been replaced by the labelled chunk sections)
    expect(userContent).not.toContain(mockConcept.definition);
  });

  it("should fall back to definition+why_it_works when chunks array is empty", () => {
    const messages = buildPracticePromptMessages(mockConcept, [], "VERBAL");

    // Must return an array of messages
    expect(Array.isArray(messages)).toBe(true);
    expect(messages.length).toBeGreaterThanOrEqual(2);

    // Find the user message
    const userMessage = messages.find((m) => m.role === "user");
    expect(userMessage).toBeDefined();

    const userContent = userMessage!.content as string;
    expect(typeof userContent).toBe("string");

    // When no chunks, the user message must contain concept.definition and why_it_works directly
    expect(userContent).toContain(mockConcept.definition);
    expect(userContent).toContain(mockConcept.why_it_works);
  });
});
