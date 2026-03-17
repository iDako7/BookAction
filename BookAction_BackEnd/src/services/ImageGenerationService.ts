import * as fs from "fs/promises";
import * as path from "path";
import type { AIProvider } from "./ai/AIProvider.js";

const MEDIA_BASE = "./public/media/courses";

const IMAGE_STYLE_PREFIX = `Children's educational storybook illustration style: soft rounded cartoon characters, diverse young school-age children, pastel color palette (light blues, yellows, pinks), clean black outlines, simple flat backgrounds, digital flat illustration. `;

export class ImageGenerationService {
  async generateAll(
    provider: AIProvider,
    draftId: number,
    targets: Array<{ key: string; prompt: string }>,
  ): Promise<Record<string, string>> {
    const results: Record<string, string> = {};

    for (const target of targets) {
      if (!provider.generateImage) continue;
      const url = await this.saveImage(provider, draftId, target.key, target.prompt);
      results[target.key] = url;
    }

    return results;
  }

  async regenerateOne(
    provider: AIProvider,
    draftId: number,
    target: { key: string; prompt: string },
  ): Promise<string> {
    if (!provider.generateImage) {
      throw new Error("AI provider does not support image generation");
    }
    return this.saveImage(provider, draftId, target.key, target.prompt);
  }

  private async saveImage(
    provider: AIProvider,
    draftId: number,
    key: string,
    prompt: string,
  ): Promise<string> {
    const styledPrompt = IMAGE_STYLE_PREFIX + prompt;
    const { base64, mimeType } = await provider.generateImage!({ prompt: styledPrompt });
    const ext = mimeType.split("/")[1] ?? "png";
    const dir = path.join(MEDIA_BASE, String(draftId));
    await fs.mkdir(dir, { recursive: true });
    const filename = `${key}.${ext}`;
    const filepath = path.join(dir, filename);
    await fs.writeFile(filepath, Buffer.from(base64, "base64"));
    return `/media/courses/${draftId}/${filename}`;
  }
}
