/** Builds the day's demo data ahead of the first visitor, and clears old copies. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { ensureTemplate, pruneSandboxes } = await import("@/db/sandbox");
  const tick = () => {
    try {
      ensureTemplate();
      pruneSandboxes();
    } catch (error) {
      console.error("Demo data upkeep failed", error);
    }
  };
  setTimeout(tick, 200).unref();
  setInterval(tick, 5 * 60_000).unref();
}
