export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string | AIContentPart[];
}

export interface AIContentPart {
  type: "text" | "image_url";
  text?: string;
  image_url?: { url: string };
}

export interface AIProvider {
  complete(messages: AIMessage[]): Promise<string>;
  completeJSON<T>(messages: AIMessage[]): Promise<T>;
  generateStructure(content: string): Promise<any>;
  completeVisionJSON?(messages: AIMessage[]): Promise<any>;
  generateImage?(options: { prompt: string }): Promise<{ base64: string; mimeType: string }>;
  generateEmbedding?(text: string): Promise<number[]>;
}
