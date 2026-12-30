import { execFileSync } from "node:child_process";
import { copyFile, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dependencyArchive, revision } from "../plugin/nanoframes.mjs";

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
    pi: { skills: ["./skills"], extensions: ["./pi.ts"], prompts: [], themes: [] },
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

const sharedSkill = "plugin/skills/cleantake";
const commonFiles = ["plugin/manifest.json", "plugin/updates.mjs", "plugin/nanoframes.lock", "plugin/nanoframes.mjs"];
const clientFiles = { claude: "plugin/hooks/hooks.json", codex: "plugin/hooks/hooks.json", pi: "plugin/pi.ts" };
const files = execFileSync("git", [
  "ls-files", "--cached", "--others", "--exclude-standard", "-z",
  sharedSkill, ...commonFiles, ...Object.values(clientFiles),
], { cwd: root, encoding: "utf8" }).split("\0").filter((file) => file && existsSync(path.join(root, file))).sort();
for (const required of [...commonFiles, ...Object.values(clientFiles)]) {
  if (!files.includes(required)) throw new Error(`Missing plugin file: ${required}`);
}
for (const file of files) {
  if (/(^|\/)(node_modules|__pycache__|\.env[^/]*|\.DS_Store)(\/|$)|\.(pyc|pem)$/.test(file)) {
    throw new Error(`Refusing to package local data: ${file}`);
  }
  if (!(await lstat(path.join(root, file))).isFile()) {
    throw new Error(`Package source must be a regular file, not a link or directory: ${file}`);
  }
}

for (const required of [
  "SKILL.md", "tools.md", "sharing.md", "update.md", "scripts/film.py", "scripts/cloud.py", "scripts/projects.py", "scripts/blob_cache.py",
  "motion.mjs", "motion-packs.json", "pr-film.md",
]) {
  if (!files.includes(`${sharedSkill}/${required}`)) {
    throw new Error(`Missing plugin file: ${sharedSkill}/${required}. Restore it or check the Git ignore rules.`);
  }
}
const archive = dependencyArchive();
if (check) {
  console.log(`PASS generated adapters match plugin/manifest.json and Nanoframes ${revision} is installed`);
  process.exit(0);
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
}

/** Replace only the named dist target. Shared skill files are copied without rewriting. */
async function build(target) {
  const output = path.join("dist", target);
  await rm(path.join(root, output), { recursive: true, force: true });
  const packageRoot = target === "pi" ? output : path.join(output, "plugin");
  const sources = files.filter(file => file.startsWith(`${sharedSkill}/`) || commonFiles.includes(file) || file === clientFiles[target]);
  for (const source of sources) {
    const destination = path.join(root, packageRoot, path.relative("plugin", source));
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(root, source), destination);
  }
  await copyFile(archive, path.join(root, packageRoot, `nanoframes-${revision}.tar.gz`));
  await copyFile(path.join(root, "LICENSE"), path.join(root, packageRoot, "LICENSE"));
  await writeTargetAdapter(target, output, packageRoot);
  console.log(`${target}: ${output} (${metadata.version}; ${sources.length} package files)`);
}

for (const target of targets) await build(target);
