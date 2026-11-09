import pages from "@/lib/product/marketing-content.json";

export function GET(request: Request) {
  const paths = ["/", "/mcp", ...Object.keys(pages).map((page) => "/" + page)];
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((path) => `<url><loc>${new URL(path, request.url).href}</loc></url>`).join("")}</urlset>`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
}
