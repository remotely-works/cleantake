"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Clapperboard, GitFork, Menu, Palette, Settings, Users } from "lucide-react";

const pages = [
  { path: "", label: "Video feed", Icon: Clapperboard },
  { path: "/settings/repositories", label: "Repositories", Icon: GitFork },
  { path: "/settings/team", label: "Team members", Icon: Users },
  { path: "/settings/branding", label: "Branding", Icon: Palette },
  { path: "/settings", label: "Settings", Icon: Settings },
];

export function Sidebar({ slug, name, viewer, role }: { slug: string; name: string; viewer: string; role: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return <aside className="sidebar">
    <Link className="wordmark" href={`/${slug}`} aria-label="CleanTake home">
      <svg viewBox="0 0 26 30" width="23" height="27" fill="none" stroke="currentColor" strokeWidth="2.55" strokeLinecap="round" aria-hidden="true"><path d="M11 1.5 4.5 28.5M21.5 1.5 15 28.5" /></svg>
      cleantake
    </Link>
    <div className="workspace-name"><Building2 size={17} />{name}</div>
    <button type="button" className="menu-button" aria-label="Workspace menu" aria-expanded={open} aria-controls="workspace-nav" onClick={() => setOpen(!open)}><Menu size={19} /></button>
    <nav id="workspace-nav" data-open={open} aria-label="Workspace">{pages.map(({path, label, Icon}) => {
      const href = `/${slug}${path}`;
      const active = pathname === href || (!path && pathname.startsWith(`/${slug}/reviews/`));
      return <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}><Icon size={18} />{label}</Link>;
    })}</nav>
    <div className="viewer"><span className="avatar">{viewer.slice(0, 1)}</span><div><strong>{viewer}</strong><small>{role}</small></div></div>
  </aside>;
}
