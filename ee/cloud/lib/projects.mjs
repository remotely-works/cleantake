import { newId } from './auth.mjs';
import { fileResponse, getObject, putObject, removeUploadPart, sha256Hex } from './storage.mjs';

const digest = /^[a-f0-9]{64}$/;
function partKey(ctx, hash) {
  if (!/^[a-f0-9]{32}$/.test(ctx.upload) || !digest.test(hash)) fail(400, 'Invalid upload ID or checksum.');
  return `orgs/${ctx.org_id}/project-uploads/${ctx.user_id}/${ctx.upload}/${hash}`;
}
const sourceKey = (ctx, hash) => `orgs/${ctx.org_id}/projects/${hash}.zip`;
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

export async function uploadPart(ctx, hash, bytes) {
  if (!bytes.length || bytes.length > 3 * 1024 * 1024 || sha256Hex(bytes) !== hash) fail(400, 'Invalid upload size or checksum.');
  await putObject(partKey(ctx, hash), bytes);
}

export async function finishUpload(sql, ctx, input) {
  try {
    return await saveCut(sql, ctx, input);
  } finally {
    const hashes = [input?.source, input?.video].flatMap(asset => Array.isArray(asset?.parts) ? asset.parts.slice(0, 40) : []);
    const cleanup = await Promise.allSettled([...new Set(hashes)].map(async hash => removeUploadPart(partKey(ctx, hash))));
    if (cleanup.some(result => result.status === 'rejected')) console.warn('Project upload cleanup incomplete.');
  }
}

async function collect(ctx, asset, type, parent) {
  if (typeof asset?.sha256 !== 'string' || !digest.test(asset.sha256) || !Array.isArray(asset.parts) || !asset.parts.length || asset.parts.length > 40 ||
    !asset.parts.every(hash => typeof hash === 'string' && digest.test(hash))) fail(400, 'Invalid file manifest (120 MiB maximum).');
  const zip = type === 'source';
  const previous = parent?.audit_json.transfer?.[type] ?? [];
  const parentKey = parent && (zip ? sourceKey(ctx, parent.source_sha256) : parent.output_storage_key);
  const parentHash = zip ? parent?.source_sha256 : parent?.output_sha256;
  if (asset.sha256 === parentHash && asset.parts.length === previous.length &&
      previous.every((part, i) => part.sha256 === asset.parts[i])) {
    return { key: parentKey, sha256: parentHash, parts: previous };
  }

  const available = new Map();
  let offset = 0;
  for (const { sha256, size } of previous) {
    available.set(sha256, [offset, offset + size]);
    offset += size;
  }
  let original;
  const chunks = [];
  const parts = [];
  for (const hash of asset.parts) {
    const range = available.get(hash);
    let chunk;
    if (range) {
      original ??= await getObject(parentKey);
      chunk = original.subarray(...range);
    } else {
      chunk = await getObject(partKey(ctx, hash));
    }
    if (sha256Hex(chunk) !== hash) fail(400, 'Part checksum mismatch.');
    chunks.push(chunk);
    parts.push({ sha256: hash, size: chunk.length });
  }
  const bytes = Buffer.concat(chunks);
  if (sha256Hex(bytes) !== asset.sha256) fail(400, 'File checksum mismatch.');
  if (zip ? bytes.toString('latin1', 0, 4) !== 'PK\x03\x04' : bytes.toString('ascii', 4, 8) !== 'ftyp') fail(400, 'Expected a ZIP of sources and an MP4.');
  const key = zip ? sourceKey(ctx, asset.sha256) : `orgs/${ctx.org_id}/projects/${asset.sha256}.mp4`;
  await putObject(key, bytes, zip ? 'application/zip' : 'video/mp4');
  return { key, sha256: asset.sha256, parts };
}

export async function getCut(sql, ctx, id) {
  const [cut] = await sql`SELECT * FROM render_jobs WHERE id = ${id} AND org_id = ${ctx.org_id}
    AND id LIKE 'cut\\_%' AND audit_json->>'source' = 'project' AND status = 'completed'`;
  if (!cut) fail(404, 'Project version not found.');
  return cut;
}

export function downloadSource(ctx, cut, request) {
  return fileResponse(sourceKey(ctx, cut.source_sha256), request, {
    'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${cut.id}.zip"`, 'X-Content-Type-Options': 'nosniff',
  });
}

export async function saveCut(sql, ctx, input) {
  const id = newId('cut');
  const parent = input.parent ? await getCut(sql, ctx, input.parent) : null;
  const project = parent?.batch_id ?? id;
  const version = (parent?.audit_json.version ?? 0) + 1;
  let title, command, source, video, transfer;
  if (input.restore) {
    const old = await getCut(sql, ctx, input.restore);
    if (old.batch_id !== project) fail(400, 'Cannot restore a different project.');
    title = old.audit_json.title;
    command = old.audit_json.command;
    source = old.source_sha256;
    video = { key: old.output_storage_key, sha256: old.output_sha256 };
    transfer = old.audit_json.transfer;
  } else {
    title = input.title?.trim();
    command = input.command?.trim();
    if (!title || title.length > 150 || !command || command.length > 2000) fail(400, 'Supply a project title and export command.');
    const archive = await collect(ctx, input.source, 'source', parent);
    source = archive.sha256;
    video = await collect(ctx, input.video, 'video', parent);
    transfer = { source: archive.parts, video: video.parts };
  }
  await sql.begin(async tx => {
    if (parent) {
      await tx`SELECT id FROM render_jobs WHERE id = ${project} AND org_id = ${ctx.org_id} FOR UPDATE`;
      const [latest] = await tx`SELECT id FROM render_jobs WHERE batch_id = ${project} AND org_id = ${ctx.org_id}
        AND audit_json->>'source' = 'project' ORDER BY (audit_json->>'version')::int DESC LIMIT 1`;
      if (latest?.id !== parent.id) fail(409, 'A newer cut exists. Open the latest version before saving.');
    }
    const audit = { source: 'project', version, title, command, restoredFrom: input.restore || null, transfer };
    await tx`INSERT INTO render_jobs (id, org_id, batch_id, source_sha256, status, output_storage_key, output_sha256, created_by, audit_json)
      VALUES (${id}, ${ctx.org_id}, ${project}, ${source}, 'completed', ${video.key}, ${video.sha256}, ${ctx.user_id}, ${tx.json(audit)})`;
  });
  return { id, project, version, transfer };
}
