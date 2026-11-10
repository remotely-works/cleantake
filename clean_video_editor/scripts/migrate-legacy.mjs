import "./environment.mjs";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import pg from "pg";

const legacy = path.resolve(".wrangler/state/v3");
const marker = path.resolve(".data/legacy-import.json");
try {
  console.log("Existing migration:", await readFile(marker, "utf8"));
  process.exit(0);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
async function database(directory, table) {
  const root = path.join(legacy, directory);
  for (const name of await readdir(root))
    if (name.endsWith(".sqlite") && name !== "metadata.sqlite") {
      const db = new DatabaseSync(path.join(root, name), { readOnly: true });
      if (
        db
          .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
          .get(table)
      )
        return db;
      db.close();
    }
  throw new Error(`Legacy ${table} table was not found`);
}
const previous = await database("d1/miniflare-D1DatabaseObject", "records");
const media = await database("r2/miniflare-R2BucketObject", "_mf_objects");
const blobRoot = path.join(legacy, "r2/site-creator-r2/blobs");
const storage = process.env.MEDIA_STORAGE_PATH;
let fileCount = 0,
  totalBytes = 0;
for (const file of media
  .prepare("SELECT key,blob_id,size,http_metadata FROM _mf_objects")
  .all()) {
  const target = path.resolve(storage, "objects", file.key);
  if (!target.startsWith(path.resolve(storage, "objects") + path.sep))
    throw new Error("Invalid legacy key");
  await mkdir(path.dirname(target), { recursive: true });
  const parts = file.blob_id
    ? [file.blob_id]
    : media
        .prepare(
          "SELECT blob_id FROM _mf_multipart_parts WHERE object_key=? ORDER BY part_number",
        )
        .all(file.key)
        .map((part) => part.blob_id);
  if (!parts.length && file.size)
    throw new Error(`Missing legacy body: ${file.key}`);
  async function* content() {
    for (const part of parts)
      yield* createReadStream(path.join(blobRoot, part));
  }
  const hash = createHash("sha256");
  let size = 0;
  const temporary = target + "." + randomUUID() + ".tmp";
  await pipeline(
    Readable.from(content()),
    new Transform({
      transform(chunk, _encoding, done) {
        size += chunk.length;
        hash.update(chunk);
        done(null, chunk);
      },
    }),
    createWriteStream(temporary),
  );
  if (size !== file.size) throw new Error(`Legacy size mismatch: ${file.key}`);
  await rename(temporary, target);
  const meta = path.resolve(storage, "metadata", file.key + ".json");
  await mkdir(path.dirname(meta), { recursive: true });
  await writeFile(
    meta,
    JSON.stringify({
      key: file.key,
      size,
      etag: hash.digest("hex"),
      httpMetadata: JSON.parse(file.http_metadata),
    }),
  );
  fileCount++;
  totalBytes += size;
}
const records = previous.prepare("SELECT id,kind,data FROM records").all();
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query("BEGIN");
  for (const record of records)
    await client.query(
      "INSERT INTO records(id,kind,data) VALUES($1,$2,$3::jsonb) ON CONFLICT(id) DO NOTHING",
      [record.id, record.kind, record.data],
    );
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
  previous.close();
  media.close();
}
const result = {
  records: records.length,
  files: fileCount,
  bytes: totalBytes,
  checkedAt: new Date().toISOString(),
};
await mkdir(path.dirname(marker), { recursive: true });
await writeFile(marker, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result));
