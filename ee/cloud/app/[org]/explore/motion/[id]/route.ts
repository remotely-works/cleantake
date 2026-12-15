import { motionIndex } from '@/lib/motion';
import { videoResponse } from '@/lib/storage.mjs';
import { workspaceSession } from '@/lib/workspace';

export async function GET(request: Request, { params }: { params: Promise<{ org: string; id: string }> }) {
  const { org, id } = await params;
  if ((await workspaceSession())?.org_slug !== org) return new Response(null, { status: 404 });
  const index = await motionIndex();
  const hash = index?.entries.find(entry => entry.id === id)?.preview;
  if (!hash || !/^[a-f0-9]{64}$/.test(hash)) return new Response(null, { status: 404 });
  return videoResponse(`references/motion/${hash}.mp4`, request);
}
