"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import type { EditorState } from "./types";

type Scene = NonNullable<EditorState["preview"]["scenes"]>[number];
type Props = {
  project: EditorState["project"];
  siblings: NonNullable<EditorState["siblings"]>;
  scenes: Scene[];
  scene?: Scene;
  onScene: (scene: Scene) => void;
};
const stamp = (time: number) => `${Math.floor(time / 60)}:${Math.floor(time % 60).toString().padStart(2, "0")}`;

export function EditorBreadcrumbs({ project, siblings, scenes, scene, onScene }: Props) {
  const [menu, setMenu] = useState<"video" | "scene" | null>(null);
  const folder = project.folder;
  return (
    <nav className="editor-breadcrumbs" aria-label="Video location"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMenu(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setMenu(null);
      }}>
      <Link href="/projects" className="editor-brand" aria-label="Home — media library" title="Home — media library">flask</Link>
      <ChevronRight className="editor-crumb-separator" size={13} aria-hidden="true" />
      <Link className="editor-folder-crumb" href={folder ? `/projects?folder=${encodeURIComponent(folder.id)}` : "/projects"} title={`Browse ${folder?.name || "Assets"}`}>
        {folder?.name || "Assets"}
      </Link>
      <ChevronRight className="editor-crumb-separator" size={13} aria-hidden="true" />
      <div className="editor-crumb editor-video-crumb">
        <button aria-label={`Choose video: ${project.name}`} title={project.name} aria-expanded={menu === "video"} aria-controls="editor-video-menu"
          onClick={() => setMenu(menu === "video" ? null : "video")}>
          <span>{project.name}</span><ChevronDown size={12} />
        </button>
        {menu === "video" && <div className="editor-crumb-menu" id="editor-video-menu" aria-label="Videos in this folder">
          <small>Videos in {folder?.name || "this folder"}</small>
          {(siblings.length ? siblings : [project]).map((item) => <Link key={item.id} href={`/projects/${item.id}`}
            aria-current={item.id === project.id ? "page" : undefined} onClick={() => setMenu(null)}>
            <span>{item.name}</span>{item.id === project.id && <Check size={14} />}
          </Link>)}
        </div>}
      </div>
      <ChevronRight className="editor-crumb-separator" size={13} aria-hidden="true" />
      <div className="editor-crumb editor-scene-crumb">
        <button aria-label={`Choose scene: ${scene?.name || "Video"}`} aria-expanded={menu === "scene"} aria-controls="editor-scene-menu" disabled={!scenes.length}
          onClick={() => setMenu(menu === "scene" ? null : "scene")}>
          <span>{scene?.name || "Video"}</span><ChevronDown size={12} />
        </button>
        {menu === "scene" && <div className="editor-crumb-menu" id="editor-scene-menu" aria-label="Scenes in this video">
          <small>Scenes</small>
          {scenes.map((item) => <button key={item.id} aria-label={`Go to scene: ${item.name}`} aria-current={item.id === scene?.id ? "true" : undefined}
            onClick={() => { onScene(item); setMenu(null); }}>
            <span>{item.name}</span><time>{stamp(item.start)}</time>{item.id === scene?.id && <Check size={14} />}
          </button>)}
        </div>}
      </div>
    </nav>
  );
}
