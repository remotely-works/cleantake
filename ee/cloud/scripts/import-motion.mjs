import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { renderPreviews } from './motion/render.mjs';
import { join } from 'node:path';
import { components, packs, packComponents } from '../../../plugin/skills/cleantake/motion.mjs';
import { revision } from '../../../plugin/nanoframes.mjs';
import { putObject, sha256Hex } from '../lib/storage.mjs';

const [folder, flag, approvalFile] = process.argv.slice(2);
const local = process.env.CLEANTAKE_STORAGE === 'local';
const generate = folder === '--generate';
if (local ? !process.env.LOCAL_STORAGE_DIR : !process.env.S3_BUCKET) throw Error('Configure local storage or a private bucket.');
if (!folder || (generate ? flag : local ? flag : flag !== '--approved' || !approvalFile)) {
  throw Error('Use --generate or supply a media directory with --approved FILE for hosted imports.');
}
const approved = local || generate ? null : JSON.parse(await readFile(approvalFile, 'utf8'));
const entries = components.map(({ id, title, description, categoryLabel, tags, usage, note, source }) => ({
  id, title, description, category: categoryLabel, tags, usage, note, source,
  packs: Object.keys(packs).filter(name => packs[name].ids.includes(id)),
}));
for (const name of Object.keys(packs)) packComponents(name);
if (approved && Object.keys(approved).some(id => !entries.some(entry => entry.id === id))) throw new Error('Unknown component in preview approvals.');
const previews = new Map();
for (const entry of entries) {
  if (generate || (!local && !Object.hasOwn(approved, entry.id))) continue;
  const bytes = await readFile(join(folder, `${entry.id}.mp4`)).catch(error => {
    if (!local || error.code !== 'ENOENT') throw error;
  });
  if (!bytes) continue;
  const hash = sha256Hex(bytes);
  if (bytes.toString('ascii', 4, 8) !== 'ftyp' || (!local && approved[entry.id] !== hash)) throw new Error(`Check the MP4 and approval for ${entry.id}.`);
  previews.set(hash, bytes);
  entry.preview = hash;
  entry.previewKind = 'original';
}
const missing = entries.filter(entry => !entry.preview);
if (missing.length) {
  const temp = await mkdtemp(join(tmpdir(), 'motion-'));
  try {
    await renderPreviews(missing, temp);
    for (const entry of missing) {
      const bytes = await readFile(join(temp, `${entry.id}.mp4`));
      entry.preview = sha256Hex(bytes);
      entry.previewKind = entry.usage ? 'native' : 'illustration';
      previews.set(entry.preview, bytes);
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
for (const [hash, bytes] of previews) await putObject(`references/motion/${hash}.mp4`, bytes, 'video/mp4');
const directions = Object.fromEntries(Object.entries(packs).map(([name, pack]) => [name, pack.direction]));
await putObject('references/motion/index.json', JSON.stringify({ revision, directions, entries }), 'application/json');
console.log(`Imported ${entries.length} components, ${entries.filter(item => item.preview).length} previews. Nanoframes ${revision}.`);
