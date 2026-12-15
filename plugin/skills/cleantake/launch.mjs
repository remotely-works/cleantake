import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const videoUrl = film => `https://videos.cleantake.dev/${film.path}/video.mp4`;

const films = JSON.parse(readFileSync(new URL('./examples/launches.json', import.meta.url)));
const observations = JSON.parse(readFileSync(new URL('./examples/observations.json', import.meta.url)));
const usage = `node launch.mjs search [terms...]\nnode launch.mjs study [terms...]\nnode launch.mjs recipe SLUG\nnode launch.mjs fetch SLUG DIRECTORY`;

function summary(film) {
  return `${film.slug} · ${film.seconds}s · ${film.title} — ${film.publisher} · ${film.tags.join(', ')}`;
}

function studyNote(film) {
  const note = observations[film.slug];
  if (!note || note.sha256 !== film.sha256) return 'No study for this version.';
  const times = note.frames.map(t => `${t}s`).join(' and ');
  const { changePeak, rmsPeak } = note;
  const sound = rmsPeak ? `peak RMS ${rmsPeak.dBFS} dBFS at ${rmsPeak.at}s` : 'no audible sample';
  return `Samples at ${times}: ${note.observation}
Try: ${note.principle}
Measured: largest luma change at ${changePeak.at}s (Δ ${changePeak.lumaDelta}); ${sound}.`;
}

export function libraryRecipe(film) {
  return `${summary(film)}
Original: ${film.source}
CleanTake MP4: ${videoUrl(film)}
${studyNote(film)}
Verify the observation against the film. The suggestion is optional.
Download and verify the film outside the repo:
work=$(mktemp -d)
node launch.mjs fetch ${film.slug} "$work"
film="$work/${film.path.split('/').at(-1)}.mp4"
python3 .agents/skills/video-teardown/teardown.py "$film" "$work/study"

For a 1:1 rebuild, follow .agents/skills/video-teardown/replicate.md instead of adapting the film.

For a new film, study the reference before you script. Watch it through with sound if possible. Use the video-teardown skill for timed frames, scene changes and audio levels. Check the opening, each change of purpose and the ending closely.

Note what the viewer learns at each beat, how long the shot holds, what enters and leaves, and where the sound changes the meaning. Look at type, framing, movement and cuts. Cite the moments that support your observations and say what you couldn't inspect.

Pick the techniques that solve your brief. Map them to your own product, story and duration. Use your own footage, text, identity and sound. Compare the first cut with those moments, not with the catalog tags.`;
}

function download(film, folder) {
  if (!/^(irl|product-demo)\/[a-z0-9_-]+\/[a-f0-9]{8}$/.test(film.path)) throw Error('Invalid catalog path.');
  mkdirSync(folder, { recursive: true });
  const tmp = mkdtempSync(join(folder, '.launch-'));
  const file = join(tmp, 'video.mp4');
  const target = join(folder, `${film.path.split('/').at(-1)}.mp4`);
  try {
    execFileSync('curl', ['-q', '-fsS', '--max-time', '180', '--retry', '2', '--output', file, videoUrl(film)]);
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== film.sha256) {
      throw Error('Download does not match the catalog. Check the source before updating it.');
    }
    linkSync(file, target);
    console.log(`CleanTake Cloud · ${film.slug} → ${target}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function main([command, ...args]) {
  if (command === 'search' || command === 'study') {
    const terms = args.map(term => term.toLowerCase());
    const describe = command === 'study' ? film => `${summary(film)}\n${studyNote(film)}\n` : summary;
    const results = films.map(describe).filter(line => terms.every(term => line.toLowerCase().includes(term)));
    if (!results.length) throw Error('No matches. Try fewer search terms.');
    return console.log(results.join('\n'));
  }
  const film = films.find(f => f.slug === args[0]);
  if (film && command === 'recipe' && args.length === 1) return console.log(libraryRecipe(film));
  if (film && command === 'fetch' && args.length === 2) return download(film, resolve(args[1]));
  throw Error(usage);
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.code === 'EEXIST' ? `Already exists: ${error.dest}` : error.message);
    process.exitCode = 1;
  }
}
