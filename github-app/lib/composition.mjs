import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { profile } from "../profile.mjs";
import { sceneSecondsFor } from "../src/video-request.mjs";

const html = value => String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const fps = 30;
const openingSeconds = 3;
const endSeconds = 4;
export const voiceOffset = 0.8;

export function callToAction(context) {
  if (context.repository === "remotely-works/cleantake") return {
    kind: "update", title: "Update cleantake", line: "Get this change in Claude Code, then restart it.",
    commands: ["claude plugin marketplace update cleantake", "claude plugin update cleantake@cleantake"],
    evidence: "AGENTS.md § Videos made in this repository",
  };
  return { kind: "review", title: `Review PR #${context.number}`, line: context.title, commands: [context.url], evidence: "The pinned pull request URL" };
}

const sharedCss = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1920px; height: 1080px; overflow: hidden; background: #fff; color: #1f2328; font-family: var(--text, Inter, sans-serif); }
.scene-root { position: relative; width: 1920px; height: 1080px; background: #fff; color: #1f2328; overflow: hidden; }
.header { position: absolute; left: 192px; right: 192px; top: 90px; display: flex; justify-content: space-between; align-items: center; font-size: 28px; color: #59636e; }
.header img { width: 48px; height: 48px; border-radius: 10px; }
h1 { position: absolute; left: 192px; right: 192px; top: 162px; margin: 0; font-family: var(--display, Inter, sans-serif); font-weight: 600; font-size: 76px; line-height: 1.06; letter-spacing: -2px; }
.message { position: absolute; left: 192px; right: 192px; top: 330px; margin: 0; font-size: 34px; line-height: 1.4; color: #45505e; }
.panel { position: absolute; left: 192px; right: 192px; top: 448px; border: 2px solid #d8dee4; border-radius: 16px; background: #f6f8fa; padding: 26px 34px 30px; overflow: hidden; }
.path { font-family: var(--mono, monospace); font-size: 28px; line-height: 1.2; color: #59636e; overflow-wrap: anywhere; }
.row { position: relative; margin-top: 22px; padding: 10px 18px 10px 64px; border-radius: 10px; }
.row::before { position: absolute; left: 22px; top: 10px; font-family: var(--mono, monospace); font-size: 30px; line-height: 1.5; font-weight: 600; }
.row.removed { background: #ffebe9; }
.row.removed::before { content: "\\2212"; color: #cf222e; }
.row.added { background: #dafbe1; }
.row.added::before { content: "+"; color: #1a7f37; }
.row.quote { padding-left: 18px; }
.band { position: absolute; inset: 0; border-radius: 10px; background: #ddf4ff; transform-origin: left center; }
.strike { position: absolute; left: 64px; right: 18px; top: 50%; height: 3px; background: #cf222e; transform-origin: left center; }
code { position: relative; display: block; font-family: var(--mono, monospace); font-size: 30px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; color: #14273e; }
.caption { position: absolute; left: 224px; right: 224px; top: 846px; margin: 0; font-size: 30px; line-height: 1.45; color: #303943; }
.video-progress { position: absolute; left: 0; right: 0; bottom: 0; height: 6px; z-index: 30; background: #d8dee4; }
.progress-fill { width: 100%; height: 100%; background: #303943; transform-origin: left center; }
`;

const statementCss = `
.title { top: 250px; font-size: 96px; letter-spacing: -3px; }
.message { top: 470px; font-size: 46px; line-height: 1.35; color: #303943; }
.message .w { color: #7d8590; }
`;

export function sceneShot(item) {
  if (item.removedLine || item.addedLine) return "diff";
  if (item.codeQuote) return "quote";
  return "statement";
}

function panel(id, item, shot) {
  if (shot === "statement") return "";
  const rows = shot === "quote"
    ? `<div id="${id}-row" class="row quote"><div id="${id}-band" class="band"></div><code id="${id}-code">${html(item.codeQuote)}</code></div>`
    : [
      item.removedLine ? `<div id="${id}-removed" class="row removed"><code>${html(item.removedLine)}</code><div id="${id}-strike" class="strike"></div></div>` : "",
      item.addedLine ? `<div id="${id}-added" class="row added"><code>${html(item.addedLine)}</code></div>` : "",
    ].join("");
  return `<div id="${id}-panel" class="panel"><div class="path">${html(item.evidencePath)}</div>${rows}</div>`;
}

function sceneHtml(context, item, index) {
  const id = `s${index + 1}`;
  const shot = sceneShot(item);
  const message = shot === "statement"
    ? item.message.split(/\s+/).map(word => `<span class="w">${html(word)}</span>`).join(" ")
    : html(item.message);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="../styles/brand.css"><style>${sharedCss}${shot === "statement" ? statementCss : ""}</style></head><body>
<div id="${id}" class="scene-root">
<div class="header"><span>${html(context.repository)} · PR #${context.number}</span><img src="../assets/cleantake.svg" alt=""></div>
<h1 id="${id}-title" class="title">${html(item.headline)}</h1>
<p id="${id}-message" class="message">${message}</p>
${panel(id, item, shot)}
<p id="${id}-caption" class="caption">${html(item.narration)}</p>
<div class="video-progress"><div class="progress-fill"></div></div>
</div></body></html>`;
}

function sceneMotion(item, index, clip, totalFrames) {
  const id = `s${index + 1}`;
  const shot = sceneShot(item);
  const beat = Number((voiceOffset + 0.4 * clip.duration).toFixed(2));
  const wordSpan = Number((0.6 * clip.duration).toFixed(2));
  const addStart = Number((beat + (item.removedLine ? 0.35 : 0)).toFixed(2));
  return `const clamp01 = v => Math.max(0, Math.min(1, v));
const easeOut = t => 1 - Math.pow(1 - clamp01(t), 3);
export function mount(body) {
  const title = body.querySelector('#${id}-title');
  const message = body.querySelector('#${id}-message');
  const panelEl = body.querySelector('#${id}-panel');
  const caption = body.querySelector('#${id}-caption');
  const band = body.querySelector('#${id}-band');
  const strike = body.querySelector('#${id}-strike');
  const removedCode = body.querySelector('#${id}-removed code');
  const added = body.querySelector('#${id}-added');
  const words = [...body.querySelectorAll('#${id}-message .w')];
  const bar = body.querySelector('.progress-fill');
  return ({ frame, time }) => {
    if (bar) bar.style.transform = 'scaleX(' + Math.min(1, frame / Math.max(1, ${totalFrames} - 1)).toFixed(4) + ')';
    const tU = easeOut((time - 0.1) / 0.25);
    title.style.opacity = String(tU.toFixed(3));
    message.style.opacity = String(clamp01((time - 0.25) / 0.35).toFixed(3));
    if (panelEl) {
      const pU = easeOut((time - 0.35) / 0.55);
      panelEl.style.opacity = String(pU.toFixed(3));
      panelEl.style.transform = 'translateY(' + ((1 - pU) * 24).toFixed(2) + 'px)';
    }
    caption.style.opacity = String(clamp01((time - ${voiceOffset}) / 0.3).toFixed(3));
    if (${JSON.stringify(shot)} === 'quote' && band) {
      band.style.transform = 'scaleX(' + easeOut((time - ${beat}) / 0.7).toFixed(4) + ')';
    }
    if (${JSON.stringify(shot)} === 'statement' && words.length) {
      words.forEach((word, i) => {
        const at = ${(voiceOffset + 0.2).toFixed(2)} + (i / Math.max(1, words.length)) * ${wordSpan};
        word.style.opacity = time >= at ? '1' : '0.45';
      });
    }
    if (strike) {
      const sU = easeOut((time - ${beat}) / 0.45);
      strike.style.transform = 'scaleX(' + sU.toFixed(4) + ')';
      if (removedCode) removedCode.style.opacity = String((1 - 0.55 * sU).toFixed(3));
    }
    if (added) {
      const aU = easeOut((time - ${addStart}) / 0.6);
      added.style.clipPath = 'inset(0 ' + ((1 - aU) * 100).toFixed(1) + '% 0 0)';
    }
  };
}
`;
}

function openingHtml(context, plan) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="../styles/brand.css"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1920px; height: 1080px; overflow: hidden; background: #fff; color: #1f2328; font-family: var(--text, Inter, sans-serif); }
.scene-root { position: relative; width: 1920px; height: 1080px; background: #fff; color: #1f2328; }
.identity { position: absolute; left: 192px; top: 136px; display: flex; align-items: center; gap: 20px; font-size: 28px; color: #59636e; }
.identity img { width: 64px; height: 64px; border-radius: 12px; }
h1 { position: absolute; left: 192px; right: 192px; top: 286px; margin: 0; font-family: var(--display, Inter, sans-serif); font-size: 104px; line-height: 1.03; letter-spacing: -3px; font-weight: 600; }
.agenda { position: absolute; left: 192px; top: 698px; display: flex; gap: 52px; font-size: 29px; color: #59636e; }
.video-progress { position: absolute; left: 0; right: 0; bottom: 0; height: 6px; z-index: 30; background: #d8dee4; }
.progress-fill { width: 100%; height: 100%; background: #303943; transform-origin: left center; }
</style></head><body><div id="opening" class="scene-root">
<div class="identity"><img src="../assets/cleantake.svg" alt=""><span>${html(context.repository)} · PR #${context.number}</span></div>
<h1>${html(plan.title)}</h1><div class="agenda"><span>Before</span><span>The change</span><span>Evidence</span></div>
<div class="video-progress"><div class="progress-fill"></div></div>
</div></body></html>`;
}

function openingMotion(totalFrames) {
  return `export function mount(body) {
  const items = [...body.querySelectorAll('.agenda span')];
  const bar = body.querySelector('.progress-fill');
  return ({ frame, time }) => {
    if (bar) bar.style.transform = 'scaleX(' + Math.min(1, frame / Math.max(1, ${totalFrames} - 1)).toFixed(4) + ')';
    items.forEach((el, i) => { el.style.opacity = String(Math.max(0.35, Math.min(1, (time - (0.2 + i * 0.14)) / 0.3)).toFixed(3)); });
  };
}
`;
}

function endingHtml(context) {
  const cta = callToAction(context);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="../styles/brand.css"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1920px; height: 1080px; overflow: hidden; background: #fff; color: #1f2328; font-family: var(--text, Inter, sans-serif); }
.scene-root { position: relative; width: 1920px; height: 1080px; background: #fff; color: #1f2328; }
.identity { position: absolute; left: 192px; top: 136px; display: flex; align-items: center; gap: 20px; font-size: 28px; color: #59636e; }
.identity img { width: 64px; height: 64px; border-radius: 12px; }
h1 { position: absolute; left: 192px; right: 192px; top: 250px; margin: 0; font-family: var(--display, Inter, sans-serif); font-size: 96px; line-height: 1.03; letter-spacing: -3px; font-weight: 600; }
.line { position: absolute; left: 192px; right: 192px; top: 390px; margin: 0; font-size: 40px; line-height: 1.35; color: #45505e; }
.commands { position: absolute; left: 192px; right: 192px; top: 520px; border: 2px solid #d8dee4; border-radius: 16px; background: #f6f8fa; padding: 30px 36px; }
code { display: block; font-family: var(--mono, monospace); font-size: 36px; line-height: 1.6; color: #14273e; overflow-wrap: anywhere; }
.video-progress { position: absolute; left: 0; right: 0; bottom: 0; height: 6px; z-index: 30; background: #d8dee4; }
.progress-fill { width: 100%; height: 100%; background: #303943; transform-origin: left center; }
</style></head><body><div id="end" class="scene-root">
<div class="identity"><img src="../assets/cleantake.svg" alt=""><span>${html(context.repository)} · PR #${context.number}</span></div>
<h1 id="end-title">${html(cta.title)}</h1><p id="end-line" class="line">${html(cta.line)}</p>
<div id="end-commands" class="commands">${cta.commands.map(command => `<code>${html(command)}</code>`).join("")}</div>
<div class="video-progress"><div class="progress-fill"></div></div>
</div></body></html>`;
}

function endingMotion(totalFrames) {
  return `const clamp01 = v => Math.max(0, Math.min(1, v));
const easeOut = t => 1 - Math.pow(1 - clamp01(t), 3);
export function mount(body) {
  const title = body.querySelector('#end-title');
  const line = body.querySelector('#end-line');
  const commands = body.querySelector('#end-commands');
  const bar = body.querySelector('.progress-fill');
  return ({ frame, time }) => {
    if (bar) bar.style.transform = 'scaleX(' + Math.min(1, frame / Math.max(1, ${totalFrames} - 1)).toFixed(4) + ')';
    title.style.opacity = String(easeOut((time - 0.1) / 0.25).toFixed(3));
    line.style.opacity = String(clamp01((time - 0.25) / 0.3).toFixed(3));
    const cU = easeOut((time - 0.35) / 0.55);
    commands.style.opacity = String(cU.toFixed(3));
    commands.style.transform = 'translateY(' + ((1 - cU) * 24).toFixed(2) + 'px)';
  };
}
`;
}

/**
 * Write the Nanoframes film (`film.mjs`, `edit/shot-plan.json`, `scenes/*.html`, `scenes/*-motion.js`).
 * Returns the resolved scene slot length in seconds.
 */
export async function compose(project, context, plan, clips, selectedProfile = profile) {
  const sceneSeconds = sceneSecondsFor(selectedProfile.duration, clips.map(clip => clip.duration));
  const openingFrames = Math.round(openingSeconds * fps);
  const sceneFrames = Math.round(sceneSeconds * fps);
  const endFrames = Math.round(endSeconds * fps);
  const totalFrames = openingFrames + plan.scenes.length * sceneFrames + endFrames;

  await mkdir(join(project, "scenes"), { recursive: true });
  await mkdir(join(project, "edit"), { recursive: true });

  await writeFile(join(project, "scenes/cover.html"), coverHTML(context, plan, selectedProfile));
  await writeFile(join(project, "scenes/opening.html"), themed(openingHtml(context, plan), selectedProfile.theme));
  await writeFile(join(project, "scenes/opening-motion.js"), openingMotion(totalFrames));
  await writeFile(join(project, "scenes/end.html"), themed(endingHtml(context), selectedProfile.theme));
  await writeFile(join(project, "scenes/end-motion.js"), endingMotion(totalFrames));

  const scenes = [
    { id: "cover", src: "scenes/cover.html", duration: 1 },
    { id: "opening", after: "cover", src: "scenes/opening.html", motion: "scenes/opening-motion.js", duration: openingFrames - 1, poses: { title: 0 } },
  ];
  const audio = [];

  for (const [index, item] of plan.scenes.entries()) {
    const id = `s${index + 1}`;
    const prev = index === 0 ? "opening" : `s${index}`;
    await writeFile(join(project, `scenes/${id}.html`), themed(sceneHtml(context, item, index), selectedProfile.theme));
    await writeFile(join(project, `scenes/${id}-motion.js`), sceneMotion(item, index, clips[index], totalFrames));
    scenes.push({ id, after: prev, src: `scenes/${id}.html`, motion: `scenes/${id}-motion.js`, duration: sceneFrames, poses: { beat: 0 } });
    audio.push({
      src: clips[index].src,
      scene: id,
      at: Math.round(voiceOffset * fps),
      duration: Math.max(1, Math.round(clips[index].duration * fps)),
      gain: 1,
    });
  }

  scenes.push({
    id: "end",
    after: `s${plan.scenes.length}`,
    src: "scenes/end.html",
    motion: "scenes/end-motion.js",
    duration: endFrames,
    poses: { cta: 0 },
  });

  await writeFile(
    join(project, "film.mjs"),
    `import { readFileSync } from 'node:fs';\nexport default JSON.parse(readFileSync(new URL('./edit/shot-plan.json', import.meta.url), 'utf8'));\n`,
  );
  await writeFile(
    join(project, "edit/shot-plan.json"),
    JSON.stringify({ size: [1920, 1080], fps, scenes, audio }, null, 2) + "\n",
  );
  return sceneSeconds;
}

export function coverHTML(context, plan, selectedProfile = profile) {
  return themed(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${html(plan.title)}</title><link rel="stylesheet" href="../styles/brand.css"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1920px; height: 1080px; overflow: hidden; background: #fff; color: #1f2328; font-family: var(--text, Inter, sans-serif); }
#cover { width: 1920px; height: 1080px; background: #fff; color: #1f2328; position: relative; }
.identity { position: absolute; left: 192px; top: 136px; display: flex; align-items: center; gap: 20px; font-size: 28px; color: #59636e; }
.identity img { width: 64px; height: 64px; border-radius: 12px; }
h1 { position: absolute; left: 192px; right: 192px; top: 286px; font-family: var(--display, Inter, sans-serif); font-size: 104px; line-height: 1.03; font-weight: 600; letter-spacing: -3px; margin: 0; }
p { position: absolute; left: 192px; right: 192px; top: 698px; font-size: 32px; line-height: 1.4; margin: 0; color: #45505e; }
</style></head><body><div id="cover"><div class="identity"><img src="../assets/cleantake.svg" alt=""><span>${html(context.repository)} · PR #${context.number}</span></div><h1>${html(plan.title)}</h1><p>${html(plan.subtitle)}</p></div></body></html>`, selectedProfile.theme);
}

function themed(source, theme) {
  if (theme !== "dark") return source;
  const colors = { "#fff": "#0d1117", "#1f2328": "#f0f6fc", "#59636e": "#b1bac4", "#45505e": "#b1bac4", "#d8dee4": "#30363d", "#f6f8fa": "#161b22", "#ffebe9": "#4a1b20", "#cf222e": "#ff7b72", "#dafbe1": "#123c2a", "#1a7f37": "#7ee787", "#ddf4ff": "#1f3a52", "#14273e": "#f0f6fc", "#303943": "#e6edf3", "#7d8590": "#8b949e", "#d0d7de": "#656d76" };
  return source.replace(/<(style)([^>]*)>([\s\S]*?)<\/\1>/g, (_, tag, attributes, contents) =>
    `<${tag}${attributes}>${contents.replace(/#[a-f0-9]{6}\b|#[a-f0-9]{3}\b/gi, color => colors[color.toLowerCase()] ?? color)}</${tag}>`);
}
