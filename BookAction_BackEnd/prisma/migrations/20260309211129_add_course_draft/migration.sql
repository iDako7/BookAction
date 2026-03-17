-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- DropIndex
DROP INDEX "Tutorial_concept_id_key";

-- CreateTable
CREATE TABLE "concept_embeddings" (
    "id" SERIAL NOT NULL,
    "concept_id" INTEGER NOT NULL,
    "chunk_type" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "embedding" vector(1536),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "concept_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Course_draft" (
    "id" SERIAL NOT NULL,
    "teacher_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "source_content" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_files" JSONB,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "generated_json" JSONB,
    "edited_json" JSONB,
    "generated_images" JSONB,
    "published_module_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Course_draft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "concept_embeddings_concept_id_idx" ON "concept_embeddings"("concept_id");

-- CreateIndex
CREATE UNIQUE INDEX "concept_embeddings_concept_id_chunk_type_key" ON "concept_embeddings"("concept_id", "chunk_type");

-- CreateIndex
CREATE INDEX "Course_draft_teacher_id_idx" ON "Course_draft"("teacher_id");

-- AddForeignKey
ALTER TABLE "concept_embeddings" ADD CONSTRAINT "concept_embeddings_concept_id_fkey" FOREIGN KEY ("concept_id") REFERENCES "Concept"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course_draft" ADD CONSTRAINT "Course_draft_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
