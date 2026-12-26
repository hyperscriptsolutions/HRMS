import { spawnSync } from "node:child_process";
import path from "node:path";

const nextBin = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");

// Force NODE_ENV=production during builds so hosts with NODE_ENV=development
// do not trigger Next.js's "<Html> should not be imported outside of pages/_document" error on /404.
const env = { ...process.env, NODE_ENV: "production" };

const result = spawnSync(process.execPath, [nextBin, "build"], {
  stdio: "inherit",
  env,
});

process.exit(result.status ?? 1);
