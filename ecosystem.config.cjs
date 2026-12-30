// PM2 process. Started and reloaded by scripts/deploy.sh.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const systemLogs = path.join("/var/log", os.userInfo().username);
const logs = fs.existsSync(systemLogs) ? systemLogs : path.join(os.homedir(), "logs");

module.exports = {
  apps: [
    {
      name: "arriendos",
      script: path.join(__dirname, ".next/standalone/server.js"),
      cwd: __dirname,
      // Open sandboxes and the rate limit live in memory: never more than one.
      instances: 1,
      exec_mode: "fork",
      env: {
        NODE_ENV: "production",
        HOSTNAME: "127.0.0.1",
        PORT: process.env.APP_PORT || "3010",
        // Outside the build tree, which every deploy replaces.
        DEMO_DATA_DIR: process.env.DEMO_DATA_DIR || path.join(os.homedir(), "data"),
      },
      // Peak measured in a full walkthrough: 300 MB.
      max_memory_restart: "400M",
      min_uptime: "10s",
      max_restarts: 10,
      restart_delay: 4000,
      out_file: path.join(logs, "out.log"),
      error_file: path.join(logs, "error.log"),
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: true,
    },
  ],
};
