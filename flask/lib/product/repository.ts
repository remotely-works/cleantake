import { pool } from "@/db";
import { seedState } from "./seed";
import { localMediaStore } from "./local-media";
import type { WorkspaceState } from "./types";

export type RecordKind =
  | keyof Omit<WorkspaceState, "team" | "observedAt">
  | "team"
  | "files"
  | "jobs";
type RecordRow = { kind: RecordKind; data: Record<string, unknown> };
export class ProductError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export const database = () => pool;
export const bucket = localMediaStore;
export async function list<T>(kind: RecordKind): Promise<T[]> {
  const result = await pool.query("SELECT data FROM records WHERE kind=$1", [
    kind,
  ]);
  return result.rows.map((row) => row.data as T);
}
export async function get<T>(kind: RecordKind, id: string): Promise<T> {
  const result = await pool.query(
    "SELECT data FROM records WHERE kind=$1 AND id=$2",
    [kind, id],
  );
  if (!result.rows.length)
    throw new ProductError(`${kind.replace(/s$/, "")} not found`, 404);
  return result.rows[0].data as T;
}
export async function save<T extends { id: string }>(
  kind: RecordKind,
  value: T,
) {
  await pool.query(
    "INSERT INTO records(id,kind,data) VALUES($1,$2,$3::jsonb) ON CONFLICT(id) DO UPDATE SET kind=EXCLUDED.kind,data=EXCLUDED.data",
    [value.id, kind, JSON.stringify(value)],
  );
  return value;
}
export async function saveAll(
  items: { kind: RecordKind; value: { id: string; [key: string]: unknown } }[],
) {
  if (!items.length) return;
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    for (const { kind, value } of items)
      await connection.query(
        "INSERT INTO records(id,kind,data) VALUES($1,$2,$3::jsonb) ON CONFLICT(id) DO UPDATE SET kind=EXCLUDED.kind,data=EXCLUDED.data",
        [value.id, kind, JSON.stringify(value)],
      );
    await connection.query("COMMIT");
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}
export async function remove(kind: RecordKind, id: string) {
  await pool.query("DELETE FROM records WHERE kind=$1 AND id=$2", [kind, id]);
}
export async function state(): Promise<WorkspaceState> {
  const rows = await pool.query<RecordRow>("SELECT kind,data FROM records");
  if (!rows.rows.some((row) => row.kind === "team")) {
    const connection = await pool.connect();
    try {
      await connection.query("BEGIN");
      for (const [kind, values] of Object.entries(seedState()))
        for (const value of Array.isArray(values) ? values : [values])
          await connection.query(
            "INSERT INTO records(id,kind,data) VALUES($1,$2,$3::jsonb) ON CONFLICT(id) DO NOTHING",
            [value.id, kind, JSON.stringify(value)],
          );
      await connection.query("COMMIT");
    } catch (error) {
      await connection.query("ROLLBACK");
      throw error;
    } finally {
      connection.release();
    }
    return state();
  }
  const result = {
    observedAt: new Date().toISOString(),
    folders: [],
    assets: [],
    versions: [],
    feedback: [],
    labels: [],
    members: [],
    activity: [],
    inbox: [],
    shareLinks: [],
  } as unknown as WorkspaceState;
  for (const row of rows.rows) {
    if (row.kind === "files" || row.kind === "jobs") continue;
    if (row.kind === "team")
      result.team = row.data as unknown as WorkspaceState["team"];
    else if (row.kind === "shareLinks") {
      const link = Object.fromEntries(
        Object.entries(row.data).filter(
          ([key]) => key !== "passwordHash" && key !== "sessionKey",
        ),
      );
      result.shareLinks.push(
        link as unknown as WorkspaceState["shareLinks"][number],
      );
    } else if (Array.isArray(result[row.kind])) {
      (result[row.kind] as unknown[]).push(row.data);
    }
  }
  return result;
}
