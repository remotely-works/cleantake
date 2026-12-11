import { copyFile, cp, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { profile } from "../profile.mjs";

const html = value => String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const fps = 30;
const endFrames = 3 * fps;
const voiceOffset = 0.1;

/**
 * Choose what the end card asks of the viewer.
 * A brand with a call-to-action line supplies it with its link or commands. Otherwise the repository's built-in card applies.
 */
export function callToAction(context, brand = null) {
  if (brand?.cta.line) return { kind: "brand", title: brand.cta.line, line: "", commands: brand.cta.commands, evidence: "The repository's Cloud brand" };
  if (context.repository === "remotely-works/cleantake") return {
    kind: "update", title: "Update cleantake", line: "Get this change in Claude Code, then restart it.",
    commands: ["claude plugin marketplace update cleantake", "claude plugin update cleantake@cleantake"],
    evidence: "AGENTS.md § Videos made in this repository",
  };
  return { kind: "review", title: `Review PR #${context.number}`, line: context.title, commands: [context.url], evidence: "The pinned pull request URL" };
}

const sharedCss = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1920px; height: 1080px; overflow: hidden; background: var(--ground, #fff); color: var(--ink, #1f2328); font-family: var(--text, Inter, sans-serif); }
.scene-root { position: relative; width: 1920px; height: 1080px; background: var(--ground, #fff); color: var(--ink, #1f2328); overflow: hidden; }
.header { position: absolute; left: 192px; right: 192px; top: 90px; display: flex; justify-content: space-between; align-items: center; font-size: 28px; color: var(--muted, #59636e); }
.header img { width: 48px; height: 48px; border-radius: 10px; }
h1 { position: absolute; left: 192px; right: 192px; top: 162px; margin: 0; font-family: var(--display, Inter, sans-serif); font-weight: 600; font-size: 76px; line-height: 1.06; letter-spacing: -2px; }
.message { position: absolute; left: 192px; right: 192px; top: 330px; margin: 0; font-size: 34px; line-height: 1.4; color: var(--muted, #45505e); }
.panel { position: absolute; left: 192px; right: 192px; top: 448px; border: 2px solid var(--border, #d8dee4); border-radius: 16px; background: var(--surface2, #f6f8fa); padding: 26px 34px 30px; overflow: hidden; }
.path { font-family: var(--mono, monospace); font-size: 28px; line-height: 1.2; color: var(--muted, #59636e); overflow-wrap: anywhere; }
.row { position: relative; margin-top: 22px; padding: 10px 18px 10px 64px; border-radius: 10px; }
.row::before { position: absolute; left: 22px; top: 10px; font-family: var(--mono, monospace); font-size: 30px; line-height: 1.5; font-weight: 600; }
.row.removed { background: #ffebe9; }
.row.removed::before { content: "\\2212"; color: #cf222e; }
.row.added { background: #dafbe1; }
.row.added::before { content: "+"; color: #1a7f37; }
.row.quote { padding-left: 18px; }
.band { position: absolute; inset: 0; border-radius: 10px; background: var(--accent-tint, #ddf4ff); transform-origin: left center; }
.strike { position: absolute; left: 64px; right: 18px; top: 50%; height: 3px; background: #cf222e; transform-origin: left center; }
code { position: relative; display: block; font-family: var(--mono, monospace); font-size: 30px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; color: #14273e; }
.comparison { position: absolute; top: 460px; left: 192px; right: 192px; display: grid; grid-template-columns: 1fr 1fr; gap: 30px; }
.comparison div { border-top: 5px solid var(--border, #d8dee4); padding: 18px 12px 0 0; }
.comparison div:last-child { border-color: var(--accent, #1a7f37); }
.comparison small { display: block; font-size: 24px; color: var(--muted, #59636e); margin-bottom: 12px; }
.comparison strong { display: block; font: 600 42px/1.16 var(--display, sans-serif); }

`;

const statementCss = `
.title { top: 250px; font-size: 96px; letter-spacing: -3px; }
.message { top: 470px; font-size: 46px; line-height: 1.35; color: #303943; }
.message .w { color: #7d8590; }
`;

export function sceneShot(item) {
  if (item.capture) return "capture";
  if (item.uiHtml) return 'reconstruction';
  if (item.illustration) return 'illustration';
  if (item.terminal) return 'terminal';
  if (item.before && item.after) return "comparison";
  if (item.removedLine || item.addedLine) return "diff";
  if (item.codeQuote) return "quote";
  return "statement";
}

function panel(id, item, shot) {
  if (shot === "statement") return "";
  if (shot === 'reconstruction') return `<figure style="position:absolute;left:160px;top:270px;width:1600px"><img width="1600" height="580" data-ui-html="${html(item.uiHtml)}" alt="${html(item.message)}"><figcaption style="margin-top:12px;font-size:26px">UI reconstruction · ${html(item.evidencePath)}</figcaption></figure>`;
  if (shot === 'illustration') return `<img style="position:absolute;left:160px;top:270px;width:1600px;height:560px;object-fit:contain" alt="${html(item.message)}" src="data:image/svg+xml;base64,${Buffer.from(item.illustration).toString('base64')}">`;
  if (shot === 'terminal') return `<section id="${id}-panel" class="panel" style="top:365px;background:#102927;color:#e5eee7"><small>Documented example · ${html(item.evidencePath)}</small><pre style="font:30px/1.35 var(--mono,monospace);white-space:pre-wrap"><b>$ <span id="${id}-input"></span></b>\n<span id="${id}-stdout"></span></pre></section>`;
  if (shot === "comparison") return `<div id="${id}-panel" class="comparison"><div><small>Before</small><strong>${html(item.before)}</strong></div><div><small>Now</small><strong>${html(item.after)}</strong></div></div>`;
  const rows = shot === "quote"
    ? `<div id="${id}-row" class="row quote"><div id="${id}-band" class="band"></div><code id="${id}-code">${html(item.codeQuote)}</code></div>`
    : [
      item.removedLine ? `<div id="${id}-removed" class="row removed"><code>${html(item.removedLine)}</code><div id="${id}-strike" class="strike"></div></div>` : "",
      item.addedLine ? `<div id="${id}-added" class="row added"><code>${html(item.addedLine)}</code></div>` : "",
    ].join("");
  return `<div id="${id}-panel" class="panel"><div class="path">${html(item.evidencePath)}</div>${rows}</div>`;
}

function sceneHtml(context, item, index, clip) {
  const id = `s${index + 1}`;
  const shot = sceneShot(item);
  const subtitles = `<p class="nf-subtitle"><span id="${id}-caption">${html(clip.captions?.[0]?.text ?? item.narration)}</span></p>`;
  if (shot === "capture") {
    const label = item.capture === 'before' ? 'Before' : 'After';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="../styles/brand.css"><link rel="stylesheet" href="../kits/subtitles.css"><style>${sharedCss}
.capture { display: grid; grid-template-rows: auto minmax(0,1fr); gap: 20px; padding: 48px 80px 136px; }
.capture header { display: flex; align-items: baseline; gap: 28px; }
.capture header span { font-size: 32px; color: var(--muted, #59636e); }
.capture h1 { position: static; font-size: 56px; }
.capture > img { width: 100%; height: 100%; object-fit: contain; }
.capture header img { width: 48px; margin-left: auto; }
</style></head><body><div class="scene-root capture"><header><span>${label}</span><h1>${html(item.headline)}</h1><img src="../assets/cleantake.svg" alt="CleanTake"></header>
<img src="../assets/capture-${item.capture}.png" alt="${label} screenshot">
${subtitles}</div></body></html>`;
  }
  const message = shot === "statement"
    ? item.message.split(/\s+/).map(word => `<span class="w">${html(word)}</span>`).join(" ")
    : html(item.message);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="../styles/brand.css"><link rel="stylesheet" href="../kits/subtitles.css"><style>${sharedCss}${shot === "statement" ? statementCss : ""}</style></head><body>
<div id="${id}" class="scene-root">
<div class="header"><span>${html(context.repository)} · PR #${context.number}</span><img src="../assets/cleantake.svg" alt=""></div>
<h1 id="${id}-title" class="title">${html(item.headline)}</h1>
${['terminal', 'illustration', 'reconstruction'].includes(shot) ? '' : `<p id="${id}-message" class="message">${message}</p>`}
${panel(id, item, shot)}
${subtitles}
</div></body></html>`;
}

function sceneMotion(item, index, clip) {
  const id = `s${index + 1}`;
  const shot = sceneShot(item);
  const beat = Number((voiceOffset + 0.4 * clip.duration).toFixed(2));
  const wordSpan = Number((0.6 * clip.duration).toFixed(2));
  const addStart = Number((beat + (item.removedLine ? 0.35 : 0)).toFixed(2));
  return `import { clamp01, easeOut } from '../kits/motion.js';
import { terminalAt, cueAt } from '../kits/terminal.js';
export function mount(body) {
  const message = body.querySelector('#${id}-message');
  const panelEl = body.querySelector('#${id}-panel');
  const caption = body.querySelector('#${id}-caption');
  const rawCues = ${JSON.stringify(clip.captions ?? [])};
  const replica = body.querySelector('img[data-ui-html]');
  if (replica) {
    const template = body.ownerDocument.createElement('template');
    template.innerHTML = replica.dataset.uiHtml;
    const fragment = new XMLSerializer().serializeToString(template.content);
    const image = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 580"><foreignObject width="1600" height="580"><div xmlns="http://www.w3.org/1999/xhtml">' + fragment + '</div></foreignObject></svg>';
    replica.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(image);
  }
  const cues = rawCues.map((cue, i) => ({...cue, end: rawCues[i + 1]?.start ?? Infinity}));
  const take = ${JSON.stringify(item.terminal ?? null)};
  const submit = ${Math.min(1.6, clip.duration * 0.3)};
  const recording = take && {command: take.command, start: 0.1, submit, output: take.output.map((text, i) => ({at: submit + i * 0.1, text}))};
  const band = body.querySelector('#${id}-band');
  const strike = body.querySelector('#${id}-strike');
  const removedCode = body.querySelector('#${id}-removed code');
  const added = body.querySelector('#${id}-added');
  const words = [...body.querySelectorAll('#${id}-message .w')];
  return ({ time }) => {
    if (message) message.style.opacity = String(clamp01((time - 0.25) / 0.35).toFixed(3));
    if (panelEl) {
      const pU = easeOut((time - 0.35) / 0.55);
      panelEl.style.opacity = String(pU.toFixed(3));
      panelEl.style.transform = 'translateY(' + ((1 - pU) * 24).toFixed(2) + 'px)';
    }
    if (recording && body.querySelector('#${id}-input')) {
      const sample = terminalAt(time, recording);
      body.querySelector('#${id}-input').textContent = sample.input;
      body.querySelector('#${id}-stdout').textContent = sample.lines.join('\\n');
    }
    const cue = cueAt(time - ${voiceOffset}, cues);
    if (cue && caption.textContent !== cue.text) caption.textContent = cue.text;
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

function endingHtml(context, brand) {
  const cta = callToAction(context, brand);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="../styles/brand.css"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1920px; height: 1080px; overflow: hidden; background: var(--ground, #fff); color: var(--ink, #1f2328); font-family: var(--text, Inter, sans-serif); }
.scene-root { position: relative; width: 1920px; height: 1080px; background: var(--ground, #fff); color: var(--ink, #1f2328); }
.identity { position: absolute; left: 192px; top: 136px; display: flex; align-items: center; gap: 20px; font-size: 28px; color: var(--muted, #59636e); }
.identity img { width: 64px; height: 64px; border-radius: 12px; }
.action { position: absolute; left: 192px; right: 192px; top: 250px; }
h1 { margin: 0; font-family: var(--display, Inter, sans-serif); font-size: 96px; line-height: 1.03; letter-spacing: -3px; font-weight: 600; }
.brand h1 { font-size: 72px; line-height: 1.08; letter-spacing: -2px; }
.line { margin: 41px 0 0; font-size: 40px; line-height: 1.35; color: var(--muted, #45505e); }
.commands { margin-top: 76px; border: 2px solid var(--border, #d8dee4); border-radius: 16px; background: var(--surface2, #f6f8fa); padding: 30px 36px; }
code { display: block; font-family: var(--mono, monospace); font-size: 36px; line-height: 1.6; color: #14273e; overflow-wrap: anywhere; }
.signoff { position: absolute; left: 192px; right: 192px; bottom: 96px; margin: 0; font-size: 28px; color: var(--muted, #59636e); }
</style></head><body><div id="end" class="scene-root">
<div class="identity"><img src="../assets/cleantake.svg" alt=""><span>${html(context.repository)} · PR #${context.number}</span></div>
<div class="action ${cta.kind}"><h1 id="end-title">${html(cta.title)}</h1>${cta.line ? `<p id="end-line" class="line">${html(cta.line)}</p>` : ""}
${cta.commands.length ? `<div id="end-commands" class="commands">${cta.commands.map(command => `<code>${html(command)}</code>`).join("")}</div>` : ""}</div>
${brand?.footerLine ? `<p id="end-signoff" class="signoff">${html(brand.footerLine)}</p>` : ""}
</div></body></html>`;
}

export async function compose(project, context, plan, clips, selectedProfile = profile, brand = null) {
  await mkdir(join(project, "scenes"), { recursive: true });
  await mkdir(join(project, "edit"), { recursive: true });
  await cp(new URL('../../plugin/skills/cleantake/kits/', import.meta.url), join(project, 'kits'), { recursive: true });

  await writeFile(join(project, "scenes/cover.html"), coverHTML(context, plan, selectedProfile, brand));
  await writeFile(join(project, "scenes/end.html"), themed(endingHtml(context, brand), selectedProfile.theme));
  const scenes = [{ id: "cover", src: "scenes/cover.html", duration: 1 }];
  const audio = [];

  for (const [index, item] of plan.scenes.entries()) {
    const id = `s${index + 1}`;
    const voiceFrames = Math.ceil(clips[index].duration * fps);
    const voiceStart = Math.round(voiceOffset * fps);
    const sceneFrames = voiceStart + voiceFrames + 3;
    await writeFile(join(project, `scenes/${id}.html`), themed(sceneHtml(context, item, index, clips[index]), selectedProfile.theme));
    await writeFile(join(project, `scenes/${id}-motion.js`), sceneMotion(item, index, clips[index]));
    scenes.push({ id, src: `scenes/${id}.html`, motion: `scenes/${id}-motion.js`, duration: sceneFrames });
    audio.push({
      src: clips[index].src,
      scene: id,
      at: voiceStart,
      duration: voiceFrames,
    });
  }

  scenes.push({
    id: "end",
    src: "scenes/end.html",
    duration: endFrames,
  });

  await copyFile(new URL('./film-player.js', import.meta.url), join(project, 'film-player.js'));
  await writeFile(join(project, 'film.html'), `<!doctype html><meta charset="utf-8"><title>${html(plan.title)}</title><style>*{margin:0;border:0}iframe{display:block;width:100vw;height:100vh}</style><iframe title="Film scene"></iframe><script type="module" src="./film-player.js"></script>`);
  await writeFile(
    join(project, "edit/shot-plan.json"),
    JSON.stringify({ size: [1920, 1080], fps, scenes, audio }, null, 2) + "\n",
  );
  return scenes.reduce((frames, scene) => frames + scene.duration, 0) / fps;
}

/** Wrap the planner's key words of the title in the brand's underline, when the brand has one. */
function markedTitle(plan, brand) {
  const at = brand?.colors.titleUnderline && plan.titleMark ? plan.title.indexOf(plan.titleMark) : -1;
  if (at < 0) return html(plan.title);
  return `${html(plan.title.slice(0, at))}<span class="mark">${html(plan.titleMark)}</span>${html(plan.title.slice(at + plan.titleMark.length))}`;
}

export function coverHTML(context, plan, selectedProfile = profile, brand = null) {
  return themed(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${html(plan.title)}</title><link rel="stylesheet" href="../styles/brand.css"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1920px; height: 1080px; overflow: hidden; background: var(--ground, #fff); color: var(--ink, #1f2328); font-family: var(--text, Inter, sans-serif); }
#cover { width: 1920px; height: 1080px; background: var(--ground, #fff); color: var(--ink, #1f2328); position: relative; }
.identity { position: absolute; left: 192px; top: 136px; display: flex; align-items: center; gap: 20px; font-size: 28px; color: var(--muted, #59636e); }
.identity img { width: 64px; height: 64px; border-radius: 12px; }
h1 { position: absolute; left: 192px; right: 192px; top: 286px; font-family: var(--display, Inter, sans-serif); font-size: 104px; line-height: 1.03; font-weight: 600; letter-spacing: -3px; margin: 0; }
p { position: absolute; left: 192px; right: 192px; top: 698px; font-size: 32px; line-height: 1.4; margin: 0; color: var(--muted, #45505e); }
.mark { background: linear-gradient(transparent 62%, var(--title-underline) 62%, var(--title-underline) 92%, transparent 92%); }
</style></head><body><div id="cover"><div class="identity"><img src="../assets/cleantake.svg" alt=""><span>${html(context.repository)} · PR #${context.number}</span></div><h1>${markedTitle(plan, brand)}</h1><p>${html(plan.subtitle)}</p></div></body></html>`, selectedProfile.theme);
}

function themed(source, theme) {
  if (theme !== "dark") return source;
  const colors = { "#fff": "#0d1117", "#1f2328": "#f0f6fc", "#59636e": "#b1bac4", "#45505e": "#b1bac4", "#d8dee4": "#30363d", "#f6f8fa": "#161b22", "#ffebe9": "#4a1b20", "#cf222e": "#ff7b72", "#dafbe1": "#123c2a", "#1a7f37": "#7ee787", "#ddf4ff": "#1f3a52", "#14273e": "#f0f6fc", "#303943": "#e6edf3", "#7d8590": "#8b949e", "#d0d7de": "#656d76" };
  return source.replace(/<(style)([^>]*)>([\s\S]*?)<\/\1>/g, (_, tag, attributes, contents) =>
    `<${tag}${attributes}>${contents.replace(/#[a-f0-9]{6}\b|#[a-f0-9]{3}\b/gi, color => colors[color.toLowerCase()] ?? color)}</${tag}>`);
}
