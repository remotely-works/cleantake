"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, Clapperboard, LayoutGrid } from "lucide-react";
import type { EditorState } from "./types";

type Props = {
  project: EditorState["project"];
  siblings: NonNullable<EditorState["siblings"]>;
};

export function EditorBreadcrumbs({ project, siblings }: Props) {
  const [open, setOpen] = useState(false);
  const folder = project.folder;
  return (
    <nav className="editor-breadcrumbs" aria-label="Video location"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}>
      <div className="editor-crumb editor-video-crumb">
        <button aria-label={`Choose video: ${project.name}`} data-nav-label="Switch video" data-nav-description={`Browse videos in ${folder?.name || "this folder"}. Current: ${project.name}.`} aria-expanded={open} aria-controls="editor-video-menu"
          onClick={() => setOpen(!open)}>
          <Clapperboard size={21} strokeWidth={1.6} />
        </button>
        {open && <div className="editor-crumb-menu" id="editor-video-menu" aria-label="Videos in this folder">
          <Link className="editor-video-folder" href={folder ? `/projects?folder=${encodeURIComponent(folder.id)}` : "/projects"} aria-label={`Browse folder: ${folder?.name || "Assets"}`}>Videos in {folder?.name || "this folder"}</Link>
          {(siblings.length ? siblings : [project]).map((item) => <Link key={item.id} href={`/projects/${item.id}`}
            aria-current={item.id === project.id ? "page" : undefined} onClick={() => setOpen(false)}>
            <span>{item.name}</span>{item.id === project.id && <Check size={14} />}
          </Link>)}
        </div>}
      </div>
      <div className="editor-crumb">
        <Link href={`/projects/${project.id}/storyboard`} aria-label="Open storyboard canvas" data-nav-label="Storyboard" data-nav-description="Inspect mapped product screens and choose which screens to include.">
          <LayoutGrid size={19} strokeWidth={1.6} />
        </Link>
      </div>
    </nav>
  );
}
