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

  it("takes the language from a shared link and cleans the address", () => {
    const response = visit("/cobros?ver=cartera&lang=en", { "x-forwarded-proto": "https" });
    expect(response.headers.get("location")).toBe(`http://${HOST}/cobros?ver=cartera`);
    expect(response.cookies.get("rentas_lang")).toMatchObject({ value: "en", httpOnly: true, secure: true });
    expect(visit("/login?lang=fr").headers.get("location")).toBeNull();
  });

  it("sends a visitor without a session to the login", () => {
    expect(visit("/panel").headers.get("location")).toBe(`http://${HOST}/login`);
    expect(visit("/loginx").headers.get("location")).toBe(`http://${HOST}/login`);
    expect(visit("/panel", { cookie: "rentas_demo=a.admin" }).headers.get("location")).toBeNull();
  });
});

describe("content policy", () => {
  it("gives every page a nonce of its own and never allows inline scripts", () => {
    const [first, second] = [visit("/login"), visit("/login")].map((response) => response.headers.get("content-security-policy")!);
    expect(first).toMatch(/script-src 'self' 'nonce-[a-f0-9]{32}'/);
    expect(first).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(first).not.toBe(second);
  });
});
