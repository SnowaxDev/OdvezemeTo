/** Paměťové úložiště fotek pro MOCK režim a testy (rozhraní jako Vercel Blob). */
import type { Storage, StoredObject } from "../ports";

export class MemoryStorage implements Storage {
  objects = new Map<string, StoredObject & { data: Uint8Array }>();

  async head(pathname: string) {
    const o = this.objects.get(pathname);
    if (!o) return null;
    const { data: _data, ...meta } = o;
    return meta;
  }

  async get(pathname: string) {
    const o = this.objects.get(pathname);
    if (!o) return null;
    const { data, ...meta } = o;
    return { ...meta, body: new Blob([data as BlobPart]).stream() };
  }

  async put(pathname: string, body: Uint8Array | ArrayBuffer | Blob, contentType: string) {
    const data = body instanceof Blob ? new Uint8Array(await body.arrayBuffer()) : new Uint8Array(body as ArrayBuffer);
    const meta: StoredObject = { pathname, size: data.byteLength, contentType, uploadedAt: new Date() };
    this.objects.set(pathname, { ...meta, data });
    return meta;
  }

  async delete(pathnames: string[]) {
    for (const p of pathnames) this.objects.delete(p);
  }

  async list(prefix: string) {
    const objects = [...this.objects.values()]
      .filter((o) => o.pathname.startsWith(prefix))
      .map(({ data: _data, ...meta }) => meta);
    return { objects, hasMore: false };
  }
}
