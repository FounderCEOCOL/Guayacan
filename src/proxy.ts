import { type NextRequest, NextResponse } from "next/server";

const PUBLIC_PATHS = /^\/(login|acerca|robots\.txt)(\/|$)/;

/** Moves plain http to https, and sends visitors without a demo session to the login. Pages check the session itself. */
export function proxy(request: NextRequest) {
  // The proxy in front always speaks http. Cloudflare says here how the visitor arrived.
  if (request.headers.get("cf-visitor")?.includes('"scheme":"http"')) {
    const { pathname, search } = request.nextUrl;
    return NextResponse.redirect(`https://${request.headers.get("host")}${pathname}${search}`, 308);
  }
  if (PUBLIC_PATHS.test(request.nextUrl.pathname) || request.cookies.has("rentas_demo")) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!api/health|_next|icon|media/).*)"],
};
