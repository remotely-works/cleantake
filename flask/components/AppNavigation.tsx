"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { Clapperboard, FolderOpen, House } from "lucide-react";
import { useStoredString } from "@/lib/product/preferences";
import { NavigationHints } from "./NavigationHints";
import "./app-navigation.css";

type Project = { id: string; name: string };
export function AppNavigation({ active, project, children, actions }: { active?: "home" | "assets"; project?: Project; children?: ReactNode; actions?: ReactNode }) {
  const [stored, remember] = useStoredString("clean-video-last-project", "null");
  let recent: Project | null = null;
  try { recent = JSON.parse(stored); } catch {}
  function leaveProject() { if (project) remember(JSON.stringify(project)); }
  return <NavigationHints><aside className="app-navigation" aria-label="App navigation">
    <nav className="app-navigation-primary" aria-label="Main pages">
      <Link href="/projects" className="editor-brand" aria-label="Home — media library" data-nav-label="Home" data-nav-description="Browse your videos and folders." aria-current={active === "home" ? "page" : undefined} onClick={leaveProject}><House size={22} strokeWidth={1.7} /><span className="app-navigation-label">clean_video</span></Link>
      <Link href="/assets" aria-label="Assets" data-nav-label="Assets" data-nav-description="Browse and upload images, audio, and video." aria-current={active === "assets" ? "page" : undefined} onClick={leaveProject}><FolderOpen size={21} strokeWidth={1.6} /></Link>
      {!project && recent?.id && <Link href={`/projects/${recent.id}`} aria-label={`Back to video: ${recent.name}`} data-nav-label="Return to video" data-nav-description={recent.name}><Clapperboard size={21} strokeWidth={1.6} /></Link>}
    </nav>
    {children}
    <div className="app-navigation-actions">{actions}</div>
  </aside></NavigationHints>;
}
