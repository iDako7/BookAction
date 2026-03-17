import OpenAI from "openai";
import type { AIMessage, AIProvider } from "./AIProvider.js";

const DEFAULT_MODEL = "openai/gpt-4o-mini";
const DEFAULT_VISION_MODEL = "google/gemini-flash-1.5";

const stripFences = (text: string) =>
  text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");

export class OpenRouterProvider implements AIProvider {
  private client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      apiKey: process.env.OPENROUTER_API_KEY ?? "",
      baseURL: "https://openrouter.ai/api/v1",
    });
  }

  async complete(messages: AIMessage[]): Promise<string> {
    const model = process.env.OPENROUTER_MODEL ?? DEFAULT_MODEL;
    const res = await this.client.chat.completions.create({
      model,
      messages: messages as any,
    });
    return res.choices[0]?.message?.content ?? "";
  }

  async completeJSON<T>(messages: AIMessage[]): Promise<T> {
    const text = await this.complete(messages);
    return JSON.parse(stripFences(text)) as T;
  }

  async generateStructure(content: string): Promise<any> {
    return this.completeJSON([
      { role: "system", content: "Structure the following course content as JSON." },
      { role: "user", content },
    ]);
  }

  async completeVisionJSON(messages: AIMessage[]): Promise<any> {
    const model = process.env.OPENROUTER_VISION_MODEL ?? DEFAULT_VISION_MODEL;
    const res = await this.client.chat.completions.create({
      model,
      messages: messages as any,
    });
    const raw = res.choices[0]?.message?.content ?? "{}";
    return JSON.parse(stripFences(raw));
  }

  async generateEmbedding(text: string): Promise<number[]> {
    const model = process.env.OPENROUTER_EMBEDDING_MODEL ?? "openai/text-embedding-3-small";
    const res = await this.client.embeddings.create({ model, input: text });
    const embedding = res.data[0]?.embedding;
    if (!embedding) throw new Error("No embedding returned from provider");
    return embedding;
  }

  async generateImage(options: { prompt: string }): Promise<{ base64: string; mimeType: string }> {
    const model = process.env.OPENROUTER_IMAGE_MODEL ?? DEFAULT_MODEL;
    const res = await this.client.chat.completions.create({
      model,
      messages: [{ role: "user", content: options.prompt }],
      modalities: ["image", "text"],
    } as any);

    // Gemini 2.5 Flash Image returns images in message.images[]
    const message = res.choices[0]?.message as any;
    const imageUrl = message?.images?.[0]?.image_url?.url as string | undefined;
    if (imageUrl) {
      const match = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
      const mimeType = match?.[1];
      const base64 = match?.[2];
      if (mimeType && base64) return { base64, mimeType };
    }

    // Fallback for other models that return raw base64 in content
    const base64 = message?.content ?? "";
    return { base64, mimeType: "image/png" };
  }
}
