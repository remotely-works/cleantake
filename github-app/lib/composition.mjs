import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const sourcePlaceholder = "Source changes are described in this PR.";
const html = value => String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const css = `
#ROOT {position:absolute;inset:0;background:#fff;color:#1f2328;font-family:var(--text);overflow:hidden}
.header {position:absolute;left:192px;right:192px;top:94px;display:flex;justify-content:space-between;align-items:center;font-size:23px;color:#59636e}
.header img {width:44px;height:44px;border-radius:9px}
h1 {position:absolute;left:192px;right:192px;top:154px;margin:0;font-family:var(--display);font-weight:600;font-size:76px;line-height:1.06;letter-spacing:-2px}
.message {position:absolute;left:192px;right:192px;top:338px;margin:0;font-size:32px;line-height:1.4;color:#45505e}
.source {position:absolute;left:192px;right:192px;top:457px;height:310px;border:2px solid #d8dee4;border-radius:16px;background:#f6f8fa;padding:24px 32px;overflow:hidden}
.path {font-family:var(--mono);font-size:23px;line-height:1.2;color:#59636e;overflow-wrap:anywhere}
code {display:block;margin-top:35px;font-family:var(--mono);font-size:29px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;color:#14273e}
.rule {position:absolute;left:0;top:0;width:7px;height:100%;background:#2088e7}
.caption {position:absolute;left:224px;right:224px;top:818px;margin:0;font-size:30px;line-height:1.45;color:#303943}
`;

function scene(context, item, index) {
  const id = `s${index + 1}`;
  return `<template><style>${css.replace("ROOT", id)}</style>
<div id="${id}" data-composition-id="${id}" data-width="1920" data-height="1080" data-duration="11.4">
<div class="header"><span>${html(context.repository)} · PR #${context.number}</span><img src="assets/cleantake.svg" alt=""></div>
<h1 id="${id}-title">${html(item.headline)}</h1><p id="${id}-message" class="message">${html(item.message)}</p>
<div id="${id}-source" class="source"><div class="rule"></div><div class="path">${html(item.evidencePath)}</div><code id="${id}-code">${html(item.codeQuote || sourcePlaceholder)}</code></div>
<p id="${id}-caption" class="caption">${html(item.narration)}</p>
</div><script>
const tl=gsap.timeline({paused:true});
tl.fromTo('#${id}-title',{y:20,opacity:0},{y:0,opacity:1,duration:.55,ease:'power3.out'},.1);
tl.fromTo('#${id}-message',{y:14,opacity:0},{y:0,opacity:1,duration:.5,ease:'power2.out'},.65);
tl.fromTo('#${id}-source',{y:20,opacity:0},{y:0,opacity:1,duration:.6,ease:'power3.out'},1.2);
tl.fromTo('#${id}-code',{opacity:0},{opacity:1,duration:.6,ease:'none'},2.2);
tl.fromTo('#${id}-caption',{opacity:0},{opacity:1,duration:.4,ease:'none'},.8);
tl.fromTo('#${id}-source .rule',{scaleY:0},{scaleY:1,duration:7.5,ease:'none'},2.3);
window.__timelines['${id}']=tl;
</script></template>`;
}

function opening(context, plan) {
  return `<template><style>
#opening {position:absolute;inset:0;background:#fff;color:#1f2328;font-family:var(--text)}
.identity {position:absolute;left:192px;top:136px;display:flex;align-items:center;gap:20px;font-size:26px;color:#59636e}
.identity img {width:64px;height:64px;border-radius:12px}
h1 {position:absolute;left:192px;right:192px;top:286px;margin:0;font-family:var(--display);font-size:104px;line-height:1.03;letter-spacing:-3px;font-weight:600}
.agenda {position:absolute;left:192px;top:698px;display:flex;gap:52px;font-size:29px;color:#59636e}
</style><div id="opening" data-composition-id="opening" data-width="1920" data-height="1080" data-duration="3">
<div class="identity"><img src="assets/cleantake.svg" alt=""><span>${html(context.repository)} · PR #${context.number}</span></div>
<h1>${html(plan.title)}</h1><div class="agenda"><span>Before</span><span>The change</span><span>Evidence</span></div>
</div><script>const tl=gsap.timeline({paused:true});tl.fromTo('.agenda span',{y:10,opacity:0},{y:0,opacity:1,duration:.3,stagger:.12,ease:'power2.out'},.2);window.__timelines.opening=tl;</script></template>`;
}

export async function compose(project, context, plan, clips) {
  const folder = join(project, "compositions/shared");
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "opening.html"), opening(context, plan));
  for (const [index, item] of plan.scenes.entries()) await writeFile(join(folder, `s${index + 1}.html`), scene(context, item, index));
  const hosts = ["opening", ...plan.scenes.map((_, index) => `s${index + 1}`)].map((id, index) => {
    const start = index === 0 ? 0 : 3 + (index - 1) * 11.4;
    const duration = index === 0 ? 3 : 11.4;
    return `<div id="${id}" class="clip" data-composition-id="${id}" data-composition-src="../compositions/shared/${id}.html" data-start="${start.toFixed(3)}" data-duration="${duration}" data-track-index="0" data-track-kind="graphics" data-width="1920" data-height="1080"></div>`;
  }).join("\n");
  const audio = clips.map((clip, index) => `<audio id="voice-${index + 1}" class="clip" src="../${clip.src}" data-start="${(3.8 + index * 11.4).toFixed(3)}" data-duration="${clip.duration.toFixed(3)}" data-track-index="1" data-audio-group="voiceover" data-volume="1"></audio>`).join("\n");
  const source = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${html(plan.title)}</title>
<script src="../assets/vendor/gsap.min.js"></script><link rel="stylesheet" href="../styles/brand.css">
<style>html,body{margin:0}#root{position:relative;width:100%;height:100%;overflow:hidden}.ground{position:absolute;inset:0;background:#fff}.remaining-progress{position:absolute;left:0;right:0;bottom:0;height:3px;z-index:30;background:#d8dee4}#remaining-fill{width:100%;height:100%;background:#303943;opacity:.65;transform-origin:left center}</style></head><body>
<div id="root" data-composition-id="a" data-start="0" data-duration="60" data-width="1920" data-height="1080"><div class="ground"></div>${hosts}${audio}<div class="remaining-progress" aria-label="Video time remaining"><div id="remaining-fill"></div></div></div>
<script>const duration=Number(document.getElementById('root').dataset.duration);const tl=gsap.timeline({paused:true});tl.fromTo('#remaining-fill',{scaleX:1},{scaleX:0,duration,ease:'none'},0);window.__timelines.a=tl;</script></body></html>`;
  await writeFile(join(project, "candidates/a.html"), source);
  await writeFile(join(project, "index.html"), source.replaceAll('"../', '"'));
}

export function coverHTML(context, plan) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${html(plan.title)}</title><link rel="stylesheet" href="styles/brand.css"><style>
html,body{margin:0}#cover{width:100%;height:100%;background:#fff;color:#1f2328;position:relative;font-family:var(--text)}
.identity{position:absolute;left:192px;top:136px;display:flex;align-items:center;gap:20px;font-size:26px;color:#59636e}.identity img{width:64px;height:64px;border-radius:12px}
h1{position:absolute;left:192px;right:192px;top:286px;font-family:var(--display);font-size:104px;line-height:1.03;font-weight:600;letter-spacing:-3px;margin:0}
p{position:absolute;left:192px;right:192px;top:698px;font-size:32px;line-height:1.4;margin:0;color:#45505e}
</style></head><body><div id="cover" data-composition-id="cover" data-width="1920" data-height="1080" data-duration="1" data-no-timeline><div class="identity"><img src="../../assets/cleantake.svg" alt=""><span>${html(context.repository)} · PR #${context.number}</span></div><h1>${html(plan.title)}</h1><p>${html(plan.subtitle)}</p></div></body></html>`;
}
