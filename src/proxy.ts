import { type NextRequest, NextResponse } from "next/server";

/** Sends visitors without a demo session to the login. Pages check the session itself. */
export function proxy(request: NextRequest) {
  if (request.cookies.has("rentas_demo")) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!login|acerca|api/health|_next|icon|robots.txt|opengraph-image).*)"],
};
