/**
 * Unit tests for courseStructureSchema (Zod validation of AI output).
 *
 * V2 field contract:
 * - theme: has `media_prompt` (string), NOT `media_url`/`media_type`
 * - tutorials: `good_story`, `good_media_prompt`, `bad_story`, `bad_media_prompt`
 *   (NOT old `content` field)
 * - Each course must have 2–5 concepts
 * - Each concept must have 1–2 quizzes
 * - Each quiz must have exactly 4 options
 * - `correct_option_index` must be 0–3
 *
 * All tests are RED until src/validation/courseValidation.ts is updated.
 */
import { courseStructureSchema } from "../../src/validation/courseValidation.js";

// ─── Valid base fixture ───────────────────────────────────────────────────────

const VALID_V2 = {
  title: "Fractions in Everyday Life",
  theme: {
    title: "Pizza Party Math",
    context: "We use fractions every time we share food or split a bill.",
    media_prompt: "Children sharing a pizza divided into 8 slices",
  },
  concepts: [
    {
      title: "What is a Fraction?",
      definition: "A fraction represents a part of a whole.",
      why_it_works: "Equal parts let us compare portions precisely.",
      order_index: 1,
      tutorials: [
        {
          good_story: "Maria ate 1/4 of her apple.",
          good_media_prompt: "Apple cut into four equal quarters",
          bad_story: "Maria broke her apple and ate some.",
          bad_media_prompt: "Messily broken apple",
          order_index: 1,
        },
      ],
      quizzes: [
        {
          question: "Q1?",
          options: ["A", "B", "C", "D"],
          correct_option_index: 0,
          explanation: "A is correct",
          order_index: 1,
        },
        {
          question: "Q2?",
          options: ["A", "B", "C", "D"],
          correct_option_index: 1,
          explanation: "B is correct",
          order_index: 2,
        },
      ],
      summaries: [{ content: "Summary.", order_index: 1 }],
    },
    {
      title: "Comparing Fractions",
      definition: "Comparing fractions means deciding which is larger or smaller.",
      why_it_works: "Common denominators make comparison straightforward.",
      order_index: 2,
      tutorials: [
        {
          good_story: "Jake has 1/3 of a cake and Lily has 1/4.",
          good_media_prompt: "Two cakes side by side with different slice sizes",
          bad_story: "Jake and Lily had some cake.",
          bad_media_prompt: "Blurry image of cake",
          order_index: 1,
        },
      ],
      quizzes: [
        {
          question: "Which is larger: 1/3 or 1/4?",
          options: ["1/3", "1/4", "They are equal", "Cannot tell"],
          correct_option_index: 0,
          explanation: "1/3 is larger because thirds are bigger pieces than quarters",
          order_index: 1,
        },
      ],
      summaries: [{ content: "Comparing fractions summary.", order_index: 1 }],
    },
  ],
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function deepCopy<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/** Create a minimal valid concept with the given number of quizzes. */
function makeConcept(index: number, quizCount: number) {
  const quizzes = Array.from({ length: quizCount }, (_, qi) => ({
    question: `Q${qi + 1}?`,
    options: ["A", "B", "C", "D"],
    correct_option_index: 0,
    explanation: "A is correct",
    order_index: qi + 1,
  }));
  return {
    title: `Concept ${index}`,
    definition: `Definition for concept ${index}.`,
    why_it_works: `Explanation for concept ${index}.`,
    order_index: index,
    tutorials: [
      {
        good_story: "Good story.",
        good_media_prompt: "Good prompt",
        bad_story: "Bad story.",
        bad_media_prompt: "Bad prompt",
        order_index: 1,
      },
    ],
    quizzes,
    summaries: [{ content: "Summary.", order_index: 1 }],
  };
}

// ─── Valid cases ──────────────────────────────────────────────────────────────

describe("courseStructureSchema — valid inputs", () => {
  it("accepts a full valid V2 structure", () => {
    const result = courseStructureSchema.safeParse(VALID_V2);
    expect(result.success).toBe(true);
  });

  it("accepts a concept with exactly 2 quizzes (boundary)", () => {
    const input = deepCopy(VALID_V2);
    // First concept already has exactly 2 quizzes
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  it("accepts correct_option_index: 0 (lower boundary)", () => {
    const input = deepCopy(VALID_V2);
    input.concepts[0].quizzes[0].correct_option_index = 0;
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  it("accepts correct_option_index: 3 (upper boundary)", () => {
    const input = deepCopy(VALID_V2);
    input.concepts[0].quizzes[0].correct_option_index = 3;
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(true);
  });
});

// ─── Root-level rejections ────────────────────────────────────────────────────

describe("courseStructureSchema — root level", () => {
  it("rejects missing title", () => {
    const input = deepCopy(VALID_V2) as any;
    delete input.title;
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects empty concepts array", () => {
    const input = deepCopy(VALID_V2);
    input.concepts = [];
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});

// ─── Concept count ───────────────────────────────────────────────────────────

describe("courseStructureSchema — concept count", () => {
  it("rejects a course with only 1 concept", () => {
    const input = deepCopy(VALID_V2);
    input.concepts = [input.concepts[0]];
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("accepts a course with 2 concepts (lower boundary)", () => {
    const input = deepCopy(VALID_V2);
    // VALID_V2 already has 2 concepts
    expect(input.concepts).toHaveLength(2);
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  it("accepts a course with 5 concepts (upper boundary)", () => {
    const input = deepCopy(VALID_V2);
    input.concepts = Array.from({ length: 5 }, (_, i) => makeConcept(i + 1, 1));
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  it("rejects a course with 6 concepts", () => {
    const input = deepCopy(VALID_V2);
    input.concepts = Array.from({ length: 6 }, (_, i) => makeConcept(i + 1, 1));
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});

// ─── Theme rejections ─────────────────────────────────────────────────────────

describe("courseStructureSchema — theme", () => {
  it("rejects missing media_prompt", () => {
    const input = deepCopy(VALID_V2) as any;
    delete input.theme.media_prompt;
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects empty string media_prompt", () => {
    const input = deepCopy(VALID_V2) as any;
    input.theme.media_prompt = "";
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects old-style media_url field (V1 shape not allowed)", () => {
    const input = deepCopy(VALID_V2) as any;
    delete input.theme.media_prompt;
    input.theme.media_url = "http://example.com/image.png";
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});

// ─── Tutorial rejections ──────────────────────────────────────────────────────

describe("courseStructureSchema — tutorials", () => {
  it("rejects old content field (V1 shape)", () => {
    const input = deepCopy(VALID_V2) as any;
    input.concepts[0].tutorials[0] = {
      content: "Old tutorial content",
      media_url: "",
      order_index: 1,
    };
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects missing bad_story", () => {
    const input = deepCopy(VALID_V2) as any;
    delete input.concepts[0].tutorials[0].bad_story;
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects missing good_media_prompt", () => {
    const input = deepCopy(VALID_V2) as any;
    delete input.concepts[0].tutorials[0].good_media_prompt;
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects missing bad_media_prompt", () => {
    const input = deepCopy(VALID_V2) as any;
    delete input.concepts[0].tutorials[0].bad_media_prompt;
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});

// ─── Quiz option count rejections ────────────────────────────────────────────

describe("courseStructureSchema — quiz options", () => {
  it("rejects 3 options (must be exactly 4)", () => {
    const input = deepCopy(VALID_V2);
    input.concepts[0].quizzes[0].options = ["A", "B", "C"];
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects 5 options (must be exactly 4)", () => {
    const input = deepCopy(VALID_V2);
    input.concepts[0].quizzes[0].options = ["A", "B", "C", "D", "E"];
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects correct_option_index: -1 (below lower boundary)", () => {
    const input = deepCopy(VALID_V2);
    input.concepts[0].quizzes[0].correct_option_index = -1;
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects correct_option_index: 4 (above upper boundary)", () => {
    const input = deepCopy(VALID_V2);
    input.concepts[0].quizzes[0].correct_option_index = 4;
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});

// ─── Quiz count per concept ──────────────────────────────────────────────────

describe("courseStructureSchema — quiz count per concept", () => {
  it("rejects concept with 0 quizzes", () => {
    const input = deepCopy(VALID_V2);
    input.concepts[0].quizzes = [];
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("accepts concept with 1 quiz (lower boundary)", () => {
    const input = deepCopy(VALID_V2);
    input.concepts[0].quizzes = [input.concepts[0].quizzes[0]];
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  it("accepts concept with 2 quizzes (upper boundary)", () => {
    // VALID_V2 first concept already has 2 quizzes
    const result = courseStructureSchema.safeParse(VALID_V2);
    expect(result.success).toBe(true);
  });

  it("rejects concept with 3 quizzes", () => {
    const input = deepCopy(VALID_V2);
    input.concepts[0].quizzes.push({
      question: "Q3?",
      options: ["A", "B", "C", "D"],
      correct_option_index: 2,
      explanation: "C is correct",
      order_index: 3,
    });
    const result = courseStructureSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});
