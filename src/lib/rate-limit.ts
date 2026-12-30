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
