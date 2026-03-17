/**
 * Unit tests for PdfProcessor.
 *
 * Tests PDF-to-image conversion for vision model input.
 * Mocks the `pdf-to-img` npm package.
 *
 * All tests are RED until src/services/PdfProcessor.ts is created.
 */
import { jest } from "@jest/globals";

const mockPdfPageIterator = jest.fn();

jest.unstable_mockModule("pdf-to-img", () => ({
  pdf: mockPdfPageIterator,
}));

// Dynamic import AFTER mock registration (ESM requirement)
const { PdfProcessor } = await import("../../src/services/PdfProcessor.js");

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Build a fake async iterable that yields Uint8Array buffers (one per page).
 */
function makeFakePageIterator(pageCount: number): AsyncIterable<Uint8Array> {
  const pages: Uint8Array[] = Array.from({ length: pageCount }, (_, i) => {
    // Each page is a small unique buffer pretending to be a PNG
    const buf = Buffer.alloc(8);
    buf.writeUInt8(i + 1, 0);
    return buf;
  });

  return {
    [Symbol.asyncIterator]() {
      let index = 0;
      return {
        async next() {
          if (index < pages.length) {
            return { value: pages[index++], done: false };
          }
          return { value: undefined as any, done: true };
        },
      };
    },
  };
}

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe("PdfProcessor", () => {
  beforeEach(() => {
    mockPdfPageIterator.mockClear();
  });

  it("should return an array with one entry per PDF page", async () => {
    mockPdfPageIterator.mockResolvedValueOnce(makeFakePageIterator(3));

    const processor = new PdfProcessor();
    const result = await processor.extractPages(Buffer.from("fake-pdf"));

    expect(result).toHaveLength(3);
  });

  it("should assign 1-based page numbers", async () => {
    mockPdfPageIterator.mockResolvedValueOnce(makeFakePageIterator(2));

    const processor = new PdfProcessor();
    const result = await processor.extractPages(Buffer.from("fake-pdf"));

    expect(result[0].pageNumber).toBe(1);
    expect(result[1].pageNumber).toBe(2);
  });

  it("should return base64-encoded string for each page", async () => {
    mockPdfPageIterator.mockResolvedValueOnce(makeFakePageIterator(1));

    const processor = new PdfProcessor();
    const result = await processor.extractPages(Buffer.from("fake-pdf"));

    expect(typeof result[0].base64).toBe("string");
    // Valid base64 — no non-base64 chars
    expect(result[0].base64).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });

  it("should return dataUrl as data:image/png;base64,... format", async () => {
    mockPdfPageIterator.mockResolvedValueOnce(makeFakePageIterator(1));

    const processor = new PdfProcessor();
    const result = await processor.extractPages(Buffer.from("fake-pdf"));

    expect(result[0].dataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it("should pass scale option to pdf-to-img", async () => {
    mockPdfPageIterator.mockResolvedValueOnce(makeFakePageIterator(1));

    const processor = new PdfProcessor();
    await processor.extractPages(Buffer.from("fake-pdf"), { scale: 2.0 });

    expect(mockPdfPageIterator).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ scale: 2.0 }),
    );
  });
});
