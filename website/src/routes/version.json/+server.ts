import releases from '#lib/releases.json';

export const prerender = true;

export function GET() {
  const latest = releases.find(release => release.date);
  if (!latest) return new Response(null, { status: 404 });
  const { version, title, date } = latest;
  return Response.json({ version, title, date, changelog: `https://cleantake.dev/changelog#v${version}` });
}
