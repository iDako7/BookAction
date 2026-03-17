// Stub for pdf-to-img — replaced by jest.unstable_mockModule in unit tests.
// This file exists so Jest can resolve the module without the real package installed.
export async function pdf(_source: unknown, _options?: unknown): Promise<AsyncIterable<Uint8Array>> {
  throw new Error("pdf-to-img stub: use jest.unstable_mockModule to override in tests");
}
