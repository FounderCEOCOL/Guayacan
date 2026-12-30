import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { type IsoDate, todayInBogota } from "@/domain/dates";
import { type Db, openDatabase } from "./client";
import { DDL, SCHEMA_VERSION } from "./ddl";
import { seedDemo } from "./seed";

/**
 * One private database per visitor.
 *
 * Once a day the demo data is rebuilt around today's date into a template file.
 * Opening the demo copies that file, so visitors can change anything without
 * seeing each other, and the dates never look old. Copies are deleted after
 * some idle time.
 */
// The comments keep the build from tracing the whole project (and the demo
// databases) into the standalone output: these files only exist at run time.
const dataDir = () => path.resolve(/*turbopackIgnore: true*/ process.env.DEMO_DATA_DIR || "./data");
const inData = (...parts: string[]) => path.join(/*turbopackIgnore: true*/ dataDir(), ...parts);
const filesIn = (folder: string) => readdirSync(/*turbopackIgnore: true*/ folder);
const sandboxDir = () => inData("sandboxes");
const ttlMs = () => Number(process.env.DEMO_TTL_MINUTES || 120) * 60_000;
const maxSandboxes = () => Number(process.env.DEMO_MAX_SANDBOXES || 150);
const MAX_OPEN = 30;

type Connection = ReturnType<typeof openDatabase>;
// Next.js can load this module more than once; the open files must be shared.
const shared = globalThis as unknown as { rentasConnections?: Map<string, Connection> };
const connections = (shared.rentasConnections ??= new Map());

const isId = (id: string) => /^[a-f0-9]{32}$/.test(id);
const fileOf = (id: string) => inData("sandboxes", `${id}.db`);

export function ensureTemplate(today: IsoDate = todayInBogota()): string {
  mkdirSync(sandboxDir(), { recursive: true });
  const name = `template-${today}-v${SCHEMA_VERSION}.db`;
  const file = inData(name);
  if (existsSync(file)) return file;
  const draft = inData(`draft-${randomBytes(6).toString("hex")}.db`);
  const { db, close } = openDatabase(draft);
  try {
    for (const statement of DDL.split(/;\s*\n/)) if (statement.trim()) db.run(sql.raw(statement));
    db.transaction((tx) => seedDemo(tx, today));
    db.run(sql.raw("VACUUM"));
  } catch (error) {
    close();
    rmSync(draft, { force: true });
    throw error;
  }
  close();
  renameSync(draft, file);
  for (const entry of filesIn(dataDir())) {
    if (!entry.startsWith("template-") || entry === name) continue;
    // Copies made before a schema change cannot be read by this version.
    if (!entry.endsWith(`-v${SCHEMA_VERSION}.db`)) for (const copy of filesIn(sandboxDir())) deleteSandbox(copy.replace(/\.db$/, ""));
    rmSync(inData(entry), { force: true });
  }
  return file;
}

export function createSandbox(): string {
  const template = ensureTemplate();
  pruneSandboxes();
  const id = randomBytes(16).toString("hex");
  copyFileSync(template, fileOf(id));
  const now = new Date();
  utimesSync(fileOf(id), now, now);
  return id;
}

/** The visitor's database, or null when the id is not one or it expired. */
export function openSandbox(id: string): Db | null {
  if (!isId(id)) return null;
  const file = fileOf(id);
  if (!existsSync(file) || Date.now() - statSync(file).mtimeMs > ttlMs()) return null;
  const now = new Date();
  utimesSync(file, now, now);
  const open = connections.get(id) ?? openDatabase(file);
  // Re-inserting keeps the map ordered by last use, so the first entry is the oldest.
  connections.delete(id);
  connections.set(id, open);
  if (connections.size > MAX_OPEN) {
    const [oldestId, oldest] = connections.entries().next().value!;
    connections.delete(oldestId);
    oldest.close();
  }
  return open.db;
}

export function deleteSandbox(id: string): void {
  if (!isId(id)) return;
  connections.get(id)?.close();
  connections.delete(id);
  rmSync(fileOf(id), { force: true });
}

export function pruneSandboxes(): void {
  if (!existsSync(sandboxDir())) return;
  const files = filesIn(sandboxDir())
    .filter((name) => name.endsWith(".db"))
    .map((name) => ({ id: name.slice(0, -3), usedAt: statSync(inData("sandboxes", name)).mtimeMs }))
    .sort((a, b) => b.usedAt - a.usedAt);
  files
    .filter((file, index) => Date.now() - file.usedAt > ttlMs() || index >= maxSandboxes() - 1)
    .forEach((file) => deleteSandbox(file.id));
}
