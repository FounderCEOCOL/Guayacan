import { TransactionRollbackError } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activity } from "@/db/schema";
import type { IsoDate } from "@/domain/dates";

/** Everything a business operation needs from outside: the seed passes past dates here. */
export interface Ctx {
  db: Db;
  today: IsoDate;
  /** Bogotá clock, "HH:MM". Only for the activity log. */
  time: string;
  actor: string;
}

/** A business rule said no. Its message is written for the person using the app. */
export class RuleError extends Error {}

export function inTransaction<T>(ctx: Ctx, work: (ctx: Ctx) => T): T {
  return ctx.db.transaction((tx) => work({ ...ctx, db: tx }));
}

/**
 * Runs the real operation and rolls it back, so a preview can never disagree
 * with what confirming it will do.
 */
export function dryRun<T>(ctx: Ctx, work: (ctx: Ctx) => T): T {
  let result: { value: T } | undefined;
  try {
    ctx.db.transaction((tx) => {
      result = { value: work({ ...ctx, db: tx }) };
      tx.rollback();
    });
  } catch (error) {
    if (!(error instanceof TransactionRollbackError)) throw error;
  }
  return result!.value;
}

export function logActivity(
  ctx: Ctx,
  kind: (typeof activity.$inferInsert)["kind"],
  summary: string,
  link = "",
): void {
  ctx.db
    .insert(activity)
    .values({ happenedAt: `${ctx.today} ${ctx.time}`, actor: ctx.actor, kind, summary, link })
    .run();
}
