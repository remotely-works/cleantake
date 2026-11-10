import Link from "next/link";
import { redirect } from "next/navigation";
import { Workspace } from "@/components/product/Workspace";
import { Marketing } from "@/components/product/Marketing";
import marketingContent from "@/lib/product/marketing-content.json";
import { state } from "@/lib/product/repository";
import { allBriefTemplates } from "@/lib/editor/brief-templates.mjs";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path: segments } = await params;
  const path = "/" + segments.join("/");
  const settings: Record<string, string> = {
    "team-settings": "general",
    members: "members",
    tags: "labels",
    profile: "profile",
    "ai-agents": "agents",
    plan: "general",
    upgrade: "general",
    subscription: "general",
  };
  if (settings[segments[0]])
    redirect(`/home?settings=${settings[segments[0]]}`);
  if (["dash", "newteam", "login"].includes(segments[0])) redirect("/home");
  if (segments[0] === "flask" && segments[1]) redirect(`/f/${segments[1]}`);
  if (segments[0] === "files" && segments[1]) {
    const current = await state();
    const version = current.versions.find((v) => v.id === segments[1]);
    if (version?.workingFile) redirect(version.workingFile.url);
  }
  const retiredPages = ["pricing", "terms-of-service", "frame-io-alternative", "flask-vs-frame-io", "frame-io-vs-dropbox-replay", "best-video-review-software", "video-collaboration", "ai-video-feedback", "video-review-for-ai-agents", "remotion-hyperframes-video-review", "timestamped-video-feedback"];
  if (retiredPages.includes(segments.join("/"))) redirect("/features");
  if (Object.keys(marketingContent).includes(segments.join("/")))
    return <Marketing page={segments.join("/")} />;
  if (
    ["/home", "/assets", "/activity", "/inbox"].includes(path) ||
    ["a", "f"].includes(segments[0])
  )
    return <Workspace key={path} initial={await state()} path={path} templates={path === "/assets" ? await allBriefTemplates() : []} />;
  return (
    <div className="not-found">
      <h1>404</h1>
      <p>Page Not Found</p>
      <Link className="pill" href="/home">
        Go Home
      </Link>
    </div>
  );
}
