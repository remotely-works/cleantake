"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppNavigation } from "../AppNavigation";
import { TemplateLibrary } from "./TemplateLibrary";
import type { BriefTemplate } from "./types";
import { useHydrated } from "./clock";
import "./editor.css";
type Project = {
  id: string;
  name: string;
  createdAt: string;
  unread?: number;
  lastUpdate?: string;
  folder?: { id: string; name: string };
};
export function Library({ projects, folderId, templates = [] }: { projects: Project[]; folderId?: string; templates?: BriefTemplate[] }) {
  const folders = [...new Map(projects.filter((project) => project.folder).map((project) => [project.folder!.id, project.folder!])).values()];
  const folder = folders.find((item) => item.id === folderId);
  const visibleProjects = folderId ? projects.filter((project) => project.folder?.id === folderId) : projects;
  const router = useRouter();
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function create() {
    const name = prompt("Name your video", "Untitled film");
    if (!name) return;
    setBusy(true);
    try {
      const res = await fetch("/api/editor/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      router.push("/projects/" + data.id);
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  }
  return (
    <main className="clean-video-editor app-navigation-layout">
      <AppNavigation active="home" />
      <div className="app-navigation-content">
      <div className="editor-library">
        <header>
          <div>
            {folderId && <Link href="/projects">← Media library</Link>}
            <h1>{folder?.name || (folderId ? "Folder unavailable" : "Media library")}</h1>
            <p>{folderId ? "Videos in this folder." : "Your videos, organized by folder."}</p>
          </div>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void create()}
          >
            ＋ New video
          </button>
        </header>
        {error && <p role="alert">{error}</p>}
        {!folderId && folders.length > 0 && <div className="editor-library-folders" aria-label="Video folders">
          {folders.map((item) => <Link key={item.id} href={`/projects?folder=${encodeURIComponent(item.id)}`}>
            <strong>{item.name}</strong><small>{projects.filter((project) => project.folder?.id === item.id).length} videos</small>
          </Link>)}
        </div>}
        <div className="editor-project-grid">
          {visibleProjects.map((project, index) => (
            <Link
              className="editor-project-card"
              href={"/projects/" + project.id}
              key={project.id}
            >
              <div className="scene-mini">
                {String(index + 1).padStart(2, "0")}
                <span>{project.name}</span>
              </div>
              <div>
                <strong>{project.name}</strong>
                {!!project.unread && (
                  <span className="context-chip">{project.unread} updates</span>
                )}
                {project.lastUpdate && (
                  <p className="library-update">{project.lastUpdate}</p>
                )}
                <small>
                  {hydrated && `${new Date(project.createdAt).toLocaleDateString()} · `}Open
                  project →
                </small>
              </div>
            </Link>
          ))}
        </div>
        {!visibleProjects.length && (
          <p className="editor-empty">
            {folderId ? "No videos in this folder." : "Create a video, or open a project from the CleanTake CLI."}
          </p>
        )}
        <TemplateLibrary templates={folderId ? templates.filter((template) => template.folder.id === folderId) : templates} />
      </div>
      </div>
    </main>
  );
}
