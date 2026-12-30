// Next.js leaves static files and public/ out of the standalone tree; without
// them the server boots and serves no CSS.
import { cpSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";

const dist = process.env.NEXT_DIST_DIR || ".next";
const standalone = path.join(dist, "standalone");
if (!existsSync(path.join(standalone, "server.js"))) {
  console.error(`No standalone server in ${standalone}`);
  process.exit(1);
}
cpSync(path.join(dist, "static"), path.join(standalone, dist, "static"), { recursive: true });
if (existsSync("public")) cpSync("public", path.join(standalone, "public"), { recursive: true });
if (readdirSync(path.join(standalone, dist, "static")).length === 0) {
  console.error("The static folder is empty: the app would serve no CSS");
  process.exit(1);
}
console.log("Standalone tree ready");
