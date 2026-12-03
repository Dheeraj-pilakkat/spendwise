import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

const DEFAULT_DATABASE_URL =
  "postgresql://spendwise:spendwise_dev_password@localhost:5435/spendwise";

export function createDbConnection(connectionString?: string) {
  const url = connectionString ?? process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const sql = postgres(url, {
    max: 20,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  const db = drizzle(sql, { schema });
  return { db, sql };
}

export const { db, sql } = createDbConnection();
export type Database = typeof db;
