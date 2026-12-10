import { execFileSync } from "node:child_process";
import { copyFile, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const metadata = JSON.parse(await readFile(path.join(root, "plugin/manifest.json"), "utf8"));
const allTargets = ["claude", "codex", "pi"];
const args = process.argv.slice(2);
const check = args[0] === "--check" && args.length === 1;
let targets = allTargets;
if (args.length && !check) {
  if (args.length !== 2 || args[0] !== "--target" || !allTargets.includes(args[1])) {
    console.error("usage: node scripts/build-plugins.mjs [--target claude|codex|pi | --check]");
    process.exit(2);
  }
  targets = [args[1]];
}

function claudeManifest() {
  return metadata;
}

function codexManifest() {
  const { name, version, description, author, homepage, repository, license, keywords } = metadata;
  return { name, version, description, author, homepage, repository, license, keywords, skills: "./skills/" };
}

function piManifest() {
  const { name, version, description, author, homepage, repository, license, keywords } = metadata;
  return {
    name, version, description, author, homepage, repository, license,
    keywords: [...keywords, "pi-package"],
    pi: { skills: ["./skills"], extensions: [], prompts: [], themes: [] },
  };
}

function claudeMarketplace() {
  return {
    name: metadata.name,
    owner: metadata.author,
    description: "Video creation for any repository, versioned and updated as one plugin.",
    plugins: [{
      name: metadata.name, source: "./plugin", description: metadata.description,
      homepage: metadata.homepage, license: metadata.license,
    }],
  };
}

function codexMarketplace() {
  return {
    name: metadata.name,
    plugins: [{
      name: metadata.name,
      source: { source: "local", path: "./plugin" },
      policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
      category: "Productivity",
    }],
  };
}

const adapters = {
  "plugin/.claude-plugin/plugin.json": json(claudeManifest()),
  "plugin/.codex-plugin/plugin.json": json(codexManifest()),
  ".claude-plugin/marketplace.json": json(claudeMarketplace()),
  ".agents/plugins/marketplace.json": json(codexMarketplace()),
};

async function write(relative, content) {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

for (const [file, content] of Object.entries(adapters)) {
  if (check) {
    const actual = await readFile(path.join(root, file), "utf8").catch(() => null);
    if (actual !== content) {
      throw new Error(`Generated adapter is stale: ${file}. Run npm run build:plugins.`);
    }
  } else {
    await write(file, content);
  }
}
if (check) {
  console.log("PASS generated repository adapters match plugin/manifest.json");
  process.exit(0);
}

// Git's file list excludes installed dependencies and ignored local data. Sort it so
// every target copies the same reviewed source, including new non-ignored files.
const sharedSkills = ["cleantake", "cleantake-setup"];
const files = execFileSync("git", [
  "ls-files", "--cached", "--others", "--exclude-standard", "-z",
  ...sharedSkills.map(name => `plugin/skills/${name}`),
], { cwd: root, encoding: "utf8" }).split("\0").filter((file) => file && existsSync(path.join(root, file))).sort();
for (const name of sharedSkills) {
  if (!files.includes(`plugin/skills/${name}/SKILL.md`)) throw new Error(`Missing shared skill: ${name}`);
}
for (const file of files) {
  if (/(^|\/)(node_modules|__pycache__|\.env[^/]*|\.DS_Store)(\/|$)|\.(pyc|pem)$/.test(file)) {
    throw new Error(`Refusing to package local data: ${file}`);
  }
  if (!(await lstat(path.join(root, file))).isFile()) {
    throw new Error(`Package source must be a regular file, not a link or directory: ${file}`);
  }
}

async function writeTargetAdapter(target, output, packageRoot) {
  if (target === "pi") {
    await write(path.join(packageRoot, "package.json"), json(piManifest()));
    return;
  }
  const folder = target === "claude" ? ".claude-plugin" : ".codex-plugin";
  const manifest = target === "claude" ? claudeManifest() : codexManifest();
  const catalog = target === "claude" ? ".claude-plugin" : ".agents/plugins";
  const marketplace = target === "claude" ? claudeMarketplace() : codexMarketplace();
  await write(path.join(packageRoot, folder, "plugin.json"), json(manifest));
  await write(path.join(output, catalog, "marketplace.json"), json(marketplace));
  if (target === "claude") {
    for (const command of ["cleantake.md", "make.md"]) {
      await write(path.join(packageRoot, "commands", command),
        await readFile(path.join(root, "plugin/commands", command), "utf8"));
    }
  }
}

/** Replace only the named dist target. Shared skill files are copied without rewriting. */
async function build(target) {
  const output = path.join("dist", target);
  await rm(path.join(root, output), { recursive: true, force: true });
  const packageRoot = target === "pi" ? output : path.join(output, "plugin");
  for (const source of [...files, "plugin/CONTRACT.md"]) {
    const destination = path.join(root, packageRoot, path.relative("plugin", source));
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(root, source), destination);
  }
  await copyFile(path.join(root, "LICENSE"), path.join(root, packageRoot, "LICENSE"));
  await writeTargetAdapter(target, output, packageRoot);
  console.log(`${target}: ${output} (${metadata.version}; ${files.length} shared skill files)`);
}

for (const target of targets) await build(target);
