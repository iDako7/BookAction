import Anthropic from "@anthropic-ai/sdk";
import type { AIMessage, AIProvider } from "./AIProvider.js";

export class AnthropicProvider implements AIProvider {
  private client: Anthropic;

  constructor() {
    this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }

  async complete(messages: AIMessage[]): Promise<string> {
    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const systemContent = typeof systemMessage?.content === "string"
      ? systemMessage.content
      : undefined;

    const response = await this.client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      system: systemContent,
      messages: userMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: typeof m.content === "string"
          ? m.content
          : m.content.map((p) => ({ type: "text" as const, text: p.text ?? "" })),
      })),
    });

    const block = response.content[0];
    return block?.type === "text" ? block.text : "";
  }

  async completeJSON<T>(messages: AIMessage[]): Promise<T> {
    const text = await this.complete(messages);
    return JSON.parse(text) as T;
  }

  async generateStructure(content: string): Promise<any> {
    return this.completeJSON([
      { role: "system", content: "Structure the following course content as JSON." },
      { role: "user", content },
    ]);
  }
}
