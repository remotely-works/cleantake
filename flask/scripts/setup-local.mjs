import "./environment.mjs";
import { readFile } from "node:fs/promises";
import pg from "pg";

const url = new URL(process.env.DATABASE_URL);
const name = decodeURIComponent(url.pathname.slice(1));
if (!name) throw new Error("DATABASE_URL must name a database");
let database = new pg.Client({ connectionString: url.href });
try {
  await database.connect();
} catch (error) {
  if (error.code !== "3D000") throw error;
  await database.end();
  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const admin = new pg.Client({ connectionString: adminUrl.href });
  try {
    await admin.connect();
    await admin.query(`CREATE DATABASE "${name.replaceAll('"', '""')}"`);
  } finally {
    await admin.end();
  }
  database = new pg.Client({ connectionString: url.href });
  await database.connect();
}
try {
  await database.query(
    await readFile(
      new URL("../db/migrations/0001_records.sql", import.meta.url),
      "utf8",
    ),
  );
  console.log(`Local PostgreSQL database ready: ${name}`);
} finally {
  await database.end();
}
