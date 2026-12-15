const prefix = 'references/launches/';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Range, ETag',
  'X-Content-Type-Options': 'nosniff',
};
const approved = new Map();

async function approvedJson(bucket, name, sha256) {
  if (approved.has(sha256)) return approved.get(sha256);
  const object = await bucket.get(prefix + name);
  if (!object) throw Error(`Missing ${name}`);
  const text = await object.text();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hex !== sha256) throw Error(`Unapproved ${name}`);
  const document = { text, etag: object.httpEtag };
  if (name === 'catalog.json') document.paths = new Set(JSON.parse(text).map(film => `/${film.path}/video.mp4`));
  approved.set(sha256, document);
  return document;
}

function byteRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  const offset = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return offset <= end ? { offset, length: end - offset + 1 } : null;
}

async function serveVideo(bucket, key, request, headers) {
  const head = request.method === 'HEAD';
  const range = head ? null : request.headers.get('Range');
  let file = head || range ? await bucket.head(key) : await bucket.get(key);
  if (!file) return new Response(null, { status: 404, headers: cors });
  headers.set('Content-Type', 'video/mp4');
  headers.set('Accept-Ranges', 'bytes');
  headers.set('ETag', file.httpEtag);
  headers.set('Content-Length', file.size);
  if (!range) return new Response(head ? null : file.body, { headers });
  const part = byteRange(range, file.size);
  if (!part) return new Response(null, { status: 416, headers: { ...cors, 'Content-Range': `bytes */${file.size}` } });
  const { offset, length } = part;
  headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${file.size}`);
  headers.set('Content-Length', length);
  file = await bucket.get(key, { range: part, onlyIf: { etagMatches: file.etag } });
  if (!file?.body) return new Response(null, { status: 503, headers: cors });
  return new Response(file.body, { status: 206, headers });
}

export default {
  async fetch(request, env) {
    const methods = 'GET, HEAD, OPTIONS';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      ...cors, 'Access-Control-Allow-Methods': methods, 'Access-Control-Allow-Headers': 'Range',
    } });
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...cors, Allow: methods } });
    const path = new URL(request.url).pathname;
    const index = path === '/observations.json'
      ? await approvedJson(env.FILMS, 'observations.json', env.OBSERVATIONS_SHA256)
      : await approvedJson(env.FILMS, 'catalog.json', env.CATALOG_SHA256);
    const headers = new Headers({ ...cors, 'Cache-Control': 'public, max-age=3600' });
    if (path === '/catalog.json' || path === '/observations.json') {
      headers.set('Content-Type', 'application/json; charset=utf-8');
      headers.set('ETag', index.etag);
      return new Response(request.method === 'HEAD' ? null : index.text, { headers });
    }
    if (!index.paths.has(path)) return new Response(null, { status: 404, headers: cors });
    return serveVideo(env.FILMS, prefix + path.slice(1), request, headers);
  },
};
