import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { profile } from '../profile.mjs';

const html = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fps = 30;
const cleanTake = 'remotely-works/cleantake';

export function callToAction(context, brand = null) {
  const plugin = context.repository === cleanTake && context.files.some(file => file.path.startsWith('plugin/'));
  if (context.repository === cleanTake && !plugin) return null;
  if (brand?.cta.line) return { kind: 'brand', title: brand.cta.line, line: '', commands: brand.cta.commands };
  if (!plugin) return null;
  return { kind: 'update', title: 'Update cleantake', line: 'Get this change in Claude Code, then restart it.',
    commands: ['claude plugin marketplace update cleantake', 'claude plugin update cleantake@cleantake'] };
}

function page(context, title, body, selected, end = false) {
  const dark = selected.theme === 'dark';
  const ground = dark ? '#0d1117' : '#fff';
  const ink = dark ? '#f0f6fc' : '#1f2328';
  const mark = context.repository === cleanTake ? '<img width="72" height="72" src="../assets/cleantake-icon.png" alt="CleanTake">' : '';
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="../styles/brand.css"><link rel="stylesheet" href="../styles/subtitles.css">
<style>
:where(html){--ground:${ground};--ink:${ink};--accent:${dark ? '#79c0ff' : '#0969da'}}
*{box-sizing:border-box;margin:0}body{width:1920px;height:1080px;overflow:hidden;background: var(--ground, ${ground});color: var(--ink, ${ink});font:400 40px/1.35 var(--text, sans-serif)}
header{display:flex;align-items:center;gap:24px;padding:48px 80px 0}h1{font:600 46px/1.1 var(--display,sans-serif);overflow-wrap:anywhere}small{font-size:24px;color:var(--muted,inherit)}
.mark{background:linear-gradient(transparent 62%,var(--title-underline) 62% 92%,transparent)}
main{position:absolute;inset:164px 0 auto;height:760px;overflow:hidden;contain:strict;isolation:isolate}main img{width:100%;height:100%;object-fit: contain}
article{margin:140px 96px;font-size:56px}code{display:block;font:36px/1.6 var(--mono,monospace);overflow-wrap:anywhere}article p{margin-bottom:48px}.signoff{position:absolute;bottom:80px;font-size:28px}
</style><header>${mark}<div><h1${end ? ' id="end-title"' : ''}>${title}</h1><small>${html(context.repository)} · PR #${context.number}</small></div></header>${body}</html>`;
}

function markedTitle(plan, brand) {
  const at = brand?.colors.titleUnderline && plan.titleMark ? plan.title.indexOf(plan.titleMark) : -1;
  if (at < 0) return html(plan.title);
  return `${html(plan.title.slice(0, at))}<span class="mark">${html(plan.titleMark)}</span>${html(plan.title.slice(at + plan.titleMark.length))}`;
}

export function coverHTML(context, plan, selected = profile, brand = null) {
  return page(context, markedTitle(plan, brand), `<article>${html(plan.subtitle)}</article>`, selected);
}

export async function compose(project, context, plan, clips, selected = profile, brand = null) {
  for (const dir of ['scenes', 'edit', 'styles']) await mkdir(join(project, dir), { recursive: true });
  await copyFile(new URL('../../plugin/skills/cleantake/kits/subtitles.css', import.meta.url), join(project, 'styles/subtitles.css'));
  const scenes = [], audio = [];
  async function add(id, duration, content, captions = []) {
    const src = `scenes/${id}.html`;
    await writeFile(join(project, src), content);
    scenes.push({ id, src, duration, captions });
  }
  await add('cover', 1, coverHTML(context, plan, selected, brand));
  for (const [index, item] of plan.scenes.entries()) {
    const clip = clips[index], id = `s${index + 1}`;
    const duration = Math.ceil(clip.duration * fps);
    const picture = item.capture ? `<main><img src="../assets/capture-${item.capture}.png" alt="${item.capture}"></main>` : `<main data-art="${html(item.html)}"></main>`;
    const caption = '<p class="nf-subtitle"><span></span></p>';
    const title = item.capture ? `${item.capture === 'before' ? 'Before' : 'After'} · ${html(plan.title)}` : markedTitle(plan, brand);
    await add(id, duration + 6, page(context, title, picture + caption, selected), clip.captions?.length ? clip.captions : [{ start: 0, text: item.narration }]);
    audio.push({ src: clip.src, scene: id, at: 3, duration });
  }
  const cta = callToAction(context, brand);
  if (cta) {
    const line = cta.line ? `<p id="end-line" class="line">${html(cta.line)}</p>` : '';
    const signoff = brand?.footerLine ? `<p id="end-signoff" class="signoff">${html(brand.footerLine)}</p>` : '';
    await add('end', 3 * fps, page(context, html(cta.title), `<article>${line}${cta.commands.map(c => `<code>${html(c)}</code>`).join('')}${signoff}</article>`, selected, true));
  }
  await copyFile(new URL('./film-player.js', import.meta.url), join(project, 'film-player.js'));
  await writeFile(join(project, 'film.html'), `<!doctype html><meta charset="utf-8"><title>${html(plan.title)}</title><style>*{margin:0;border:0}iframe{display:block;width:100vw;height:100vh}</style><iframe sandbox="allow-same-origin" title="Film scene"></iframe><script type="module" src="./film-player.js"></script>`);
  await writeFile(join(project, 'edit/shot-plan.json'), JSON.stringify({ size: [1920, 1080], fps, scenes, audio }, null, 2));
  return scenes.reduce((frames, scene) => frames + scene.duration, 0) / fps;
}
