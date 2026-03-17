import fs from "fs/promises";
import path from "path";
import { PrismaClient } from "../../generated/prisma/client.js";
import { createAIProvider } from "./ai/AIProviderFactory.js";
import { ImageGenerationService } from "./ImageGenerationService.js";
import { CourseRepository } from "../repositories/CourseRepository.js";
import { AppError } from "../utils/errors.js";
import { draftUploadDir } from "../utils/uploadPaths.js";
import { validateCourseOutput } from "../validation/courseValidation.js";
import { PdfProcessor } from "./PdfProcessor.js";
import {
  COURSE_STRUCTURE_SYSTEM_PROMPT,
  buildCourseExtractionUserMessage,
} from "./ai/prompts/courseStructurePrompt.js";
import { EmbeddingService } from "./EmbeddingService.js";

export class CourseService {
  constructor(
    private repo: CourseRepository,
    private prisma: PrismaClient,
    private embeddingService?: EmbeddingService,
  ) {}

  async uploadCourse(
    teacherId: number,
    title: string,
    sourceContent: string,
    sourceType: string,
    sourceFiles?: Record<string, unknown>,
  ) {
    const draft = await this.repo.create({ teacherId, title, sourceContent, sourceType, sourceFiles });
    return { draftId: draft.id, status: draft.status };
  }

  private async findDraftWithOwnership(draftId: number, teacherId: number) {
    const draft = await this.repo.findById(draftId);
    if (!draft) throw new AppError("Draft not found", 404);
    if (draft.teacher_id !== teacherId) throw new AppError("Forbidden", 403);
    return draft;
  }

  async generateStructure(draftId: number, teacherId: number) {
    const draft = await this.findDraftWithOwnership(draftId, teacherId);

    const provider = createAIProvider();
    let result: any;

    if (draft.source_type === "pdf" && provider.completeVisionJSON) {
      const uploadDir = draftUploadDir(draftId);
      let slidesBuffer: Buffer = Buffer.alloc(0);
      try {
        slidesBuffer = await fs.readFile(path.join(uploadDir, "slides.pdf"));
      } catch {
        // slides file may not exist (e.g., in test environments)
      }
      let quizzesBuffer: Buffer | undefined;
      try {
        quizzesBuffer = await fs.readFile(path.join(uploadDir, "quizzes.pdf"));
      } catch {
        // quizzes are optional
      }

      const processor = new PdfProcessor();
      let slidePages: Awaited<ReturnType<typeof processor.extractPages>> = [];
      try {
        slidePages = (await processor.extractPages(slidesBuffer, { scale: 0.75 })) ?? [];
        slidePages = slidePages.slice(0, 15);
      } catch {
        // empty buffer or unreadable PDF — proceed with no pages
      }
      let quizPages: Awaited<ReturnType<typeof processor.extractPages>> = [];
      if (quizzesBuffer) {
        try {
          quizPages = (await processor.extractPages(quizzesBuffer, { scale: 0.75 })) ?? [];
          quizPages = quizPages.slice(0, 5);
        } catch {
          // optional quiz PDF unreadable — proceed with no pages
        }
      }

      const userContent = buildCourseExtractionUserMessage(slidePages, quizPages);
      try {
        result = await provider.completeVisionJSON([
          { role: "system", content: COURSE_STRUCTURE_SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ]);
      } finally {
        await fs.rm(uploadDir, { recursive: true, force: true });
      }
    } else {
      result = await provider.generateStructure(draft.source_content);
    }

    if (!validateCourseOutput(result)) {
      throw new AppError("AI returned invalid course structure", 502);
    }

    await this.repo.updateGenerated(draftId, result);
    return { status: "REVIEW" };
  }

  async generateImages(draftId: number, teacherId: number) {
    const draft = await this.findDraftWithOwnership(draftId, teacherId);

    if (draft.status !== "REVIEW") {
      throw new AppError("Draft must be in REVIEW status to generate images", 400);
    }

    const courseJson = (draft.edited_json ?? draft.generated_json) as any;
    const provider = createAIProvider();

    const targets = this.buildImageTargets(courseJson);
    const imageService = new ImageGenerationService();
    const images = await imageService.generateAll(provider, draftId, targets);

    await this.repo.updateGeneratedImages(draftId, images);
    return { status: "IMAGES_READY", images };
  }

  async regenerateImage(
    draftId: number,
    teacherId: number,
    imageKey: string,
    customPrompt?: string,
  ) {
    const draft = await this.findDraftWithOwnership(draftId, teacherId);

    const courseJson = (draft.edited_json ?? draft.generated_json) as any;
    const currentImages = (draft.generated_images ?? {}) as Record<string, string>;
    const provider = createAIProvider();

    const prompt = customPrompt ?? this.resolvePromptForKey(imageKey, courseJson);
    const target = { key: imageKey, prompt };

    const imageService = new ImageGenerationService();
    const newUrl = await imageService.regenerateOne(provider, draftId, target);

    await this.repo.updateOneImage(draftId, imageKey, newUrl, currentImages);
    return { imageKey, url: newUrl };
  }

  async listDrafts(teacherId: number) {
    return this.repo.findByTeacherId(teacherId);
  }

  async editDraft(draftId: number, teacherId: number, editedJson: any) {
    await this.findDraftWithOwnership(draftId, teacherId);
    return this.repo.updateEditedJson(draftId, editedJson);
  }

  async publishDraft(draftId: number, teacherId: number) {
    const draft = await this.findDraftWithOwnership(draftId, teacherId);

    const allowedStatuses = ["REVIEW", "IMAGES_READY"];
    if (!allowedStatuses.includes(draft.status)) {
      throw new AppError("Draft must be in REVIEW or IMAGES_READY status", 400);
    }

    const fromImagesReady = draft.status === "IMAGES_READY";
    const generatedImages = (draft.generated_images ?? {}) as Record<string, string>;
    const courseJson = (draft.edited_json ?? draft.generated_json) as any;

    let moduleId: number;
    try {
      moduleId = await this.prisma.$transaction(async (tx) => {
        const module = await tx.module.create({
          data: {
            title: courseJson.title,
            description: "",
            order_index: 1,
            created_by: teacherId,
          },
        });

        await tx.theme.create({
          data: {
            module_id: module.id,
            title: courseJson.theme.title,
            context: courseJson.theme.context,
            media_url: generatedImages["theme"] ?? courseJson.theme.media_url ?? "",
            media_type: courseJson.theme.media_type ?? "none",
            question: courseJson.theme.question ?? "",
          },
        });

        for (let i = 0; i < courseJson.concepts.length; i++) {
          const concept = courseJson.concepts[i];
          if (!concept.definition) throw new Error("Missing required field: definition");
          if (!concept.why_it_works) throw new Error("Missing required field: why_it_works");

          const createdConcept = await tx.concept.create({
            data: {
              module_id: module.id,
              title: concept.title,
              definition: concept.definition,
              why_it_works: concept.why_it_works,
              order_index: concept.order_index,
            },
          });

          if (concept.tutorials?.[0]) {
            const tutorial = concept.tutorials[0];
            const goodMediaUrl = fromImagesReady
              ? (generatedImages[`concept-${i}-good`] ?? "")
              : (tutorial.media_url ?? "");
            const badMediaUrl = fromImagesReady
              ? (generatedImages[`concept-${i}-bad`] ?? "")
              : (tutorial.bad_media_url ?? "");

            await tx.tutorial.create({
              data: {
                concept_id: createdConcept.id,
                good_story: tutorial.good_story ?? tutorial.content ?? "",
                good_media_url: goodMediaUrl,
                bad_story: tutorial.bad_story ?? "",
                bad_media_url: badMediaUrl,
                order_index: tutorial.order_index,
              },
            });
          }

          for (const quiz of concept.quizzes ?? []) {
            if (!quiz.question) throw new Error("Missing required field: question");
            await tx.quiz.create({
              data: {
                concept_id: createdConcept.id,
                question: quiz.question,
                question_type: quiz.question_type ?? "single_choice",
                options: quiz.options ?? [],
                correct_option_index: [quiz.correct_option_index],
                explanation: quiz.explanation ?? "",
                order_index: quiz.order_index,
                media_url: "",
              },
            });
          }

          if (concept.summaries?.[0]) {
            const summary = concept.summaries[0];
            await tx.summary.create({
              data: {
                concept_id: createdConcept.id,
                summary_content: summary.content,
                next_chapter_intro: "",
                order_index: summary.order_index,
              },
            });
          }
        }

        return module.id;
      });
    } catch {
      throw new AppError("Failed to publish course: invalid structure", 400);
    }

    await this.repo.markPublished(draftId, moduleId);

    // Auto-embed the newly published module (silent fail — never rolls back a successful publish)
    try {
      if (this.embeddingService) {
        await this.embeddingService.embedModule(moduleId);
      }
    } catch (err) {
      console.warn(`Embedding failed for module ${moduleId}:`, err);
    }

    return { status: "PUBLISHED", moduleId, fromImagesReady };
  }

  async deleteDraft(draftId: number, teacherId: number) {
    const draft = await this.repo.findById(draftId);
    if (!draft) throw new AppError("Draft not found", 404);
    if (draft.teacher_id !== teacherId) throw new AppError("Forbidden", 403);
    await this.repo.delete(draftId);
  }

  private buildImageTargets(courseJson: any): Array<{ key: string; prompt: string }> {
    const targets: Array<{ key: string; prompt: string }> = [];

    if (courseJson?.theme?.media_prompt) {
      targets.push({ key: "theme", prompt: courseJson.theme.media_prompt });
    }

    for (let i = 0; i < (courseJson?.concepts?.length ?? 0); i++) {
      const tutorial = courseJson.concepts[i]?.tutorials?.[0];
      if (tutorial?.good_media_prompt) {
        targets.push({ key: `concept-${i}-good`, prompt: tutorial.good_media_prompt });
      }
      if (tutorial?.bad_media_prompt) {
        targets.push({ key: `concept-${i}-bad`, prompt: tutorial.bad_media_prompt });
      }
    }

    return targets;
  }

  private resolvePromptForKey(key: string, courseJson: any): string {
    if (key === "theme") return courseJson?.theme?.media_prompt ?? "";

    const match = key.match(/^concept-(\d+)-(good|bad)$/);
    if (match) {
      const idx = parseInt(match[1]!, 10);
      const type = match[2]!;
      const tutorial = courseJson?.concepts?.[idx]?.tutorials?.[0];
      return type === "good"
        ? (tutorial?.good_media_prompt ?? "")
        : (tutorial?.bad_media_prompt ?? "");
    }

    return "";
  }
}
