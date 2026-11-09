import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { mediaStoragePath } from "./config";

export type UploadedPart = { partNumber: number; etag: string };
type HttpMetadata = { contentType?: string; contentDisposition?: string };
type FileMetadata = {
  key: string;
  size: number;
  etag: string;
  httpMetadata: HttpMetadata;
};
type UploadMetadata = { key: string; httpMetadata: HttpMetadata };
type FileRange = { offset?: number; length?: number; suffix?: number };
type ReadOptions = { range?: Headers | FileRange };
type FileBody =
  ReadableStream | ArrayBuffer | ArrayBufferView | Blob | Readable | null;

function location(directory: string, key: string) {
  const root = path.resolve(mediaStoragePath, directory);
  const result = path.resolve(root, key);
  if (!result.startsWith(root + path.sep)) throw new Error("Invalid file key");
  return result;
}
async function metadata(key: string): Promise<FileMetadata | null> {
  try {
    return JSON.parse(
      await readFile(location("metadata", key + ".json"), "utf8"),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
function stream(body: FileBody): Readable {
  if (body instanceof Readable) return body;
  if (body instanceof Blob)
    return Readable.fromWeb(
      body.stream() as import("node:stream/web").ReadableStream,
    );
  if (body instanceof ReadableStream)
    return Readable.fromWeb(body as import("node:stream/web").ReadableStream);
  if (body instanceof ArrayBuffer) return Readable.from([Buffer.from(body)]);
  if (body && ArrayBuffer.isView(body))
    return Readable.from([
      Buffer.from(body.buffer, body.byteOffset, body.byteLength),
    ]);
  throw new Error("A file body is required");
}
function rangeFor(input: ReadOptions["range"], size: number) {
  if (!input) return undefined;
  let range: FileRange;
  if (input instanceof Headers) {
    const value = input.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
    if (!value) throw new Error("Unsupported byte range");
    range = value[1]
      ? {
          offset: Number(value[1]),
          ...(value[2]
            ? { length: Number(value[2]) - Number(value[1]) + 1 }
            : {}),
        }
      : { suffix: Number(value[2]) };
  } else range = input;
  const offset =
    range.suffix === undefined
      ? range.offset || 0
      : Math.max(0, size - range.suffix);
  const length = Math.min(range.length ?? size - offset, size - offset);
  if (offset < 0 || offset > size || length < 0)
    throw new Error("The requested range is outside the file");
  return { offset, length };
}
function descriptor(meta: FileMetadata, options?: ReadOptions, head = false) {
  const range = rangeFor(options?.range, meta.size);
  const offset = range?.offset || 0;
  const length = range?.length ?? meta.size;
  return {
    ...meta,
    httpEtag: `"${meta.etag}"`,
    range,
    get body() {
      if (head) return null;
      if (!length)
        return new ReadableStream<Uint8Array>({
          start(controller) {
            controller.close();
          },
        });
      return Readable.toWeb(
        createReadStream(location("objects", meta.key), {
          start: offset,
          end: offset + length - 1,
        }),
      ) as ReadableStream<Uint8Array>;
    },
    writeHttpMetadata(headers: Headers) {
      if (meta.httpMetadata.contentType)
        headers.set("content-type", meta.httpMetadata.contentType);
      if (meta.httpMetadata.contentDisposition)
        headers.set(
          "content-disposition",
          meta.httpMetadata.contentDisposition,
        );
    },
    async arrayBuffer(): Promise<ArrayBuffer> {
      const file = await open(location("objects", meta.key), "r");
      try {
        const result = Buffer.alloc(length);
        let read = 0;
        while (read < length) {
          const chunk = await file.read(
            result,
            read,
            length - read,
            offset + read,
          );
          if (!chunk.bytesRead) throw new Error("Stored file is incomplete");
          read += chunk.bytesRead;
        }
        return result.buffer as ArrayBuffer;
      } finally {
        await file.close();
      }
    },
  };
}
async function put(
  key: string,
  body: FileBody,
  options: { httpMetadata?: HttpMetadata } = {},
) {
  const destination = location("objects", key);
  const metaPath = location("metadata", key + ".json");
  await Promise.all([
    mkdir(path.dirname(destination), { recursive: true }),
    mkdir(path.dirname(metaPath), { recursive: true }),
  ]);
  const temporary = destination + "." + randomUUID() + ".tmp";
  const hash = createHash("sha256");
  let size = 0;
  const measure = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      hash.update(chunk);
      done(null, chunk);
    },
  });
  try {
    await pipeline(stream(body), measure, createWriteStream(temporary));
    const meta: FileMetadata = {
      key,
      size,
      etag: hash.digest("hex"),
      httpMetadata: options.httpMetadata || {},
    };
    await rename(temporary, destination);
    const temporaryMetadata = metaPath + "." + randomUUID() + ".tmp";
    await writeFile(temporaryMetadata, JSON.stringify(meta));
    await rename(temporaryMetadata, metaPath);
    return descriptor(meta);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}
function resumeMultipartUpload(key: string, uploadId: string) {
  const directory = location("uploads", uploadId);
  async function uploadMetadata(): Promise<UploadMetadata> {
    const value = JSON.parse(
      await readFile(path.join(directory, "upload.json"), "utf8"),
    ) as UploadMetadata;
    if (value.key !== key) throw new Error("Upload does not match the file");
    return value;
  }
  return {
    key,
    uploadId,
    async uploadPart(
      partNumber: number,
      body: FileBody,
    ): Promise<UploadedPart> {
      await uploadMetadata();
      if (!Number.isInteger(partNumber) || partNumber < 1)
        throw new Error("Invalid part number");
      const hash = createHash("sha256");
      const temporary = path.join(
        directory,
        `${partNumber}.${randomUUID()}.tmp`,
      );
      try {
        await pipeline(
          stream(body),
          new Transform({
            transform(chunk: Buffer, _encoding, done) {
              hash.update(chunk);
              done(null, chunk);
            },
          }),
          createWriteStream(temporary),
        );
        await rename(temporary, path.join(directory, String(partNumber)));
        return { partNumber, etag: hash.digest("hex") };
      } catch (error) {
        await rm(temporary, { force: true });
        throw error;
      }
    },
    async complete(parts: UploadedPart[]) {
      let upload: UploadMetadata;
      try {
        upload = await uploadMetadata();
      } catch (error) {
        const existing = await metadata(key);
        if (existing) return descriptor(existing);
        throw error;
      }
      const numbers = new Set(parts.map((part) => part.partNumber));
      if (numbers.size !== parts.length || !parts.length)
        throw new Error("Upload parts are missing or duplicated");
      async function* contents() {
        for (const part of parts) {
          const hash = createHash("sha256");
          for await (const chunk of createReadStream(
            path.join(directory, String(part.partNumber)),
          )) {
            hash.update(chunk);
            yield chunk;
          }
          if (hash.digest("hex") !== part.etag)
            throw new Error("Uploaded part checksum mismatch");
        }
      }
      const stored = await put(key, Readable.from(contents()), {
        httpMetadata: upload.httpMetadata,
      });
      await rm(directory, { recursive: true, force: true });
      return stored;
    },
    async abort() {
      await rm(directory, { recursive: true, force: true });
    },
  };
}
const store = {
  put,
  async get(key: string, options?: ReadOptions) {
    const meta = await metadata(key);
    return meta ? descriptor(meta, options) : null;
  },
  async head(key: string, options?: ReadOptions) {
    const meta = await metadata(key);
    return meta ? descriptor(meta, options, true) : null;
  },
  async createMultipartUpload(
    key: string,
    options: { httpMetadata?: HttpMetadata } = {},
  ) {
    const uploadId = randomUUID();
    const directory = location("uploads", uploadId);
    await mkdir(directory, { recursive: true });
    await writeFile(
      path.join(directory, "upload.json"),
      JSON.stringify({ key, httpMetadata: options.httpMetadata || {} }),
    );
    return resumeMultipartUpload(key, uploadId);
  },
  resumeMultipartUpload,
};
export function localMediaStore() {
  return store;
}
