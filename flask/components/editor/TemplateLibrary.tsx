"use client";
import { useRef, useState } from "react";
import { Download, FileText, Folder, Palette, Image as ImageIcon, Type, Sun, Moon, ChevronDown } from "lucide-react";
import { Markdown } from "../product/markdown";
import type { BriefTemplate } from "./types";
import "./template-library.css";

type PackageFile = { path: string; size: number };
const fileUrl = (template: BriefTemplate, file: string) => `/api/editor/projects/${template.projectId}/templates/${template.id}/${file.split("/").map(encodeURIComponent).join("/")}`;
const isImage = (file: string) => /\.(png|jpe?g|webp|svg|gif)$/i.test(file);
const isFont = (file: string) => /\.(otf|ttf|woff2?)$/i.test(file);
function FileTree({ files, prefix = "", selected, onSelect }: { files: PackageFile[]; prefix?: string; selected: string; onSelect: (file: PackageFile) => void }) {
  const folders = [...new Set(files.filter((file) => file.path.startsWith(prefix) && file.path.slice(prefix.length).includes("/")).map((file) => file.path.slice(prefix.length).split("/")[0]))];
  return <div className="editor-package-tree">
    {folders.map((folder) => <details key={folder} open><summary><Folder size={13} />{folder}</summary><FileTree files={files} prefix={`${prefix}${folder}/`} selected={selected} onSelect={onSelect} /></details>)}
    {files.filter((file) => file.path.startsWith(prefix) && !file.path.slice(prefix.length).includes("/")).map((file) => <button key={file.path} type="button" className={selected === file.path ? "selected" : ""} onClick={() => onSelect(file)} title={file.path}>
      {isImage(file.path) ? <ImageIcon size={13} /> : isFont(file.path) ? <Type size={13} /> : <FileText size={13} />}<span>{file.path.slice(prefix.length)}</span>
    </button>)}
  </div>;
}
function PackageContents({ template }: { template: BriefTemplate }) {
  const request = useRef(0);
  const [copied, setCopied] = useState(false);
  const [darkBackground, setDarkBackground] = useState(false);
  const [selected, setSelected] = useState(template.entry || "");
  const [text, setText] = useState(template.text);
  const [error, setError] = useState("");
  const url = fileUrl(template, selected);
  const textFile = /\.(md|txt|css|json)$/i.test(selected);
  const fontName = `brand-${template.id}-${selected.replace(/[^a-z0-9]/gi, "-")}`;
  async function select(file: PackageFile) {
    const current = ++request.current;
    setSelected(file.path); setError(""); setText("");
    if (/\.(md|txt|css|json)$/i.test(file.path)) {
      try {
        const response = await fetch(fileUrl(template, file.path));
        if (!response.ok) throw new Error("Could not open this file.");
        const value = await response.text();
        if (request.current === current) setText(value);
      } catch (error) { if (request.current === current) setError(error instanceof Error ? error.message : "Could not open this file."); }
    }
  }
  return <div className="editor-package-contents">
    <FileTree files={template.files || []} selected={selected} onSelect={(file) => void select(file)} />
    <div className="editor-package-preview">
      <header><span>{selected}</span><div>{isImage(selected) && <button type="button" aria-label={darkBackground ? "Light preview background" : "Dark preview background"} title={darkBackground ? "Light background" : "Dark background"} onClick={() => setDarkBackground(!darkBackground)}>{darkBackground ? <Sun size={13} /> : <Moon size={13} />}</button>}{selected === template.entry && <button type="button" onClick={async () => { await navigator.clipboard.writeText(template.text); setCopied(true); }}>{copied ? "Copied" : "Copy guide"}</button>}<a href={url} download={selected.split("/").at(-1)} aria-label={`Download ${selected}`} title="Download file"><Download size={13} /></a></div></header>
      {error && <p role="alert">{error}</p>}
      {isImage(selected) && <div className={`editor-package-image ${darkBackground ? "dark" : "light"}`}><img src={url} alt={selected.split("/").at(-1)} /></div>}
      {isFont(selected) && <><style>{`@font-face{font-family:"${fontName}";src:url("${url}")}`}</style><div className="editor-package-font" style={{ fontFamily: fontName }}>The next great story.<small>Aa Bb Cc · 0123456789</small></div></>}
      {textFile && (/\.md$/i.test(selected) ? <Markdown text={text} /> : <pre>{text}</pre>)}
      {!isImage(selected) && !isFont(selected) && !textFile && <a className="editor-package-open" href={url} target="_blank" rel="noreferrer">Open {selected.split("/").at(-1)}</a>}
    </div>
  </div>;
}
export function TemplateLibrary({ templates }: { templates: BriefTemplate[] }) {
  if (!templates.length) return null;
  return <section id="templates" className="editor-template-library" aria-label="Brief and brand templates">
    <div className="editor-template-heading"><h2>Templates</h2><span>Briefs & brands</span></div>
    <div>{templates.map((template) => <details className="editor-template-card" key={`${template.folder.id}:${template.id}`}>
      <summary><span className="editor-template-symbol">{template.kind === "brand" ? <Palette size={18} /> : <FileText size={18} />}</span><strong>{template.name}</strong><small>{template.kind === "brand" ? "Brand" : "Brief"}{template.files ? ` · ${template.files.length} files` : ""}</small><ChevronDown size={14} className="editor-template-chevron" /></summary>
      {template.files ? <PackageContents template={template} /> : <Markdown text={template.text} />}
    </details>)}</div>
  </section>;
}
