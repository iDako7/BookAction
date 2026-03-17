import path from "path";

export const draftUploadDir = (draftId: number): string =>
  path.join(process.cwd(), "tmp", "uploads", String(draftId));
