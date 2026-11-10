import { pgTable, text, jsonb, index } from "drizzle-orm/pg-core";

export const records = pgTable(
  "records",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    data: jsonb("data").notNull(),
  },
  (table) => [index("records_kind").on(table.kind)],
);
