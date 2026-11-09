import "./environment.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";

const [command, ...args] = process.argv.slice(2);
if (!["dev", "build", "start"].includes(command))
  throw new Error("Expected dev, build or start.");
const cli = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(
  process.execPath,
  [
    cli,
    command,
    ...(command === "build"
      ? []
      : [
          "--hostname",
          "127.0.0.1",
          ...(!args.includes("--port") && !args.includes("-p")
            ? ["--port", "5292"]
            : []),
        ]),
    ...args,
  ],
  { stdio: "inherit", env: process.env },
);
child.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on("exit", (code) => {
  process.exitCode = code || 0;
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
