import { getSql } from "@/db/client.mjs";
import { signedVideoResponse } from "@/lib/slack-player.mjs";

export async function GET(request: Request, context: { params: Promise<{ id: string; key: string }> }) {
  const { id, key } = await context.params;
  const [job] = await getSql()`SELECT id, status, output_storage_key, output_sha256 FROM render_jobs WHERE id = ${id}`;
  return signedVideoResponse(request, job, key);
}
