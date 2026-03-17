import { Router } from "express";
import multer from "multer";
import { CourseController } from "../controller/CourseController.js";
import { authMiddleware, requireRole } from "../middleware/authMiddleware.js";

const upload = multer({ storage: multer.memoryStorage() });

const uploadFields = upload.fields([
  { name: "file", maxCount: 1 },
  { name: "slides", maxCount: 1 },
  { name: "quizzes", maxCount: 1 },
]);

export function createCourseRoutes(controller: CourseController) {
  const router = Router();

  router.use(authMiddleware);
  router.use(requireRole("TEACHER", "ADMIN"));

  // Static routes BEFORE parameterized to avoid collision
  router.post("/upload", uploadFields, (req, res, next) =>
    controller.upload(req, res).catch(next),
  );
  router.get("/drafts", (req, res, next) =>
    controller.listDrafts(req, res).catch(next),
  );
  router.post("/:draftId/generate", (req, res, next) =>
    controller.generate(req, res).catch(next),
  );
  router.post("/:draftId/generate-images", (req, res, next) =>
    controller.generateImages(req, res).catch(next),
  );
  router.post("/:draftId/regenerate-image", (req, res, next) =>
    controller.regenerateImage(req, res).catch(next),
  );
  router.put("/:draftId", (req, res, next) =>
    controller.editDraft(req, res).catch(next),
  );
  router.post("/:draftId/publish", (req, res, next) =>
    controller.publishDraft(req, res).catch(next),
  );
  router.delete("/:draftId", (req, res, next) =>
    controller.deleteDraft(req, res).catch(next),
  );

  return router;
}
