import Database from "better-sqlite3";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import type { Db } from "@/db/client";
import { DDL } from "@/db/ddl";
import * as schema from "@/db/schema";
import { seedDemo } from "@/db/seed";
import type { IsoDate } from "@/domain/dates";
import type { Ctx } from "@/features/context";

function open(content?: Buffer) {
  const client = new Database(content ?? ":memory:");
  client.pragma("foreign_keys = ON");
  return { client, db: drizzle(client, { schema }) as Db };
}

function build() {
  const { client, db } = open();
  for (const statement of DDL.split(/;\s*\n/).filter((part) => part.trim())) db.run(sql.raw(statement));
  return { client, db };
}

export const emptyDb = (): Db => build().db;

const built = new Map<IsoDate, Buffer>();

/** The demo as of one day. Replayed once per day and file, then copied. */
export function demoCtx(today: IsoDate): Ctx {
  let content = built.get(today);
  if (!content) {
    const { client, db } = build();
    db.transaction((tx) => seedDemo(tx, today));
    content = client.serialize();
    built.set(today, content);
  }
  return { db: open(content).db, today, time: "10:00", actor: "Prueba" };
}
