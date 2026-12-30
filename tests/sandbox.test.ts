import { mkdtempSync, readdirSync, renameSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SCHEMA_VERSION } from "@/db/ddl";
import { createSandbox, deleteSandbox, ensureTemplate, openSandbox, pruneSandboxes } from "@/db/sandbox";
import { tenants } from "@/db/schema";
import { allow, visitorAddress } from "@/lib/rate-limit";
import { can } from "@/lib/roles";

const dir = mkdtempSync(path.join(tmpdir(), "rentas-test-"));
beforeAll(() => {
  process.env.DEMO_DATA_DIR = dir;
  process.env.DEMO_MAX_SANDBOXES = "3";
  ensureTemplate();
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const count = (id: string) => openSandbox(id)!.select().from(tenants).all().length;

describe("one database per visitor", () => {
  it("keeps each visitor's changes to themselves", () => {
    const [mine, other] = [createSandbox(), createSandbox()];
    const before = count(other);
    openSandbox(mine)!.insert(tenants).values({ fullName: "Solo mío", documentNumber: "1", phone: "1", email: "a@example.com", occupation: "" }).run();
    expect(count(mine)).toBe(before + 1);
    expect(count(other)).toBe(before);
    deleteSandbox(mine);
    expect(openSandbox(mine)).toBeNull();
  });
  it("never opens a path that is not one of its ids", () => {
    for (const id of ["", "../template", "../../etc/passwd", "A".repeat(32), "0".repeat(32)]) expect(openSandbox(id)).toBeNull();
  });
  it("expires after two idle hours", () => {
    const id = createSandbox();
    const old = new Date(Date.now() - 3 * 60 * 60_000);
    utimesSync(path.join(dir, "sandboxes", `${id}.db`), old, old);
    expect(openSandbox(id)).toBeNull();
    pruneSandboxes();
    expect(readdirSync(path.join(dir, "sandboxes"))).not.toContain(`${id}.db`);
  });
  it("keeps a fixed number at most, dropping the oldest", () => {
    for (let i = 0; i < 5; i += 1) createSandbox();
    expect(readdirSync(path.join(dir, "sandboxes")).filter((name) => name.endsWith(".db")).length).toBeLessThanOrEqual(3);
  });
  it("survives the daily change of data, and closes when the tables change", () => {
    const id = createSandbox();
    const renew = (leftover: string) => {
      const template = ensureTemplate();
      renameSync(template, path.join(dir, leftover));
      ensureTemplate();
      expect(readdirSync(dir)).not.toContain(leftover);
    };
    renew(`template-2020-01-01-v${SCHEMA_VERSION}.db`);
    expect(openSandbox(id)).not.toBeNull();
    renew("template-2020-01-01-v0.db");
    expect(openSandbox(id)).toBeNull();
  });
  it("cannot be filled without end", () => {
    const db = openSandbox(createSandbox())!;
    expect(() => {
      for (let i = 0; i < 5_000; i += 1) db.insert(tenants).values({ fullName: "x".repeat(4_000), documentNumber: `n${i}`, phone: "1", email: "a@example.com", occupation: "" }).run();
    }).toThrow(/full/);
  });
});

describe("limits and roles", () => {
  it("stops a visitor that opens previews in a loop", () => {
    const results = Array.from({ length: 6 }, () => allow("1.2.3.4", 5, 1_000));
    expect(results).toEqual([true, true, true, true, true, false]);
    expect(allow("1.2.3.4", 5, 1_000 + 11 * 60_000)).toBe(true);
  });
  it("counts a whole IPv6 network as one visitor", () => {
    const from = (address: string) => visitorAddress(new Headers({ "cf-connecting-ip": address }));
    expect(from("203.0.113.7")).toBe("203.0.113.7");
    expect(from("2001:db8:0:12:a::1")).toBe("2001:db8:0:12::/64");
    expect(from("2001:DB8:0:12:ffff:1:2:3")).toBe("2001:db8:0:12::/64");
    expect(from("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(from("::ffff:203.0.113.7")).toBe("::ffff:203.0.113.7");
    expect(visitorAddress(new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }))).toBe("198.51.100.1");
  });
  it("gives each role only what it needs", () => {
    expect(can("admin", "contracts")).toBe(true);
    expect(can("collector", "payments")).toBe(true);
    expect(can("collector", "voidPayments")).toBe(false);
    expect(can("viewer", "payments")).toBe(false);
  });
});
