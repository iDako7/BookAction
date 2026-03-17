import { Request, Response } from "express";
import fs from "fs/promises";
import path from "path";
import mammoth from "mammoth";
import { CourseService } from "../services/CourseService.js";
import { AppError } from "../utils/errors.js";
import { draftUploadDir } from "../utils/uploadPaths.js";

export class CourseController {
  constructor(private service: CourseService) {}

  async upload(req: Request, res: Response) {
    const teacherId = req.user!.userId as number;
    const title = req.body.title as string;
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const singleFile = files?.["file"]?.[0] ?? req.file;

    // PDF multi-file upload (slides + quizzes)
    if (files?.slides && files.slides[0]) {
      const slidesFile = files.slides[0];
      const quizzesFile = files.quizzes?.[0];

      const sourceFiles: Record<string, unknown> = {
        slides: { name: slidesFile.originalname, size: slidesFile.size },
        ...(quizzesFile
          ? { quizzes: { name: quizzesFile.originalname, size: quizzesFile.size } }
          : {}),
      };

      const result = await this.service.uploadCourse(
        teacherId,
        title,
        "",
        "pdf",
        sourceFiles,
      );

      const uploadDir = draftUploadDir(result.draftId);
      try {
        await fs.mkdir(uploadDir, { recursive: true });
        await fs.writeFile(path.join(uploadDir, "slides.pdf"), slidesFile.buffer);
        if (quizzesFile) {
          await fs.writeFile(path.join(uploadDir, "quizzes.pdf"), quizzesFile.buffer);
        }
      } catch {
        await this.service.deleteDraft(result.draftId, teacherId).catch(() => {});
        throw new AppError("Failed to save uploaded files", 500);
      }

      return res.status(201).json(result);
    }

    // Single file upload (pdf / markdown / docx)
    if (!singleFile) {
      throw new AppError("No file uploaded. Attach a 'slides' PDF or a 'file' markdown/docx.", 400);
    }

    // PDF uploaded via the generic 'file' field (not the multi-file 'slides' field)
    const isPdf = singleFile.mimetype === "application/pdf" ||
                  singleFile.originalname?.endsWith(".pdf");
    if (isPdf) {
      const result = await this.service.uploadCourse(
        teacherId, title, "", "pdf",
        { slides: { name: singleFile.originalname, size: singleFile.size } }
      );
      const uploadDir = draftUploadDir(result.draftId);
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, "slides.pdf"), singleFile.buffer);
      return res.status(201).json(result);
    }

    const isDocx =
      singleFile.mimetype ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      singleFile.originalname?.endsWith(".docx");

    let sourceContent: string;
    let sourceType: string;

    if (isDocx) {
      sourceType = "docx";
      try {
        const result = await mammoth.extractRawText({ buffer: singleFile.buffer });
        sourceContent = result.value;
      } catch {
        sourceContent = "";
      }
    } else {
      sourceType = "markdown";
      sourceContent = singleFile.buffer.toString("utf-8");
    }

    const result = await this.service.uploadCourse(teacherId, title, sourceContent, sourceType);
    return res.status(201).json(result);
  }

  async generate(req: Request, res: Response) {
    const teacherId = req.user!.userId as number;
    const draftId = parseInt(req.params.draftId!, 10);
    const result = await this.service.generateStructure(draftId, teacherId);
    res.json(result);
  }

  async generateImages(req: Request, res: Response) {
    const teacherId = req.user!.userId as number;
    const draftId = parseInt(req.params.draftId!, 10);
    const result = await this.service.generateImages(draftId, teacherId);
    res.json(result);
  }

  async regenerateImage(req: Request, res: Response) {
    const teacherId = req.user!.userId as number;
    const draftId = parseInt(req.params.draftId!, 10);
    const { imageKey, customPrompt } = req.body;
    const result = await this.service.regenerateImage(draftId, teacherId, imageKey, customPrompt);
    res.json(result);
  }

  async listDrafts(req: Request, res: Response) {
    const teacherId = req.user!.userId as number;
    const drafts = await this.service.listDrafts(teacherId);
    res.json({ data: drafts });
  }

  async editDraft(req: Request, res: Response) {
    const teacherId = req.user!.userId as number;
    const draftId = parseInt(req.params.draftId!, 10);
    const editedJson = req.body.edited_json;
    await this.service.editDraft(draftId, teacherId, editedJson);
    res.json({ success: true });
  }

  async publishDraft(req: Request, res: Response) {
    const teacherId = req.user!.userId as number;
    const draftId = parseInt(req.params.draftId!, 10);
    const result = await this.service.publishDraft(draftId, teacherId);
    res.status(result.fromImagesReady ? 201 : 200).json({ status: result.status, moduleId: result.moduleId });
  }

  async deleteDraft(req: Request, res: Response) {
    const teacherId = req.user!.userId as number;
    const draftId = parseInt(req.params.draftId!, 10);
    await this.service.deleteDraft(draftId, teacherId);
    res.json({ success: true });
  }
}
