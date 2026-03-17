import { fileURLToPath } from "url";
import { prisma as sharedPrisma } from "../src/lib/prisma.js";
import { PrismaClient } from "../generated/prisma/client.js";
import { EmbeddingRepository } from "../src/repositories/EmbeddingRepository.js";
import { ConceptRepository } from "../src/repositories/ConceptRepository.js";
import { EmbeddingService } from "../src/services/EmbeddingService.js";

export interface BackfillOptions {
  moduleId?: number;
  all?: boolean;
}

export async function runBackfill(options: BackfillOptions, injectedPrisma?: PrismaClient): Promise<void> {
  const prisma = injectedPrisma ?? sharedPrisma;
  const embeddingRepo = new EmbeddingRepository(prisma);
  const conceptRepo = new ConceptRepository(prisma);
  const service = new EmbeddingService(embeddingRepo, conceptRepo, prisma);

  try {
    if (options.all) {
      const modules = await prisma.module.findMany({
        where: { is_published: true },
        select: { id: true, title: true },
      });
      console.log(`Found ${modules.length} published modules to process`);
      for (const mod of modules) {
        console.log(`Processing module ${mod.id}: ${mod.title}`);
        try {
          await service.embedModule(mod.id);
          console.log(`  ✓ Module ${mod.id} complete`);
        } catch (err) {
          console.warn(`  ✗ Module ${mod.id} failed:`, (err as Error).message);
        }
      }
    } else if (options.moduleId) {
      console.log(`Processing module ${options.moduleId}`);
      try {
        await service.embedModule(options.moduleId);
        console.log(`  ✓ Module ${options.moduleId} complete`);
      } catch (err) {
        console.warn(`  ✗ Module ${options.moduleId} failed:`, (err as Error).message);
      }
    } else {
      console.log("No --moduleId or --all flag provided. Nothing to do.");
    }
  } finally {
    if (!injectedPrisma) {
      await prisma.$disconnect();
    }
  }
}

// CLI entry point
const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const args = process.argv.slice(2);
  const moduleIdIndex = args.indexOf("--moduleId");
  const allFlag = args.includes("--all");

  const options: BackfillOptions = {};
  if (moduleIdIndex !== -1 && args[moduleIdIndex + 1]) {
    options.moduleId = parseInt(args[moduleIdIndex + 1], 10);
  }
  if (allFlag) {
    options.all = true;
  }

  runBackfill(options)
    .then(() => {
      console.log("Backfill complete");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Backfill failed:", err);
      process.exit(1);
    });
}
