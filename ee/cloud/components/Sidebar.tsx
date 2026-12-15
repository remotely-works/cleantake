"use client";
import { useState } from "react";
import { Wordmark } from "./Wordmark";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { switchWorkspace } from "@/app/[org]/switch-workspace";
import { Building2, ChevronDown, Clapperboard, Compass, GitFork, Menu, Palette, Settings, Users } from "lucide-react";

const pages = [
  { path: "", label: "Videos", Icon: Clapperboard },
  { path: "/explore", label: "Explore", Icon: Compass },
  { path: "/settings/repositories", label: "Repositories", Icon: GitFork },
  { path: "/settings/team", label: "Team members", Icon: Users },
  { path: "/settings/branding", label: "Branding", Icon: Palette },
  { path: "/settings", label: "Settings", Icon: Settings },
];

export function Sidebar({ slug, name, viewer, role, workspaces }: { slug: string; name: string; viewer: string; role: string; workspaces: { slug: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return <aside className="sidebar">
    <Link className="wordmark" href={`/${slug}`} aria-label="CleanTake home">
      <Wordmark />
    </Link>
    {workspaces.length > 1 ? <details key={slug} className="workspace-picker">
      <summary className="workspace-name" aria-label={`Switch workspace, current workspace: ${name}`}><Building2 size={17} /><span>{name}</span><ChevronDown size={16} /></summary>
      <form action={switchWorkspace} className="workspace-choices">
        <input type="hidden" name="from" value={slug} />
        <strong>Switch workspace</strong>
        {workspaces.map(ws => <button key={ws.slug} type="submit" name="to" value={ws.slug} disabled={ws.slug === slug}>{ws.name}{ws.slug === slug && <small>Current</small>}</button>)}
      </form>
    </details> : <div className="workspace-name"><Building2 size={17} />{name}</div>}
    <button type="button" className="menu-button" aria-label="Workspace menu" aria-expanded={open} aria-controls="workspace-nav" onClick={() => setOpen(!open)}><Menu size={19} /></button>
    <nav id="workspace-nav" data-open={open} aria-label="Workspace">{pages.map(({path, label, Icon}) => {
      const href = `/${slug}${path}`;
      const active = pathname === href || (!path && pathname.startsWith(`/${slug}/reviews/`));
      return <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}><Icon size={18} />{label}</Link>;
    })}</nav>
    <div className="viewer"><span className="avatar">{viewer.slice(0, 1)}</span><div><strong>{viewer}</strong><small>{role}</small></div></div>
  </aside>;
}
