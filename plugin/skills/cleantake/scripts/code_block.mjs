#!/usr/bin/env node
/**
 * Fill an installed `code-*` catalog block with real code.
 *
 * Usage:
 *   node code_block.mjs <compositions/code-highlight.html> --lang python --code before.py [--code after.py]
 *        [--line 3] [--duration 5] [--seq feature] [--title skills/cleantake/scripts/video_project.py]
 *
 * Bakes Shiki tokens (github-dark, the blocks' built-in theme) for each `--code` file into the block's
 * `window.__TOKENS`, keys matching tokens across states for `code-diff` and `code-morph`, and sets
 * `window.__BLOCK.seq`, `.line`, and `.duration`. `--title` replaces the editor window's demo file name with the real
 * path. Code is read verbatim from the files.
 */
import { readFile, writeFile } from "node:fs/promises";
import { createHighlighter } from "shiki";
import { codeToKeyedTokens, syncTokenKeys } from "@shikijs/magic-move/core";

const THEME = "github-dark";

/** Parse `--name value` pairs; `--code` may repeat. */
function parse(argv) {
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
    throw new Error("usage: code_block.mjs <block.html> --lang <lang> --code <file> [--code <file>] [--line N] [--duration S] [--seq name] [--title path]");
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
const fields = blockFields(source);
const block = { id: fields.id, effect: fields.effect, seq };
if (options.line !== undefined) block.line = Number(options.line);
block.duration = Number(options.duration || 5);
if (fields.seed !== undefined) block.seed = Number(fields.seed);
let output = assign(source, "window.__TOKENS", JSON.stringify(tokens, null, 2));
output = assign(output, "window.__BLOCK", JSON.stringify(block));
if (options.title) {
  const escaped = options.title.replace(/[&<>"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
  const filename = /(<span class="filename"\s*>)[\s\S]*?(<\/span\s*>)(?=\s*<\/)/;
  if (!filename.test(output)) throw new Error("--title: this block has no editor file name to replace");
  output = output.replace(filename, `$1<span class="accent">${escaped}</span>$2`);
}
await writeFile(options.block, output);
console.log(`${options.block}: ${states.length} state(s), ${tokens[seq].states.map(s => s.tokens.length).join("/")} tokens, block ${JSON.stringify(block)}`);
