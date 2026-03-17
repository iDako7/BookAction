import { pdf } from "pdf-to-img";

export interface PdfPage {
  pageNumber: number;
  base64: string;
  dataUrl: string;
}

export class PdfProcessor {
  async extractPages(
    buffer: Buffer,
    options?: { scale?: number },
  ): Promise<PdfPage[]> {
    const pages: PdfPage[] = [];
    let pageNumber = 1;

    const iterator = await pdf(new Uint8Array(buffer), options);
    for await (const pageBuffer of iterator) {
      const base64 = Buffer.from(pageBuffer).toString("base64");
      pages.push({
        pageNumber,
        base64,
        dataUrl: `data:image/png;base64,${base64}`,
      });
      pageNumber++;
    }

    return pages;
  }
}
