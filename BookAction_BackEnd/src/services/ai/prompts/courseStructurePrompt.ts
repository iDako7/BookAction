import type { PdfPage } from "../../PdfProcessor.js";
import type { AIContentPart } from "../AIProvider.js";

export const COURSE_STRUCTURE_SYSTEM_PROMPT: string = `You are an AI assistant helping teachers create British Columbia Physical and Health Education (PHE) curriculum materials.

TARGET AUDIENCE: Grades 5–12 students (ages 10–17). All generated content MUST be age-appropriate:
- Stories (good_story, bad_story) must feature school-age characters in relatable settings such as school, sports, friendships, or family.
- Do NOT include references to alcohol, drugs, violence, romantic/sexual content, or workplace scenarios.
- Use clear, conversational language — avoid jargon and overly academic phrasing.
- Quiz questions and explanations must be written at a reading level appropriate for ages 10–17.
- Image prompts (media_prompt, good_media_prompt, bad_media_prompt) must describe age-appropriate scenes with young school-age characters in everyday settings. Focus on the scene content (characters, actions, setting) — do not include art style instructions. For tutorial pairs, good_media_prompt and bad_media_prompt should depict contrasting scenarios side by side in a two-panel layout.

Extract the course structure from the provided PDF pages and output ONLY a valid JSON object (no markdown fences, no explanation) matching exactly this schema:

{
  "title": "string — course title",
  "theme": {
    "title": "string — theme title",
    "context": "string — theme description/context",
    "media_prompt": "string — descriptive image prompt (NOT a URL)"
  },
  "concepts": [
    {
      "title": "string",
      "definition": "string — what this concept means",
      "why_it_works": "string — why this concept is important",
      "order_index": 0,
      "tutorials": [
        {
          "good_story": "string — positive scenario story",
          "good_media_prompt": "string — image description for good scenario",
          "bad_story": "string — negative scenario story",
          "bad_media_prompt": "string — image description for bad scenario",
          "order_index": 0
        }
      ],
      "quizzes": [
        {
          "question": "string",
          "options": ["string", "string", "string", "string"],
          "correct_option_index": 0,
          "explanation": "string",
          "order_index": 0
        }
      ],
      "summaries": [
        {
          "content": "string",
          "order_index": 0
        }
      ]
    }
  ]
}

Rules:
- Extract 3–5 distinct concepts from the material. Each major topic or skill should be its own concept. Minimum 2, maximum 5.
- Each concept MUST have exactly 1 tutorial, 1 or 2 quizzes, and exactly 1 summary
- Each quiz MUST have exactly 4 options (array of 4 strings)
- correct_option_index must be 0, 1, 2, or 3
- media_prompt fields must be descriptive image descriptions, NOT URLs
- Output ONLY the JSON object — no markdown, no explanation

Example (abbreviated — real output must include all fields for every concept):
{
  "title": "Unit 6 - Relationships",
  "theme": { "title": "Healthy Connections", "context": "...", "media_prompt": "..." },
  "concepts": [
    { "title": "Communication Skills", "definition": "...", "why_it_works": "...", "order_index": 1, "tutorials": [...], "quizzes": [{ ... }], "summaries": [{ ... }] },
    { "title": "Setting Boundaries", "definition": "...", "why_it_works": "...", "order_index": 2, "tutorials": [...], "quizzes": [{ ... }], "summaries": [{ ... }] },
    { "title": "Conflict Resolution", "definition": "...", "why_it_works": "...", "order_index": 3, "tutorials": [...], "quizzes": [{ ... }, { ... }], "summaries": [{ ... }] }
  ]
}`;

export function buildCourseExtractionUserMessage(
  slidePages: PdfPage[],
  quizPages: PdfPage[],
): AIContentPart[] {
  const parts: AIContentPart[] = [];
  for (const page of slidePages) {
    parts.push({ type: "text", text: `--- Slide page ${page.pageNumber} ---` });
    parts.push({ type: "image_url", image_url: { url: page.dataUrl } });
  }
  for (const page of quizPages) {
    parts.push({ type: "text", text: `--- Quiz page ${page.pageNumber} ---` });
    parts.push({ type: "image_url", image_url: { url: page.dataUrl } });
  }
  if (parts.length === 0) {
    parts.push({ type: "text", text: "No PDF pages were extracted." });
  }
  return parts;
}
