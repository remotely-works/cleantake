import { summaries } from "@/lib/editor/api.mjs";
import { Library } from "@/components/editor/Library";
import { allBriefTemplates } from "@/lib/editor/brief-templates.mjs";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: {
  searchParams: Promise<{ folder?: string }>;
}) {
  const { folder } = await searchParams;
  return <Library projects={await summaries()} folderId={folder} templates={await allBriefTemplates()} />;
}
