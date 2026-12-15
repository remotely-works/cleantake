import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { run } from './runtime.mjs';
import { installNanoframes } from '../../plugin/nanoframes.mjs';

/** Export the authored HTML timeline with the skill's pinned frame producer and encoder. Voice offsets use the same frame clock as the picture. */
export async function exportFilm(project, output) {
  const { size, fps, scenes, audio } = JSON.parse(await readFile(join(project, 'edit/shot-plan.json'), 'utf8'));
  const starts = new Map();
  let frames = 0;
  for (const scene of scenes) {
    starts.set(scene.id, frames);
    frames += scene.duration;
  }
  const soundtrack = join(project, 'edit/narration.wav');
  const samplesAt = frame => Math.round(frame * 48000 / fps);
  const inputs = audio.flatMap(clip => ['-i', join(project, clip.src)]);
  const startsAt = audio.map(clip => samplesAt(starts.get(clip.scene) + clip.at));
  const filters = audio.map((clip, i) => {
    const delay = i === 0 ? startsAt[0] : 0;
    const span = (startsAt[i + 1] ?? samplesAt(frames)) - startsAt[i] + delay;
    return `[${i}:a]aresample=48000,adelay=${delay}S:all=1,apad,atrim=end_sample=${span},asetpts=PTS-STARTPTS[a${i}]`;
  });
  if (inputs.length) {
    filters.push(`${audio.map((_, i) => `[a${i}]`).join('')}concat=n=${audio.length}:v=0:a=1[voice]`);
    await run('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[voice]', soundtrack], { timeout: 120000 });
  }
  const engine = installNanoframes();
  await run(join(engine, 'render'), [...(inputs.length ? ['-a', soundtrack] : []), String(fps), output, process.execPath,
    join(engine, 'browser/frames.mjs'), join(project, 'film.html'), size.join('x'), `0:${frames}`], { timeout: 1200000 });
}
