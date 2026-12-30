import Database from "better-sqlite3";
import type { RunResult } from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import * as schema from "./schema";

/** The database or an open transaction on it: features never tell them apart. */
export type Db = BaseSQLiteDatabase<"sync", RunResult, typeof schema>;

/** 1,000 pages of 4 KB: SQLite itself stops a sandbox that grows past 4 MB. */
const MAX_PAGES = 1000;

export function openDatabase(file: string): { db: Db; close: () => void } {
  const sqlite = new Database(file);
  // A sandbox is a throwaway copy, so it trades crash safety for speed and
  // leaves no -wal or -shm files behind.
  sqlite.pragma("journal_mode = MEMORY");
  sqlite.pragma("synchronous = OFF");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma(`max_page_count = ${MAX_PAGES}`);
  return { db: drizzle(sqlite, { schema }), close: () => sqlite.close() };
}
