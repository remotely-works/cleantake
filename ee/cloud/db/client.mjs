import postgres from "postgres";

const globalForDb = globalThis;

export function databaseUrl() {
  return process.env.DATABASE_URL || "postgres://localhost:5432/cleantake_cloud";
}

export function getSql() {
  if (!globalForDb.__cleantakeCloudSql) {
    globalForDb.__cleantakeCloudSql = postgres(databaseUrl(), {
      max: Number(process.env.DB_POOL_MAX || 10),
      idle_timeout: 20,
      connect_timeout: 10,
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
