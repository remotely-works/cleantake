import releases from '#lib/releases.json';

export const prerender = true;

export function GET() {
  return Response.json(releases);
}
