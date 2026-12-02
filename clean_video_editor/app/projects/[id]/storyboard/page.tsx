import { getProject } from "@/lib/editor/storage.mjs";
import { readStoryboard } from "@/lib/editor/storyboard.mjs";
import { StoryboardCanvas, type StoryboardData } from "@/components/editor/StoryboardCanvas";

export const dynamic = "force-dynamic";

export default async function StoryboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await getProject(id);
  const data = await readStoryboard(project) as StoryboardData;
  return <StoryboardCanvas initial={data} />;
}
