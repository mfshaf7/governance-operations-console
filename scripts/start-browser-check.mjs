import { cpSync } from "node:fs";

// Next's standalone output omits both asset directories. Keep the test
// instance separate from development and serve only the local build.
cpSync("public", ".next/standalone/public", { recursive: true });
cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
process.env.HOSTNAME = "127.0.0.1";
process.env.PORT = "4391";
await import("../.next/standalone/server.js");
