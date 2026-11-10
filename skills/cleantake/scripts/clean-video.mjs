import { spawn } from "node:child_process";
import { resolve } from "node:path";
const [command = "list", ...args] = process.argv.slice(2);
const origin = process.env.FLASK_URL || "http://127.0.0.1:5292";
async function api(path, body) {
  const response = await fetch(origin + "/api/editor/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "clean_video request failed");
  return result;
}
try {
  if (command === "capabilities")
    console.log(JSON.stringify(await api("capabilities"), null, 2));
  else if (command === "list")
    console.log(JSON.stringify(await api("projects"), null, 2));
  else if (command === "open" || command === "register") {
    const project = await api("projects", {
      directory: resolve(args[0] || "."),
      name: args[1],
    });
    const url = origin + "/projects/" + project.id;
    console.log(url);
    if (command === "open" && !args.includes("--no-open"))
      spawn(process.platform === "darwin" ? "open" : "xdg-open", [url], {
        stdio: "ignore",
      }).unref();
  } else if (command === "context") {
    console.log(JSON.stringify(await api("projects/" + args[0]), null, 2));
  } else if (command === "run") {
    console.log(
      JSON.stringify(
        await api("projects/" + args[0] + "/run", {
          text: args.slice(1).join(" "),
        }),
      ),
    );
  } else if (
    command === "cancel" ||
    command === "export" ||
    command === "clipboard"
  ) {
    console.log(
      JSON.stringify(await api("projects/" + args[0] + "/" + command, {})),
    );
  } else {
    throw new Error(
      "Use list, capabilities, open <directory>, register <directory>, context <id>, run <id> <instruction>, cancel <id>, export <id>, or clipboard <id>",
    );
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
