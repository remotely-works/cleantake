"use client";
import { useRef, useState } from "react";
import { Files, Upload, Save } from "lucide-react";
import type { BriefTemplate, TemplateInput } from "./types";

export function GuidanceTemplates({ kind, text, templates, sourceTemplateId, disabled, onCreate, onUse }: {
  kind: "brief" | "brand"; text: string; templates: BriefTemplate[]; sourceTemplateId?: string | null; disabled: boolean;
  onCreate: (input: TemplateInput) => Promise<boolean>;
  onUse: (template: BriefTemplate) => Promise<boolean>;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function create(value: TemplateInput) {
    setBusy(true); setError("");
    try {
      if (await onCreate(value)) { setNaming(false); if (menu.current) menu.current.open = false; }
      else setError("Could not save the template.");
    } catch (error) { setError(error instanceof Error ? error.message : "Could not import the template."); }
    finally { setBusy(false); }
  }
  return <details className="editor-template-menu" ref={menu}>
    <summary aria-label={`${kind === "brand" ? "Brand" : "Brief"} templates`} title={`${kind === "brand" ? "Brand" : "Brief"} templates`}><Files size={13} /></summary>
    <div className="editor-template-options">
      {templates.filter((template) => template.kind === kind).map((template) => <button key={template.id} type="button" disabled={disabled || busy} title={template.text} onClick={async () => {
        if (await onUse(template) && menu.current) menu.current.open = false;
      }}><strong>{template.name}</strong><small>{template.files?.length ? `${template.files.length} files · ${template.entry}` : template.text}</small></button>)}
      {!templates.some((template) => template.kind === kind) && <p>No {kind} templates yet.</p>}
      <button type="button" disabled={disabled || busy} onClick={() => folderInput.current?.click()}><Upload size={12} />Import folder</button>
      <button type="button" disabled={disabled || busy} onClick={() => input.current?.click()}><Upload size={12} />Import template</button>
      <button type="button" disabled={disabled || busy || !text.trim()} onClick={() => { setNaming(true); setName(""); }}><Save size={12} />Save as template</button>
      {naming && <form onSubmit={(event) => { event.preventDefault(); void create({ kind, name, text, sourceTemplateId: sourceTemplateId || undefined }); }}>
        <input autoFocus aria-label="Template name" placeholder="Template name" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
        <button type="submit" disabled={!name.trim() || busy}>Save template</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      <input ref={folderInput} type="file" hidden multiple aria-label={`Import ${kind} folder`} {...{ webkitdirectory: "" }} onChange={async (event) => {
        const files = Array.from(event.target.files || []); event.target.value = "";
        if (!files.length) return;
        try {
          if (files.length > 200 || files.reduce((sum, file) => sum + file.size, 0) > 32 * 1024 * 1024) throw new Error("Choose up to 200 files, under 32 MB in total.");
          const relative = (file: File) => file.webkitRelativePath.split("/").slice(1).join("/") || file.name;
          const guide = [`${kind.toUpperCase()}.md`, "README.md"].map((name) => files.find((file) => relative(file) === name)).find(Boolean);
          if (!guide) throw new Error(`Add ${kind.toUpperCase()}.md or README.md at the top of the folder.`);
          const text = await guide.text();
          const name = files[0].webkitRelativePath.split("/")[0] || kind;
          const contents = await Promise.all(files.filter((file) => !relative(file).split("/").some((part) => part.startsWith("."))).map(async (file) => ({ path: relative(file), content: await new Promise<string>((resolve, reject) => {
            const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.onerror = reject; reader.readAsDataURL(file);
          }) })));
          await create({ kind, name, text, entry: relative(guide), files: contents });
        } catch (error) { setError(error instanceof Error ? error.message : "Could not import the folder."); }
      }} />
      <input ref={input} type="file" hidden accept=".json,.md,.txt" aria-label={`Import ${kind} template`} onChange={async (event) => {
        const file = event.target.files?.[0]; event.target.value = "";
        if (!file) return;
        if (file.size > 100000) { setError("Template files must be under 100 KB."); return; }
        try {
          const content = await file.text();
          const value = file.name.endsWith(".json") ? JSON.parse(content) : { kind, name: file.name.replace(/\.[^.]+$/, ""), text: content };
          if (value.kind !== kind) throw new Error(`Choose a ${kind} template.`);
          await create({ kind, name: value.name, text: value.text });
        } catch (error) { setError(error instanceof Error ? error.message : "Could not read the template."); }
      }} />
    </div>
  </details>;
}
