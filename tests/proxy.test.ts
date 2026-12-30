import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

const HOST = "demo.example.com";
const visit = (path: string, headers: Record<string, string> = {}) => proxy(new NextRequest(`http://${HOST}${path}`, { headers: { host: HOST, ...headers } }));

describe("proxy", () => {
  it("moves a plain http visit to https and keeps the address", () => {
    const response = visit("/acerca?lang=en", { "cf-visitor": '{"scheme":"http"}' });
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(`https://${HOST}/acerca?lang=en`);
  });

  it("leaves an https visit to a public page alone", () => {
    expect(visit("/login", { "cf-visitor": '{"scheme":"https"}' }).headers.get("location")).toBeNull();
  });

  it("sends a visitor without a session to the login", () => {
    expect(visit("/panel").headers.get("location")).toBe(`http://${HOST}/login`);
    expect(visit("/loginx").headers.get("location")).toBe(`http://${HOST}/login`);
    expect(visit("/panel", { cookie: "rentas_demo=a.admin" }).headers.get("location")).toBeNull();
  });
});
