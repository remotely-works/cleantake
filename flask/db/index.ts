import { Pool } from "pg";
import { userInfo } from "node:os";

export const databaseUrl =
  process.env.DATABASE_URL ||
  `postgresql://${encodeURIComponent(userInfo().username)}@127.0.0.1:5432/cleantake_flask`;
const runtime = globalThis as typeof globalThis & { flaskPostgresPool?: Pool };
export const pool = (runtime.flaskPostgresPool ??= new Pool({
  connectionString: databaseUrl,
  max: 10,
}));
