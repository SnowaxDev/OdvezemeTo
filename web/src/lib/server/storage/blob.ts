/** Reálné úložiště: Vercel Blob (private). */
import { del, get, head, list, put, BlobNotFoundError } from "@vercel/blob";
import type { Storage } from "../ports";

export function createBlobStorage(token: string): Storage {
  return {
    async head(pathname) {
      try {
        const h = await head(pathname, { token });
        return { pathname: h.pathname, size: h.size, contentType: h.contentType, uploadedAt: h.uploadedAt };
      } catch (err) {
        if (err instanceof BlobNotFoundError) return null;
        throw err;
      }
    },

    async get(pathname) {
      const r = await get(pathname, { access: "private", token, useCache: false });
      if (!r || r.statusCode !== 200) return null;
      return {
        pathname: r.blob.pathname,
        size: r.blob.size,
        contentType: r.blob.contentType,
        uploadedAt: r.blob.uploadedAt,
        body: r.stream,
      };
    },

    async put(pathname, body, contentType) {
      const r = await put(pathname, body instanceof Uint8Array ? Buffer.from(body) : (body as Blob | ArrayBuffer as Blob), {
        access: "private",
        token,
        contentType,
        addRandomSuffix: false,
        allowOverwrite: false,
      });
      const size = body instanceof Blob ? body.size : (body as ArrayBuffer).byteLength;
      return { pathname: r.pathname, size, contentType, uploadedAt: new Date() };
    },

    async delete(pathnames) {
      if (pathnames.length) await del(pathnames, { token });
    },

    async list(prefix, cursor) {
      const r = await list({ prefix, cursor, token, limit: 1000 });
      return {
        objects: r.blobs.map((b) => ({ pathname: b.pathname, size: b.size, contentType: "", uploadedAt: b.uploadedAt })),
        cursor: r.cursor,
        hasMore: r.hasMore,
      };
    },
  };
}
