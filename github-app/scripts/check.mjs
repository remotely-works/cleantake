import { readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";

async function check(folder) {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) await check(path);
    else if (/\.(?:mjs|js)$/.test(entry.name)) {
      const result = spawnSync(process.execPath, ["--check", path], { stdio: "inherit" });
      if (result.status !== 0) process.exit(result.status ?? 1);
    }
  }
}
for (const folder of ["src", "lib", "scripts", "web"]) await check(folder);
console.log("JavaScript syntax checks passed.");
