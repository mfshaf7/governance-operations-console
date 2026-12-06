import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";

// Next loads its configuration in multiple processes during a build.
const build = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
  env: {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: "1",
    CONSOLE_BUILD_RELEASE: randomUUID(),
  },
  stdio: "inherit",
});

if (build.error) throw build.error;
process.exitCode = build.status ?? 1;
