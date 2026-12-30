// Runs the production build on this machine only (loopback), as the server does.
import path from "node:path";
import { pathToFileURL } from "node:url";

process.env.HOSTNAME = process.env.DEMO_HOST ?? "127.0.0.1";
process.env.PORT ??= "3010";
process.env.DEMO_DATA_DIR = path.resolve(process.env.DEMO_DATA_DIR ?? "./data");
await import(pathToFileURL(path.resolve(process.env.NEXT_DIST_DIR || ".next", "standalone/server.js")).href);
