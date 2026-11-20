import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

type ByteRange = { start: number; end: number };

/**
 * Parses a single-range `Range` header such as `bytes=0-1`, `bytes=500-`, or `bytes=-200`.
 *
 * Returns `null` when the header is not a single satisfiable byte range for a file of
 * `size` bytes. `end` is inclusive and is clamped to the last byte of the file.
 */
function parseByteRange(header: string, size: number): ByteRange | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === '' && match[2] === '')) return null;
  if (match[1] === '') {
    const suffixLength = Math.min(Number(match[2]), size);
    return suffixLength > 0 ? { start: size - suffixLength, end: size - 1 } : null;
  }
  const start = Number(match[1]);
  const end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  return start <= end && start < size ? { start, end } : null;
}

/**
 * Serves the film with HTTP byte-range support, which Safari requires before it plays a
 * video. Workers static assets answer a ranged request with the whole file, so this
 * endpoint reads the asset and returns the requested slice as `206 Partial Content`.
 */
export const GET: RequestHandler = async ({ request, url }) => {
  const asset = await env.ASSETS.fetch(new URL('/films/the-door.mp4', url));
  if (!asset.ok) error(404, 'Film not found.');
  const film = await asset.arrayBuffer();
  const headers = new Headers({
    'Content-Type': 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
    'X-Robots-Tag': 'noindex'
  });

  const rangeHeader = request.headers.get('range');
  if (!rangeHeader) {
    headers.set('Content-Length', String(film.byteLength));
    return new Response(film, { headers });
  }

  const range = parseByteRange(rangeHeader, film.byteLength);
  if (!range) {
    headers.set('Content-Range', `bytes */${film.byteLength}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${range.start}-${range.end}/${film.byteLength}`);
  headers.set('Content-Length', String(range.end - range.start + 1));
  return new Response(film.slice(range.start, range.end + 1), { status: 206, headers });
};
