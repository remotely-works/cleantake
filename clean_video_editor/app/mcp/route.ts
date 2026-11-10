import { mcp } from "@/lib/product/mcp";
import { mcpDocument } from "@/lib/product/mcp-document";
export const dynamic = "force-dynamic";
export const GET = (request: Request) =>
  new Response(mcpDocument(new URL(request.url).origin), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
export const POST = (request: Request) => mcp(request);
