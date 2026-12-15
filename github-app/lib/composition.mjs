import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { profile } from '../profile.mjs';
import { installNanoframes } from '../../plugin/nanoframes.mjs';
import { filmStyle, isCleanTake } from '../src/film-style.mjs';

const html = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fps = 30;

export function callToAction(context, brand = null) {
  const plugin = isCleanTake(context) && context.files.some(file => file.path.startsWith('plugin/'));
  if (isCleanTake(context) && !plugin) return null;
  if (brand?.cta.line) return { kind: 'brand', title: brand.cta.line, line: '', commands: brand.cta.commands };
  if (!plugin) return null;
  return { kind: 'update', title: 'Update CleanTake', line: 'Get this change in Claude Code, then restart it.',
    commands: ['claude plugin marketplace update cleantake', 'claude plugin update cleantake@cleantake'] };
}

function page(context, selected, title, body, label = '') {
  const dark = selected.theme === 'dark';
  const ground = dark ? '#0d1117' : '#fff';
  const ink = dark ? '#f0f6fc' : '#1f2328';
  const style = filmStyle(context, selected.theme);
  const colors = style?.colors ?? { ground, ink, accent: dark ? '#79c0ff' : '#0969da', muted: dark ? '#abb5bf' : '#59636e', border: dark ? '#333b44' : '#d1d9e0', surface2: dark ? '#151b23' : '#f6f8fa' };
  const mark = style ? '<img width="72" height="72" src="../assets/cleantake-icon.png" alt="CleanTake">' : '';
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="../styles/brand.css"><link rel="stylesheet" href="../kits/subtitles.css">
<style>
:where(html){${Object.entries(colors).map(([name, value]) => `--${name}:${value}`).join(';')}}
*{box-sizing:border-box;margin:0}body{width:1920px;height:1080px;overflow:hidden;background: var(--ground, ${ground});color: var(--ink, ${ink});font:400 40px/1.35 var(--text, sans-serif)}
header{display:flex;align-items:center;gap:24px;padding:48px 88px 0;font:600 40px/1.1 var(--display,sans-serif);letter-spacing:-.02em}header img{border-radius:16px}header b{font:inherit;overflow-wrap:anywhere}small{margin-left:auto;white-space:nowrap;font:400 26px var(--mono,monospace);color:var(--muted)}
main{position:absolute;inset:164px 0 auto;height:760px;overflow:hidden;contain:strict;isolation:isolate}main>div,main img{width:100%;height:100%;object-fit: contain}
article{position:absolute;inset:180px 120px 120px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:48px}
h1{max-width:100%;font:600 124px/1.05 var(--display,sans-serif);letter-spacing:-.04em;text-wrap:balance;overflow-wrap:anywhere}
.mark{background:linear-gradient(transparent 62%,var(--title-underline) 62% 92%,transparent 92%);-webkit-box-decoration-break:clone;box-decoration-break:clone}
article p{max-width:1450px;font-size:48px;line-height:1.32;letter-spacing:-.02em;text-wrap:balance;overflow-wrap:anywhere;color:var(--muted)}
#end-title{font-size:76px}.commands{width:100%;padding:36px 48px;background:var(--surface2);border:2px solid var(--border);border-radius:24px}code{display:block;font:36px/1.65 var(--mono,monospace);overflow-wrap:anywhere}.signoff{font-size:28px}
</style><header>${mark}<b>${html(title)}</b>${label ? `<small>${html(label)}</small>` : ''}</header>${body}</html>`;
}

function markedTitle(plan, brand) {
  const at = brand?.colors.titleUnderline && plan.titleMark ? plan.title.indexOf(plan.titleMark) : -1;
  if (at < 0) return html(plan.title);
  return `${html(plan.title.slice(0, at))}<span class="mark">${html(plan.titleMark)}</span>${html(plan.title.slice(at + plan.titleMark.length))}`;
}

export function coverHTML(context, plan, selected = profile, brand = null) {
  const product = isCleanTake(context) ? 'CleanTake' : context.repository.split('/').at(-1);
  return page(context, selected, product, `<article><h1>${markedTitle(plan, brand)}</h1><p data-nf="per-word-rise">${html(plan.subtitle)}</p></article>`, isCleanTake(context) ? 'by Remotely' : '');
}

function shotHTML(context, selected, plan, item, previous) {
  const labels = { before: 'Before', after: 'After', reconstruction: 'Reconstruction', example: 'Example' };
  const image = role => `<img src="../assets/capture-${role}.png" alt="${role}">`;
  const compare = item.capture === 'after' && previous?.capture === 'before';
  const picture = !item.capture ? `<div data-art="${html(item.html)}"></div>` : compare
    ? `<div data-nf="before-after-wipe">${image('before')}${image('after')}</div>` : image(item.capture);
  return page(context, selected, plan.title, `<main>${picture}</main><p class="nf-subtitle"><span></span></p>`, labels[item.capture ?? item.depiction]);
}

/** Clips start with the spoken cover hook, followed by one clip per authored shot. All timing is in 30 fps frames. */
export async function compose(project, context, plan, clips, selected = profile, brand = null) {
  for (const dir of ['scenes', 'edit', 'styles', 'kits']) await mkdir(join(project, dir), { recursive: true });
  const engine = installNanoframes();
  for (const file of ['components.js', 'HYPERFRAMES-LICENSE', 'motion.js', 'subtitles.css']) {
    await copyFile(join(engine, 'kits', file), join(project, 'kits', file));
  }
  await copyFile(join(engine, 'LICENSE'), join(project, 'kits/NANOFRAMES-LICENSE'));
  const scenes = [], audio = [];
  async function add(id, content, clip, narration) {
    const src = `scenes/${id}.html`;
    await writeFile(join(project, src), content);
    const duration = clip ? Math.ceil(clip.duration * fps) : 3 * fps;
    const captions = narration ? (clip.captions?.length ? clip.captions : [{ start: 0, text: narration }]) : [];
    scenes.push({ id, src, duration: duration + (clip ? 6 : 0), captions });
    if (clip) audio.push({ src: clip.src, scene: id, at: 3, duration });
  }
  await add('cover', coverHTML(context, plan, selected, brand), clips[0]);
  for (const [index, item] of plan.scenes.entries()) {
    await add(`s${index + 1}`, shotHTML(context, selected, plan, item, plan.scenes[index - 1]), clips[index + 1], item.narration);
  }
  const cta = callToAction(context, brand);
  if (cta) {
    const line = cta.line ? `<p id="end-line" class="line">${html(cta.line)}</p>` : '';
    const commands = cta.commands.length ? `<div class="commands">${cta.commands.map(c => `<code>${html(c)}</code>`).join('')}</div>` : '';
    const signoff = brand?.footerLine ? `<p id="end-signoff" class="signoff">${html(brand.footerLine)}</p>` : '';
    await add('end', page(context, selected, plan.title, `<article><h1 id="end-title">${html(cta.title)}</h1>${line}${commands}${signoff}</article>`));
  }
  await copyFile(new URL('./film-player.js', import.meta.url), join(project, 'film-player.js'));
  await writeFile(join(project, 'film.html'), `<!doctype html><meta charset="utf-8"><title>${html(plan.title)}</title><style>*{margin:0;border:0}iframe{display:block;width:100vw;height:100vh}</style><iframe sandbox="allow-same-origin" title="Film scene"></iframe><script type="module" src="./film-player.js"></script>`);
  await writeFile(join(project, 'edit/shot-plan.json'), JSON.stringify({ size: [1920, 1080], fps, scenes, audio }, null, 2));
  return scenes.reduce((frames, scene) => frames + scene.duration, 0) / fps;
}
