/**
 * What a page may load and run. Every page gets a new nonce, so a script that
 * someone managed to slip into the HTML would not carry it and never runs.
 * Cloudflare adds its cookieless visit counter to every page it serves.
 */
export function contentPolicy(nonce: string): string {
  const scripts = ["'self'", `'nonce-${nonce}'`, "https://static.cloudflareinsights.com"];
  // React's development tooling needs eval; production never gets it.
  if (process.env.NODE_ENV !== "production") scripts.push("'unsafe-eval'");
  return [
    "default-src 'self'",
    `script-src ${scripts.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
