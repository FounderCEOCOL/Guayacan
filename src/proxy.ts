import { type NextRequest, NextResponse } from "next/server";
import { contentPolicy } from "@/lib/content-policy";
import { isLang } from "@/lib/i18n";

const PUBLIC_PATHS = /^\/(login|acerca|robots\.txt)(\/|$)/;

/** Moves plain http to https, takes the language from a shared link and sends visitors without a demo session to the login. Pages check the session itself. */
export function proxy(request: NextRequest) {
  // The proxy in front always speaks http. Cloudflare says here how the visitor arrived.
  if (request.headers.get("cf-visitor")?.includes('"scheme":"http"')) {
    const { pathname, search } = request.nextUrl;
    return NextResponse.redirect(`https://${request.headers.get("host")}${pathname}${search}`, 308);
  }
  // A link ending in ?lang=en opens the app in English and leaves a clean address.
  const lang = request.nextUrl.searchParams.get("lang");
  if (isLang(lang) && request.method === "GET") {
    const clean = request.nextUrl.clone();
    clean.searchParams.delete("lang");
    const response = NextResponse.redirect(clean);
    response.cookies.set("rentas_lang", lang, { httpOnly: true, sameSite: "lax", secure: request.headers.get("x-forwarded-proto") === "https", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return response;
  }
  if (PUBLIC_PATHS.test(request.nextUrl.pathname) || request.cookies.has("rentas_demo")) return withPolicy(request);
  return NextResponse.redirect(new URL("/login", request.url));
}

/** Next.js reads the nonce from the request and puts it on its own scripts. */
function withPolicy(request: NextRequest): NextResponse {
  const policy = contentPolicy(crypto.randomUUID().replaceAll("-", ""));
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", policy);
  return response;
}

export const config = {
  matcher: ["/((?!api/health|_next|icon|media/).*)"],
};
