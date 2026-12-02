import { publishState } from "./project-state.mjs";
import { sourceDescription } from "./source-description.mjs";
import { transcriptQuotes } from "./transcripts.mjs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import {
  atomic,
  meta,
  json,
  signature,
  sourceFiles,
  now,
  loadEngineModules,
} from "./storage.mjs";

const previewSchema = 14;
const inflight = new Map();

function renderPlayerHtml(plan, base) {
  const [width, height] = plan.size;
  const fps = plan.rate[0] / plan.rate[1];
  const duration = Number((plan.length / fps).toFixed(6));
  const serializedPlan = JSON.stringify(plan).replace(/<\//g, "<\\/");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta data-clean-video-base="true">
  <style>
    html, body { margin: 0; padding: 0; overflow: hidden; background: #000; }
    #film { position: relative; width: ${width}px; height: ${height}px; overflow: hidden; background: #000; }
    #film > section.scene { position: absolute; inset: 0; width: 100%; height: 100%; }
    #film > section.scene[hidden] { display: none; }
    .nf-cutaway { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; pointer-events: none; z-index: 40; }
  </style>
</head>
<body>
  <div id="film" data-composition-id="film" data-width="${width}" data-height="${height}" data-duration="${duration}"></div>
  <script type="module">
    import { at } from '/api/editor/engine/timeline.js';
    import { mountHtml } from '/api/editor/engine/html-scene.js';
    import { groupCaptionLines } from '/api/editor/engine/speech-cues.js';

    const PROJECT_BASE = ${JSON.stringify(base)};
    const PLAN = ${serializedPlan};
    const FPS = PLAN.rate[0] / PLAN.rate[1];
    const DURATION = PLAN.length / FPS;
    const stage = document.getElementById('film');
    const asset = (name) => PROJECT_BASE + String(name).split('/').map(encodeURIComponent).join('/');

    if (PLAN.css) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = asset(PLAN.css);
      document.head.append(link);
    }

    const entries = new Map();
    for (const scene of PLAN.scenes) {
      const host = document.createElement('section');
      host.className = 'scene';
      host.dataset.scene = scene.id;
      host.dataset.compositionId = scene.id;
      host.hidden = true;
      stage.append(host);
      entries.set(scene.id, { host, scene, draw: null });
    }

    const audioEls = PLAN.audio.map((clip, index) => {
      const el = document.createElement('audio');
      el.src = asset(clip.src);
      el.preload = 'auto';
      el.dataset.audioIndex = String(index);
      stage.append(el);
      return { el, clip, index };
    });

    function mountSpeech(speech) {
      if (!speech) return () => {};
      const images = (speech.cutaways || []).map(({ src, from, to }) => {
        const img = document.createElement('img');
        img.className = 'nf-cutaway';
        img.alt = '';
        img.hidden = true;
        img.src = asset(src);
        stage.append(img);
        return { img, from, to };
      });
      const caption = document.createElement('div');
      caption.className = 'nf-caption';
      caption.hidden = true;
      if (speech.captions) stage.append(caption);
      const lines = speech.captions && speech.captions !== 'word' ? groupCaptionLines(speech.words || [], FPS) : null;
      return async (frame) => {
        if (speech.captions) {
          caption.textContent = lines
            ? (lines.find((l) => l.start <= frame && frame < l.end)?.text ?? '')
            : (speech.words || []).filter((w) => w.start <= frame && frame < w.end).map((w) => w.text).join(' ');
          caption.hidden = !caption.textContent;
        }
        for (const { img, from, to } of images) img.hidden = frame < from || frame >= to;
      };
    }
    const drawSpeech = mountSpeech(PLAN.speech);

    let currentTime = 0;
    let playing = false;
    let muted = false;
    let masterVolume = 1;
    let hiddenAudio = new Set();
    let rafId = null;
    let playWallStart = 0;
    let playTimeStart = 0;
    let rendering = Promise.resolve();

    function syncAudio(timeSec, shouldPlay) {
      for (const { el, clip, index } of audioEls) {
        const clipStart = clip.start / FPS;
        const clipEnd = (clip.start + clip.duration) / FPS;
        const inRange = timeSec >= clipStart && timeSec < clipEnd;
        const targetGain = muted || hiddenAudio.has(index) ? 0 : Math.min(1, Math.max(0, (clip.gain ?? 1) * masterVolume));
        el.volume = targetGain;
        el.muted = targetGain === 0;
        if (!inRange) {
          if (!el.paused) el.pause();
          continue;
        }
        const offset = (clip.trim / FPS) + (timeSec - clipStart);
        if (!shouldPlay || Math.abs((el.currentTime || 0) - offset) > 0.15) {
          try { el.currentTime = offset; } catch {}
        }
        if (shouldPlay && el.paused) el.play().catch(() => {});
        else if (!shouldPlay && !el.paused) el.pause();
      }
    }

    async function drawFrame(frame) {
      const clamped = Math.max(0, Math.min(PLAN.length - 1, Math.floor(frame)));
      const visible = new Map(at(PLAN, clamped).map((s) => [s.id, s]));
      for (const [id, entry] of entries) {
        const { host, scene } = entry;
        const state = visible.get(id);
        host.hidden = !state;
        if (!state) continue;
        if (!entry.draw) {
          const context = { props: scene.props, asset, size: PLAN.size, rate: PLAN.rate, duration: scene.duration };
          entry.draw = await mountHtml(host, scene, context, false, null);
          const iframe = host.querySelector('iframe');
          if (iframe && window.__cleanVideoBindIframe) window.__cleanVideoBindIframe(iframe);
        }
        await entry.draw({ ...state, frame: clamped, time: state.local / FPS, footage: null });
      }
      await drawSpeech(clamped);
    }

    function seek(seconds) {
      currentTime = Math.max(0, Math.min(DURATION, Number(seconds) || 0));
      syncAudio(currentTime, playing);
      const targetFrame = Math.min(PLAN.length - 1, Math.floor(currentTime * FPS));
      rendering = rendering.then(() => drawFrame(targetFrame)).catch(() => {});
      return rendering;
    }

    function tick() {
      if (!playing) return;
      const elapsed = (performance.now() - playWallStart) / 1000;
      const next = playTimeStart + elapsed;
      if (next >= DURATION) {
        playing = false;
        seek(DURATION);
        return;
      }
      seek(next);
      rafId = requestAnimationFrame(tick);
    }

    function play() {
      if (playing) return;
      if (currentTime >= DURATION - 1 / FPS) currentTime = 0;
      playing = true;
      playWallStart = performance.now();
      playTimeStart = currentTime;
      syncAudio(currentTime, true);
      rafId = requestAnimationFrame(tick);
    }

    function pause() {
      playing = false;
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      syncAudio(currentTime, false);
    }

    window.__player = {
      seek,
      play,
      pause,
      getTime: () => currentTime,
      getDuration: () => DURATION,
      isPlaying: () => playing,
      setMuted: (value) => { muted = Boolean(value); syncAudio(currentTime, playing); },
      setVolume: (value) => { masterVolume = Math.max(0, Math.min(1, Number(value) || 0)); syncAudio(currentTime, playing); },
      setHiddenAudio: (set) => { hiddenAudio = set || new Set(); syncAudio(currentTime, playing); },
    };
    window.__timelines = {
      film: {
        time: () => currentTime,
        seek: (t) => { seek(t); return window.__timelines.film; },
        pause: () => { pause(); return window.__timelines.film; },
      },
    };
    window.__playerReady = seek(0);
  </script>
  <script src="/api/editor/bridge.js"></script>
</body>
</html>`;
}

export function refresh(project) {
  if (!inflight.has(project.id))
    inflight.set(
      project.id,
      build(project).then(async (info) => { await publishState(project); return info; }).finally(() => inflight.delete(project.id)),
    );
  return inflight.get(project.id);
}

async function compileFreshPlan(directory) {
  const { compile, placeWords, resolveCutaway, fileHash } = await loadEngineModules();
  const rawPlan = JSON.parse(await readFile(path.join(directory, "edit/shot-plan.json"), "utf8"));
  const plan = compile(rawPlan);
  const cues = await json(path.join(directory, "edit/speech-cues.json"));
  if (!cues) return plan;
  const alignment = await json(path.join(directory, "edit/speech.json"));
  if (!alignment || !Array.isArray(alignment.tracks)) throw new Error("Invalid edit/speech.json: expected aligned tracks");
  const sources = new Set(plan.audio.filter((c) => c.gain > 0).map((c) => c.src));
  const tracks = new Map();
  for (const track of alignment.tracks.filter((t) => sources.has(t.src))) {
    const file = path.join(directory, track.src);
    if (await fileHash(file) !== track.sha256) throw new Error(`Stale word timings: re-align ${track.src}`);
    tracks.set(track.src, track.words);
  }
  const words = placeWords(plan, tracks);
  const cutaways = (cues.cutaways ?? []).map((cue) => resolveCutaway(cue, words, plan.length));
  return { ...plan, speech: { words, captions: cues.captions ?? false, cutaways } };
}

export async function build(project) {
  const hash = await signature(project);
  const old = await json(meta(project, "preview.json"));
  if (
    old?.schema === previewSchema &&
    (old?.sourceHash === hash || old?.failedHash === hash)
  )
    return old;
  try {
    const plan = await compileFreshPlan(project.directory);
    const { duration, width, height, fps, scenes, elements, subtitles, transcripts } = await sourceDescription(project.directory, plan);
    const base = "/api/editor/projects/" + project.id + "/files/";
    const html = renderPlayerHtml(plan, base);
    const info = {
      schema: previewSchema,
      sourceHash: hash,
      revision: hash.slice(0, 12),
      duration,
      width,
      height,
      fps,
      scenes,
      elements,
      subtitles,
      transcripts,
      at: now(),
      error: null,
    };
    info.assets = await assetList(project, elements);
    info.transcripts = await transcriptQuotes(project, info);
    await atomic(meta(project, "preview.html"), html);
    await atomic(meta(project, "preview.json"), info);
    return info;
  } catch (error) {
    if (await signature(project) !== hash) return { ...old, schema: previewSchema, error: String(error.message), at: now() };
    const failed = {
      ...old,
      schema: previewSchema,
      failedHash: hash,
      error: String(error.message),
      at: now(),
    };
    await atomic(meta(project, "preview.json"), failed);
    return failed;
  }
}

const checkpointJobs = new Map();
export function checkpointPreview(project, id) {
  if (!/^[a-f0-9]{16}$/.test(id)) throw new Error("Invalid version");
  const key = project.id + ":" + id;
  if (!checkpointJobs.has(key)) checkpointJobs.set(key, buildCheckpointPreview(project, id).finally(() => checkpointJobs.delete(key)));
  return checkpointJobs.get(key);
}

async function buildCheckpointPreview(project, id) {
  const directory = meta(project, "checkpoints/" + id);
  const saved = await json(path.join(directory, "checkpoint.json"));
  if (!saved) throw new Error("Version not found");
  const cached = await json(path.join(directory, "preview.json"));
  if (cached?.schema === previewSchema) return { info: cached, html: await readFile(path.join(directory, "preview.html"), "utf8") };
  const sourceDir = path.join(directory, "source");
  const plan = await compileFreshPlan(sourceDir);
  const base = `/api/editor/projects/${project.id}/checkpoints/${id}/files/`;
  const html = renderPlayerHtml(plan, base);
  const info = { schema: previewSchema, revision: saved.signature.slice(0, 12), ...await sourceDescription(sourceDir, plan) };
  await atomic(path.join(directory, "preview.html"), html);
  await atomic(path.join(directory, "preview.json"), info);
  return { info, html };
}

const mediaTypes = [["video", /\.(mp4|mov|webm)$/i], ["audio", /\.(wav|mp3|m4a|flac|ogg)$/i], ["image", /\.(png|jpe?g|svg|webp|gif|avif)$/i], ["font", /\.(otf|ttf|woff2?)$/i]];
/** List the project's media files with their size, the source files that mention them, and the timeline layers that play them. */
export async function assetList(project, elements = []) {
  const files = await sourceFiles(project.directory);
  const sources = await Promise.all(files.filter((file) => /\.(html|css|js|mjs|json)$/i.test(file)).map(async (file) => [file, await readFile(path.join(project.directory, file), "utf8")]));
  const assets = [];
  for (const file of files) {
    const type = mediaTypes.find(([, pattern]) => pattern.test(file))?.[0];
    if (!type) continue;
    const name = path.basename(file);
    assets.push({
      path: file, name, type, size: (await stat(path.join(project.directory, file))).size,
      usedBy: sources.filter(([source, content]) => source !== file && content.includes(name)).map(([source]) => source),
      layers: elements.filter((element) => element.source && path.basename(element.source.split(/[?#]/)[0]) === name).map((element) => element.name),
    });
  }
  return assets;
}
