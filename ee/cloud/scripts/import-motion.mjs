import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { components, packs, packComponents } from '../../../plugin/skills/cleantake/motion.mjs';
import { putObject, sha256Hex } from '../lib/storage.mjs';

const [folder, flag, approvalFile] = process.argv.slice(2);
const local = process.env.CLEANTAKE_STORAGE === 'local' && process.env.LOCAL_STORAGE_DIR;
if (!folder || !(local && !flag || flag === '--approved' && approvalFile && process.env.S3_BUCKET && !local)) {
  throw new Error('Supply the gallery media directory with explicit local storage, or a configured bucket and --approved FILE of cleared ID to SHA-256 pairs.');
}
const approved = local ? null : JSON.parse(await readFile(approvalFile, 'utf8'));
const revision = (await readFile(new URL('../../../nanoframes.lock', import.meta.url), 'utf8')).trim();
const entries = components.map(({ id, title, description, categoryLabel, tags, usage, note, source }) => ({
  id, title, description, category: categoryLabel, tags, usage, note, source,
  packs: Object.keys(packs).filter(name => packs[name].ids.includes(id)),
}));
for (const name of Object.keys(packs)) packComponents(name);
if (approved && Object.keys(approved).some(id => !entries.some(entry => entry.id === id))) throw new Error('Unknown component in preview approvals.');
const previews = new Map();
for (const entry of entries) {
  if (!local && !Object.hasOwn(approved, entry.id)) continue;
  const bytes = await readFile(join(folder, `${entry.id}.mp4`)).catch(error => {
    if (!local || error.code !== 'ENOENT') throw error;
  });
  if (!bytes) continue;
  const hash = sha256Hex(bytes);
  if (bytes.toString('ascii', 4, 8) !== 'ftyp' || (!local && approved[entry.id] !== hash)) throw new Error(`Check the MP4 and approval for ${entry.id}.`);
  previews.set(hash, bytes);
  entry.preview = hash;
}
for (const [hash, bytes] of previews) await putObject(`references/motion/${hash}.mp4`, bytes, 'video/mp4');
const directions = Object.fromEntries(Object.entries(packs).map(([name, pack]) => [name, pack.direction]));
await putObject('references/motion/index.json', JSON.stringify({ revision, directions, entries }), 'application/json');
console.log(`Imported ${entries.length} components, ${entries.filter(item => item.preview).length} previews. Nanoframes ${revision}.`);
