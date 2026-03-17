# Improved Course Generation Pipeline

## Context

The current Phase 4 course generation has several issues: vague AI prompt with no schema enforcement, missing ownership checks on generate/edit, no PDF support (content is PDFs), no image generation, and no OpenRouter integration. This plan redesigns the pipeline to support the teacher's actual workflow: upload PDF slides + sample quizzes → AI generates structured content with images via OpenRouter → teacher edits → publish.

---

## New Teacher Flow

```
1. Upload (slide PDF + quiz PDFs)
2. Generate structure (vision AI extracts content from PDF pages → validated JSON)
3. Generate images (AI creates illustrations for tutorials/theme)
4. Teacher edits text + can regenerate specific images
5. Teacher publishes → atomic DB write
```

Status lifecycle: `DRAFT → REVIEW → IMAGES_READY → PUBLISHED`

---

## Changes by Layer

### 1. Prisma Schema (`prisma/schema.prisma`)

Add to `Course_draft`:

- `source_files Json? @db.JsonB` — file metadata array `[{filename, size, type, field}]`
- `generated_images Json? @db.JsonB` — image URL map `{"theme": "/media/...", "concept-1-good": "/media/..."}`
- `source_content` becomes `String? @db.Text` (nullable, PDFs don't store raw text)
- Status expands: `DRAFT | REVIEW | IMAGES_READY | PUBLISHED`

### 2. AIProvider Interface (`src/services/ai/AIProvider.ts`)

Add multimodal message types and optional new methods:

```typescript
// AIMessage.content becomes string | AIContentPart[] (backward compatible)
// New optional methods (only OpenRouterProvider implements):
completeVision?(messages): Promise<string>
completeVisionJSON?<T>(messages): Promise<T>
generateImage?(options: ImageGenOptions): Promise<AIGeneratedImage>
```

Existing providers unchanged — optional methods (`?`) preserve backward compat.

### 3. New: OpenRouterProvider (`src/services/ai/OpenRouterProvider.ts`)

Uses the existing `openai` npm package with `baseURL: "https://openrouter.ai/api/v1"`. Model selection via env vars:

- `OPENROUTER_VISION_MODEL` — for PDF content extraction (default: `google/gemini-2.5-flash-preview`)
- `OPENROUTER_JSON_MODEL` — for text completion (default: `google/gemini-2.5-flash-preview`)
- `OPENROUTER_IMAGE_MODEL` — for image generation (default: configurable)

Factory gets a new `case "openrouter"` branch.

### 4. New: PDF Processor (`src/services/PdfProcessor.ts`)

Uses `pdf-to-img` (pure JS, no native deps). Converts PDF buffer → array of base64-encoded PNG page images for the vision model.

### 5. Course Structure Prompt (`src/services/ai/prompts/courseStructurePrompt.ts`)

Replaces the vague `"Structure the following course content as JSON."` with a detailed prompt that:

- Defines the exact JSON schema with field descriptions
- Includes `media_prompt` fields instead of `media_url` (AI writes image prompts, not URLs)
- Has rules: ≥2 quizzes per concept, exactly 4 options each, 0-based correct_option_index
- Instructs AI to use sample quizzes as style reference (not copy)
- Includes tutorial structure with good_story/bad_story + corresponding media_prompts

### 6. Zod Validation (`src/validation/courseValidation.ts`)

Validates AI output before storing. Catches schema mismatches at generation time (returns 502) rather than at publish time (crash).

### 7. Image Generation Service (`src/services/ImageGenerationService.ts`)

- Extracts `media_prompt` fields from course JSON → `ImageTarget[]`
- Calls `provider.generateImage()` for each target
- Stores images to `public/media/courses/<draftId>/`
- Returns URL map stored in `generated_images` field

### 8. CourseService Rewrite (`src/services/CourseService.ts`)

Key changes:

- **Ownership helper**: `findDraftWithOwnership(draftId, teacherId)` used by ALL methods
- **uploadCourse**: Accepts multi-file data, stores PDFs to `tmp/uploads/<draftId>/`
- **generateStructure**: PDF path uses vision model; text path uses completeJSON (backward compat). Both validate with Zod
- **New: generateImages**: Extracts media_prompts → generates images → stores URLs
- **New: regenerateImage**: Regenerates a single image by key, optionally with custom prompt
- **publishDraft**: Maps `generated_images` URLs into Tutorial/Theme records

### 9. Controller & Routes

- Upload: `multer.fields([{name:"slides",maxCount:1},{name:"quizzes",maxCount:5}])`
- Two new endpoints: `POST /:draftId/generate-images`, `POST /:draftId/regenerate-image`

### 10. Ownership Fix

Add `draft.teacher_id !== teacherId → 403` to `generateStructure()` and `editDraft()`. Currently only `deleteDraft()` checks this.

---

## New Files

| File                                               | Purpose                                    |
| -------------------------------------------------- | ------------------------------------------ |
| `src/services/ai/OpenRouterProvider.ts`            | OpenRouter provider (vision + image gen)   |
| `src/services/PdfProcessor.ts`                     | PDF → page images                          |
| `src/services/ImageGenerationService.ts`           | Image gen orchestration + file storage     |
| `src/services/ai/prompts/courseStructurePrompt.ts` | Detailed system prompt + message builder   |
| `src/validation/courseValidation.ts`               | Zod schemas for AI output                  |
| `__tests__/integration/courseV2.test.ts`           | New integration tests (FR-4.13 to FR-4.24) |

## Modified Files

| File                                   | Change                                                      |
| -------------------------------------- | ----------------------------------------------------------- |
| `prisma/schema.prisma`                 | Add source_files, generated_images, nullable source_content |
| `src/services/ai/AIProvider.ts`        | Add multimodal types, optional vision/image methods         |
| `src/services/ai/AIProviderFactory.ts` | Add openrouter case, update mocks                           |
| `src/services/CourseService.ts`        | Full rewrite with new pipeline                              |
| `src/controller/CourseController.ts`   | Multi-file upload, new endpoint handlers                    |
| `src/routes/course.routes.ts`          | multer.fields, 2 new routes                                 |
| `src/repositories/CourseRepository.ts` | Add updateImages, update create signature                   |
| `src/app.ts`                           | Inject new services                                         |
| `package.json`                         | Add pdf-to-img, zod dependencies                            |

## Config (env vars)

```
AI_PROVIDER=openrouter
OPENROUTER_API_KEY=sk-or-v1-...
OPENROUTER_VISION_MODEL=google/gemini-2.5-flash-preview
OPENROUTER_JSON_MODEL=google/gemini-2.5-flash-preview
OPENROUTER_IMAGE_MODEL=<configurable>
```

---

---

## Phased Implementation Plan

### Phase A — Foundation (no AI calls needed)

**A1. Prisma migration**

```prisma
model Course_draft {
  ...
  source_content      String?  @db.Text          // nullable now (PDFs don't store raw text)
  source_files        Json?    @db.JsonB          // [{filename, size, type, field}]
  generated_images    Json?    @db.JsonB          // {"theme": "/media/...", ...}
  ...
}
```

Run: `npx prisma migrate dev --name add_pdf_and_images_to_course_draft`

**A2. Install dependencies**

```bash
npm install pdf-to-img zod
```

**A3. Zod validation schemas** → `src/validation/courseValidation.ts`

Key schemas:

- `courseStructureSchema` — validates AI output (title, theme with media_prompt, concepts with tutorials/quizzes/summaries)
- `quizSchema` — 4 options exactly, correct_option_index 0-3
- `tutorialSchema` — good_story + good_media_prompt, bad_story + bad_media_prompt
- `regenerateImageBodySchema` — validates regenerate-image request body
- Export `CourseStructure` type inferred from Zod

**A4. PDF Processor** → `src/services/PdfProcessor.ts`

```typescript
class PdfProcessor {
  async pdfToImages(buffer: Buffer, scale = 2): Promise<PdfPage[]>;
  // Returns: [{pageNumber, base64, dataUrl: "data:image/png;base64,..."}]
}
```

Uses `pdf-to-img` (pure JS, no native deps).

**A5. Image Generation Service** → `src/services/ImageGenerationService.ts`

```typescript
class ImageGenerationService {
  async generateAll(
    provider,
    draftId,
    targets: ImageTarget[],
  ): Promise<Record<string, string>>;
  async regenerateOne(provider, draftId, target: ImageTarget): Promise<string>;
  // Stores to public/media/courses/<draftId>/<key>.png
  // Returns URL map: {"theme": "/media/courses/1/theme.png", ...}
}
```

**A6. Ownership fix** (quick win)

In `CourseService.ts`, add private helper:

```typescript
private async findDraftWithOwnership(draftId: number, teacherId: number) {
  const draft = await this.repo.findById(draftId);
  if (!draft) throw new AppError("Draft not found", 404);
  if (draft.teacher_id !== teacherId) throw new AppError("Forbidden", 403);
  return draft;
}
```

Replace all `this.repo.findById()` + missing check calls in `generateStructure`, `editDraft`, `publishDraft`.

---

### Phase B — AI Layer

**B1. AIProvider interface expansion** → `src/services/ai/AIProvider.ts`

Add multimodal content types:

```typescript
export type AIContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string | AIContentPart[]; // string for backward compat
}

export interface ImageGenOptions {
  prompt: string;
  aspectRatio?: string;
}

export interface AIGeneratedImage {
  base64: string;
  mimeType: string;
}

export interface AIProvider {
  complete(messages: AIMessage[]): Promise<string>;
  completeJSON<T>(messages: AIMessage[]): Promise<T>;
  generateStructure(content: string): Promise<any>; // deprecated, kept for compat
  // New optional methods:
  completeVision?(messages: AIMessage[]): Promise<string>;
  completeVisionJSON?<T>(messages: AIMessage[]): Promise<T>;
  generateImage?(options: ImageGenOptions): Promise<AIGeneratedImage>;
}
```

**B2. OpenRouterProvider** → `src/services/ai/OpenRouterProvider.ts`

Uses existing `openai` npm package with custom baseURL:

```typescript
class OpenRouterProvider implements AIProvider {
  constructor() {
    this.client = new OpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: process.env.OPENROUTER_API_KEY,
    });
    this.visionModel =
      process.env.OPENROUTER_VISION_MODEL ?? "google/gemini-2.5-flash-preview";
    this.jsonModel =
      process.env.OPENROUTER_JSON_MODEL ?? "google/gemini-2.5-flash-preview";
    this.imageModel =
      process.env.OPENROUTER_IMAGE_MODEL ??
      "google/gemini-2.5-flash-image-preview";
  }
  // Implements all methods including completeVision, completeVisionJSON, generateImage
}
```

**B3. Factory update** → `src/services/ai/AIProviderFactory.ts`

- Add `case "openrouter": return new OpenRouterProvider()`
- Update MockProvider to include `completeVisionJSON` and `generateImage` methods

**B4. Course structure prompt** → `src/services/ai/prompts/courseStructurePrompt.ts`

System prompt includes:

- Role: "educational content structuring AI for BC PHE curriculum"
- Exact JSON schema with every field described
- `media_prompt` fields (AI writes image descriptions, not URLs)
- Rules: ≥2 quizzes per concept, exactly 4 options, 0-based index
- Quiz style reference instruction for sample quizzes
- Tutorial good_story/bad_story structure

User message builder:

```typescript
function buildCourseExtractionUserMessage(
  slidePages: PdfPage[],
  quizPages: Array<PdfPage & { filename: string }>,
): AIContentPart[];
// Interleaves text labels ("--- Slide page 1 ---") with image_url parts
```

---

### Phase C — Pipeline Integration

**C1. CourseRepository updates** → `src/repositories/CourseRepository.ts`

- `create()` — add `sourceFiles` parameter
- New `updateImages(id, imageMap)` — sets generated_images + status=IMAGES_READY

**C2. CourseService rewrite** → `src/services/CourseService.ts`

Full new flow:

```
uploadCourse(teacherId, title, sourceContent?, sourceType, sourceFiles, slidesBuffer, quizBuffers)
  → stores PDFs to tmp/uploads/<draftId>/
  → returns {draftId, status: "DRAFT"}

generateStructure(draftId, teacherId)  // NOW WITH OWNERSHIP CHECK
  → if PDF: pdfToImages → vision model → Zod validate → store generated_json
  → if text: completeJSON → Zod validate → store generated_json
  → cleanup tmp files
  → returns {status: "REVIEW", generated_json}

editDraft(draftId, teacherId, editedJson)  // NOW WITH OWNERSHIP CHECK
  → stores edited_json

generateImages(draftId, teacherId)  // NEW
  → extracts media_prompt fields from course JSON
  → calls provider.generateImage() for each target
  → stores image URLs in generated_images
  → returns {status: "IMAGES_READY", images}

regenerateImage(draftId, teacherId, imageKey, customPrompt?)  // NEW
  → regenerates single image, updates generated_images map

publishDraft(draftId, teacherId)
  → allows status REVIEW or IMAGES_READY
  → maps generated_images URLs into Tutorial/Theme records
  → atomic Prisma transaction

deleteDraft(draftId, teacherId)
  → also cleans up generated images from public/media/courses/<draftId>/
```

**C3. Controller + Routes**

Controller changes:

- `upload()` — handle `multer.fields([{name:"slides"},{name:"quizzes"}])`, extract buffers
- New `generateImages()` handler
- New `regenerateImage()` handler

Route changes:

```
POST   /api/courses/upload                    (multer.fields)
GET    /api/courses/drafts
POST   /api/courses/:draftId/generate
PUT    /api/courses/:draftId
POST   /api/courses/:draftId/generate-images  (NEW)
POST   /api/courses/:draftId/regenerate-image (NEW)
POST   /api/courses/:draftId/publish
DELETE /api/courses/:draftId
```

---

### Phase D — Tests

New test file: `__tests__/integration/courseV2.test.ts`

| Test ID | Description                                                      |
| ------- | ---------------------------------------------------------------- |
| FR-4.13 | PDF multi-file upload (slides + quizzes) → 201, sourceType "pdf" |
| FR-4.14 | Upload without slides file → 400                                 |
| FR-4.15 | Generate structure from PDF (mock vision) → REVIEW status        |
| FR-4.16 | Invalid AI output → 502 (Zod rejects)                            |
| FR-4.17 | Ownership check on generate → 403                                |
| FR-4.18 | Ownership check on edit → 403                                    |
| FR-4.19 | Generate images → IMAGES_READY status                            |
| FR-4.20 | Generate images on non-REVIEW draft → 400                        |
| FR-4.21 | Regenerate single image by key                                   |
| FR-4.22 | Regenerate with custom prompt                                    |
| FR-4.23 | Publish from IMAGES_READY → module created with image URLs       |
| FR-4.24 | Backward compat: .md upload still works                          |

Mocks: `PdfProcessor` and `AIProviderFactory` mocked via `jest.unstable_mockModule`.

---

## Config (env vars)

```
AI_PROVIDER=openrouter
OPENROUTER_API_KEY=sk-or-v1-...
OPENROUTER_VISION_MODEL=google/gemini-2.5-flash-preview
OPENROUTER_JSON_MODEL=google/gemini-2.5-flash-preview
OPENROUTER_IMAGE_MODEL=<configurable — swap freely>
```

---

---

## TDD Execution Plan

Each step follows: `/project:write-tests <feature>` → `/project:implement <feature>`

### Step 0 — Pre-TDD Setup (no tests needed)

- A1: Prisma migration (schema changes)
- A2: Install dependencies (`pdf-to-img`, `zod`)

### Step 1 — Ownership fix + Zod validation

`/project:write-tests ownership-and-validation`

- FR-4.17: Ownership check on generate → 403
- FR-4.18: Ownership check on edit → 403
- FR-4.16: Invalid AI output → 502 (Zod rejects)
- Zod schema unit tests

`/project:implement ownership-and-validation`

- A3: `src/validation/courseValidation.ts` (Zod schemas)
- A6: Ownership helper in `CourseService.ts`

### Step 2 — PDF upload (multi-file)

`/project:write-tests pdf-multi-file-upload`

- FR-4.13: PDF multi-file upload (slides + quizzes) → 201
- FR-4.14: Upload without slides file → 400
- FR-4.24: Backward compat: .md upload still works

`/project:implement pdf-multi-file-upload`

- Controller: `multer.fields`, PDF handling
- Routes: updated upload middleware
- Repository: `sourceFiles` parameter
- Prisma schema already done in Step 0

### Step 3 — AI layer (OpenRouter + vision + prompt)

`/project:write-tests ai-layer-openrouter`

- FR-4.15: Generate structure from PDF (mock vision) → REVIEW status
- Tests for OpenRouterProvider (mocked HTTP)
- Tests for PdfProcessor (mocked pdf-to-img)

`/project:implement ai-layer-openrouter`

- B1: AIProvider interface expansion
- B2: OpenRouterProvider
- B3: Factory update
- B4: Course structure prompt
- A4: PdfProcessor

### Step 4 — Image generation pipeline

`/project:write-tests image-generation`

- FR-4.19: Generate images → IMAGES_READY status
- FR-4.20: Generate images on non-REVIEW draft → 400
- FR-4.21: Regenerate single image by key
- FR-4.22: Regenerate with custom prompt

`/project:implement image-generation`

- A5: ImageGenerationService
- CourseService: generateImages + regenerateImage methods
- Controller + Routes: new endpoints

### Step 5 — Publish with images

`/project:write-tests publish-with-images`

- FR-4.23: Publish from IMAGES_READY → module created with image URLs

`/project:implement publish-with-images`

- CourseService.publishDraft: accept IMAGES_READY status, map image URLs

### After each step: `npm test` to verify all previous tests still pass.

---

## Verification

1. `npx prisma migrate dev` — migration applies cleanly
2. `npm test` — all existing FR-4.1 to FR-4.12 tests still pass
3. New FR-4.13 to FR-4.24 tests pass
4. `npx tsc --noEmit` — no type errors
5. Manual test: upload PDFs from `course content/` → generate → review JSON → generate images → publish → verify in overview
