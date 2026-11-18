import { getProject } from "@/lib/editor/storage.mjs";
import { state } from "@/lib/editor/api.mjs";
import { checkpointPreview, refresh } from "@/lib/editor/preview.mjs";
import { Editor } from "@/components/editor/Editor";
import type { EditorState } from "@/components/editor/types";
export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string }> }) {
  const { id } = await params;
  const { version } = await searchParams;
  const project = await getProject(id);
  await refresh(project);
  const initial = await state(project) as EditorState;
  if (version) initial.initialView = { checkpointId: version, preview: (await checkpointPreview(project, version)).info };
  return <Editor key={`${id}:${version || "current"}`} initial={initial} />;
}
