/** Fixed-window counter in memory: enough for one process and one button. */
const WINDOW_MS = 10 * 60_000;
const shared = globalThis as unknown as { rentasHits?: Map<string, { count: number; resetAt: number }> };
const hits = (shared.rentasHits ??= new Map());

export function allow(key: string, limit: number, now = Date.now()): boolean {
  if (hits.size > 5_000) for (const [k, hit] of hits) if (hit.resetAt <= now) hits.delete(k);
  const hit = hits.get(key);
  if (!hit || hit.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  hit.count += 1;
  return hit.count <= limit;
}

/**
 * Who is asking, for counting. Cloudflare writes the first header itself and
 * the app only listens on loopback, so a visitor cannot choose it. One IPv6
 * customer owns a whole /64 network: all of it counts as one.
 */
export function visitorAddress(headers: Headers): string {
  const address = headers.get("cf-connecting-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!address.includes(":") || address.includes(".")) return address;
  const [start = "", end] = address.toLowerCase().split("::");
  const left = start ? start.split(":") : [];
  const right = end ? end.split(":") : [];
  const groups = [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}
