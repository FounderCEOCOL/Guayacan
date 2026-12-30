import { ensureTemplate } from "@/db/sandbox";

export const dynamic = "force-dynamic";

/** Up means the demo can be opened: the day's data exists and is readable. */
export function GET() {
  try {
    ensureTemplate();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
