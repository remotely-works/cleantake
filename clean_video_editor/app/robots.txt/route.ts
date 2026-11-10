export function GET(request: Request) {
  return new Response(
    `User-agent: *\nAllow: /\nSitemap: ${new URL("/sitemap.xml", request.url).href}\n`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
}
