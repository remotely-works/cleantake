#!/usr/bin/env node
/**
 * Fill an installed `code-*` catalog block with real code.
 *
 * Usage:
 *   node code_block.mjs <compositions/code-highlight.html> --lang python --code before.py [--code after.py]
 *        [--line 3] [--duration 5] [--hold 1.5] [--enter cut|fade] [--seq feature] [--title path/in/repo.ts]
 *
 * Bakes Shiki tokens (github-dark, the blocks' built-in theme) for each `--code` file into the block's
 * `window.__TOKENS`, keys matching tokens across states for `code-diff` and `code-morph`, and sets
 * `window.__BLOCK.seq` and `.line`. `--title` replaces the editor window's demo file name with the real path.
 * Code is read verbatim from the files.
 *
 * Timing: `--duration` sets the block's own length (its root `data-duration`) to the host slot; blocks stop at
 * their own length whatever the host says. `--hold` is how long the first state stays readable before the
 * change in `code-diff`, `code-highlight` and `code-scroll` (default 1.5 s; the engine waits 0.2–0.35 s). `--enter cut` (default) shows
 * the code from the first frame; `--enter fade` keeps the engine's fade up from a blank editor.
 */
import { readFile, writeFile } from "node:fs/promises";
import { createHighlighter } from "shiki";
import { codeToKeyedTokens, syncTokenKeys } from "@shikijs/magic-move/core";

const THEME = "github-dark";
const USAGE = "usage: code_block.mjs <block.html> --lang <lang> --code <file> [--code <file>] [--line N] [--duration S] [--hold S] [--enter cut|fade] [--seq name] [--title path]";

/** Parse `--name value` pairs; `--code` may repeat. */
function parse(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE);
    process.exit(0);
  }
  const [block, ...rest] = argv;
  const options = { block, code: [] };
  for (let index = 0; index < rest.length; index += 2) {
    const key = rest[index].replace(/^--/, "");
    const value = rest[index + 1];
    if (value === undefined) throw new Error(`--${key} needs a value`);
    if (key === "code") options.code.push(value);
    else options[key] = value;
  }
  if (!options.block || !options.lang || !options.code.length) {
    throw new Error(USAGE);
  }
  return options;
}

/** Return the end index of the object literal that starts at `start` (an opening brace), skipping strings. */
function objectEnd(source, start) {
  let depth = 0;
  let quote = null;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (character === "\\") index += 1;
      else if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'" || character === "`") quote = character;
    else if (character === "{") depth += 1;
    else if (character === "}" && --depth === 0) return index + 1;
  }
  throw new Error("unbalanced object literal");
}

/** Replace the object literal assigned to `name` in the block source. */
function assign(source, name, value) {
  const marker = `${name} = `;
  const at = source.indexOf(marker);
  if (at < 0) throw new Error(`${name} not found; is this an installed code-* block?`);
  const start = at + marker.length;
  return source.slice(0, start) + value + source.slice(objectEnd(source, start));
}

/** Read the existing `__BLOCK` literal's fields we must keep. */
function blockFields(source) {
  const at = source.indexOf("window.__BLOCK = ");
  const start = at + "window.__BLOCK = ".length;
  const literal = source.slice(start, objectEnd(source, start));
  const field = name => (literal.match(new RegExp(`["']?${name}["']?:\\s*["']([^"']+)["']`)) || [])[1];
  const fields = { id: field("id"), effect: field("effect"), seed: (literal.match(/["']?seed["']?:\s*(\d+)/) || [])[1] };
  if (!fields.id || !fields.effect) throw new Error("window.__BLOCK has no id or effect; reinstall the block");
  return fields;
}

const options = parse(process.argv.slice(2));
const source = await readFile(options.block, "utf8");
const codes = await Promise.all(options.code.map(path => readFile(path, "utf8").then(text => text.replace(/\n+$/, ""))));
const highlighter = await createHighlighter({ themes: [THEME], langs: [options.lang] });
const states = codes.map(code => codeToKeyedTokens(highlighter, code, { lang: options.lang, theme: THEME }));
for (let index = 1; index < states.length; index += 1) {
  const { from, to } = syncTokenKeys(states[index - 1], states[index]);
  states[index - 1] = from;
  states[index] = to;
}
const seq = options.seq || "feature";
const { bg, fg } = states[0];
const tokens = {
  [seq]: {
    lang: options.lang, theme: THEME, bg, fg,
    states: states.map(state => ({
      code: state.code,
      tokens: state.tokens.map(token => ({ key: token.key, content: token.content, color: token.color || fg, fontStyle: token.fontStyle || 0 })),
    })),
  },
};
/** Apply `--duration`, `--hold` and `--enter` to the block's own timeline; return the source and its length. */
function retime(source, options) {
  const root = source.match(/<[^>]*\bid="root"[^>]*>/);
  const declared = root && root[0].match(/data-duration="([\d.]+)"/);
  if (!declared) throw new Error("the block has no root data-duration; reinstall it");
  let output = source;
  let duration = Number(declared[1]);
  if (options.duration !== undefined) {
    duration = Number(options.duration);
    output = output.replace(root[0], root[0].replace(declared[0], `data-duration="${duration}"`));
  }
  const hold = /start \+ FADE \+ [\d.]+/;
  if (options.hold !== undefined && !hold.test(output)) throw new Error("--hold: this block has no first-state hold; it works on code-diff, code-highlight and code-scroll");
  if (hold.test(output)) output = output.replace(hold, `start + FADE + ${Number(options.hold ?? 1.5)}`);
  const enter = options.enter || "cut";
  if (!["cut", "fade"].includes(enter)) throw new Error("--enter is cut or fade");
  if (enter === "cut") {
    output = output
      .replace(/var FADE = [\d.]+;/, "var FADE = 0;")
      .replace(/var start = [\d.]+;/, "var start = 0;")
      .replace(/\s*tl\.from\("#editor", \{[^}]*\}, 0\);/, "");
  }
  return { output, duration };
}

const fields = blockFields(source);
const block = { id: fields.id, effect: fields.effect, seq };
if (options.line !== undefined) block.line = Number(options.line);
const timed = retime(source, options);
block.duration = timed.duration;
if (fields.seed !== undefined) block.seed = Number(fields.seed);
let output = assign(timed.output, "window.__TOKENS", JSON.stringify(tokens, null, 2));
output = assign(output, "window.__BLOCK", JSON.stringify(block));
if (options.title) {
  const escaped = options.title.replace(/[&<>"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
  const filename = /(<span class="filename"\s*>)[\s\S]*?(<\/span\s*>)(?=\s*<\/)/;
  if (!filename.test(output)) throw new Error("--title: this block has no editor file name to replace");
  output = output.replace(filename, `$1<span class="accent">${escaped}</span>$2`);
}
await writeFile(options.block, output);
console.log(`${options.block}: ${states.length} state(s), ${tokens[seq].states.map(s => s.tokens.length).join("/")} tokens, block ${JSON.stringify(block)}`);
