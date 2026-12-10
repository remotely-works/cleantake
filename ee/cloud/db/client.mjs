import postgres from "postgres";

const globalForDb = globalThis;

export function databaseUrl() {
  return process.env.DATABASE_URL || "postgres://localhost:5432/cleantake_cloud";
}

export function getSql() {
  if (!globalForDb.__cleantakeCloudSql) {
    const url = databaseUrl();
    let isLocal = false;
    try {
      const host = new URL(url).hostname;
      isLocal = host === "localhost" || host === "127.0.0.1" || host === "::1";
    } catch {}
    globalForDb.__cleantakeCloudSql = postgres(url, {
      max: Number(process.env.DB_POOL_MAX || (isLocal ? 10 : 5)),
      idle_timeout: 20,
      connect_timeout: 15,
      prepare: false,
      ssl: isLocal ? false : "require",
      onnotice: () => {},
    });
  }
  return globalForDb.__cleantakeCloudSql;
}

export async function closeSql() {
  if (globalForDb.__cleantakeCloudSql) {
    await globalForDb.__cleantakeCloudSql.end({ timeout: 5 });
    globalForDb.__cleantakeCloudSql = null;
  }
}
