import { PrismaClient } from "../../generated/prisma/client.js";

export class CourseRepository {
  constructor(private prisma: PrismaClient) {}

  async create(data: {
    teacherId: number;
    title: string;
    sourceContent: string;
    sourceType: string;
    sourceFiles?: Record<string, any>;
  }) {
    return this.prisma.course_draft.create({
      data: {
        teacher_id: data.teacherId,
        title: data.title,
        source_content: data.sourceContent,
        source_type: data.sourceType,
        ...(data.sourceFiles ? { source_files: data.sourceFiles } : {}),
      },
    });
  }

  async findById(id: number) {
    return this.prisma.course_draft.findUnique({ where: { id } });
  }

  async findByTeacherId(teacherId: number) {
    return this.prisma.course_draft.findMany({ where: { teacher_id: teacherId } });
  }

  async updateGenerated(id: number, generatedJson: any) {
    return this.prisma.course_draft.update({
      where: { id },
      data: { generated_json: generatedJson, status: "REVIEW" },
    });
  }

  async updateEditedJson(id: number, editedJson: any) {
    return this.prisma.course_draft.update({
      where: { id },
      data: { edited_json: editedJson },
    });
  }

  async updateGeneratedImages(id: number, images: Record<string, string>) {
    return this.prisma.course_draft.update({
      where: { id },
      data: { generated_images: images, status: "IMAGES_READY" },
    });
  }

  async updateOneImage(id: number, key: string, url: string, currentImages: Record<string, string>) {
    const updated = { ...currentImages, [key]: url };
    return this.prisma.course_draft.update({
      where: { id },
      data: { generated_images: updated },
    });
  }

  async markPublished(id: number, moduleId: number) {
    return this.prisma.course_draft.update({
      where: { id },
      data: { status: "PUBLISHED", published_module_id: moduleId },
    });
  }

  async delete(id: number) {
    await this.prisma.course_draft.delete({ where: { id } });
  }
}
