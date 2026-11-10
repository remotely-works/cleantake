"use client";
import { useRef, useState } from "react";
import { LockKeyhole, Pencil, Plus, X } from "lucide-react";
import type { ChoiceScope, EditorState, ProjectBrief, ProtectedChoice, TemplateInput } from "./types";
import { GuidanceTemplates } from "./GuidanceTemplates";

type Draft = { id?: string; text: string; scope: ChoiceScope; property: ProtectedChoice["property"] };
type Props = { brief: ProjectBrief; preview: EditorState["preview"]; templates?: EditorState["templates"]; onSaveTemplate?: (input: TemplateInput) => Promise<boolean>; disabled: boolean; initialChoiceId?: string; onSave: (input: Record<string, unknown>) => Promise<boolean> };
const propertyNames = { instruction: "Instruction", aspectRatio: "Aspect ratio", text: "Text", mediaSource: "Media source" };
export function BriefPanel({ brief, preview, templates = [], onSaveTemplate, disabled, initialChoiceId, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [editingBrief, setEditingBrief] = useState(false);
  const [briefText, setBriefText] = useState(brief.text);
  const [editingBrand, setEditingBrand] = useState(false);
  const [brandText, setBrandText] = useState(brief.brand || "");
  const [draft, setDraft] = useState<Draft | null>(() => brief.choices.find((choice) => choice.id === initialChoiceId) || null);
  const [saving, setSaving] = useState(false);
  const blocked = disabled || saving;
  const savedChoice = brief.choices.find((choice) => choice.id === draft?.id);
  const scopes: ChoiceScope[] = [{ kind: "video", label: "Whole video" }, ...(preview.scenes || []).map((scene): ChoiceScope => ({ kind: "scene", id: scene.id, label: scene.name })), ...(preview.elements || []).map((element): ChoiceScope => ({ kind: "layer", id: element.id, sourceId: element.sourceId, sceneId: element.sceneId, label: element.name }))];
  const scopeKey = (scope: ChoiceScope) => `${scope.kind}:${scope.id || "video"}`;
  const target = draft?.scope.kind === "layer" ? preview.elements?.find((element) => element.id === draft.scope.id || draft.scope.sourceId && element.sourceId === draft.scope.sourceId && element.sceneId === draft.scope.sceneId) : null;
  async function save(input: Record<string, unknown>) {
    setSaving(true);
    try { return await onSave({ ...input, revision: brief.revision }); }
    finally { setSaving(false); }
  }
  function selectProperty(property: ProtectedChoice["property"]) {
    if (!draft) return;
    const defaults = { instruction: "", aspectRatio: "Keep the current aspect ratio.", text: `Keep the text of ${target?.name || "this layer"} unchanged.`, mediaSource: `Keep the media source of ${target?.name || "this layer"}.` };
    setDraft({ ...draft, property, text: draft.text || defaults[property] });
  }
  return <aside className="editor-right editor-brief-panel" aria-label="Brief and protected choices">
    <div className="editor-panel-title"><strong>Brief & choices</strong><p>Project</p></div>
    <div className="editor-brief-content">
      <div className="editor-brief-heading"><h3>Brief</h3><div>
        {onSaveTemplate && <GuidanceTemplates kind="brief" text={brief.text} templates={templates} disabled={blocked} onCreate={onSaveTemplate} onUse={(template) => save({ action: "brief", text: template.text })} />}
        <button aria-label="Edit brief" title="Edit brief" disabled={blocked} onClick={() => { setBriefText(brief.text); setEditingBrief(true); }}><Pencil size={13} /></button>
        {brief.text && <button aria-label="Clear brief" title="Clear brief" disabled={blocked} onClick={() => void save({ action: "brief", text: "" })}><X size={14} /></button>}
      </div></div>
      {editingBrief ? <form className="editor-brief-form" onSubmit={async (event) => { event.preventDefault(); if (await save({ action: "brief", text: briefText })) setEditingBrief(false); }}>
        <textarea aria-label="Project brief" value={briefText} onChange={(event) => setBriefText(event.target.value)} placeholder="What are we making, and for whom?" rows={4} disabled={blocked} maxLength={8000} />
        <div className="editor-brief-form-actions"><button type="submit" disabled={blocked}>Save brief</button><button type="button" disabled={saving} onClick={() => setEditingBrief(false)}>Cancel</button></div>
      </form> : <p className="editor-brief-copy">{brief.text || "Describe the audience, purpose, and tone."}</p>}
      <div className="editor-brief-heading"><h3>Brand attributes</h3><div>
        {onSaveTemplate && <GuidanceTemplates kind="brand" sourceTemplateId={brief.brandTemplateId} text={brief.brand || ""} templates={templates} disabled={blocked} onCreate={onSaveTemplate} onUse={(template) => save({ action: "brand", text: template.text, templateId: template.id })} />}
        <button aria-label="Edit brand attributes" title="Edit brand attributes" disabled={blocked} onClick={() => { setBrandText(brief.brand || ""); setEditingBrand(true); }}><Pencil size={13} /></button>
        {brief.brand && <button aria-label="Clear brand attributes" title="Clear brand attributes" disabled={blocked} onClick={() => void save({ action: "brand", text: "" })}><X size={14} /></button>}
      </div></div>
      {editingBrand ? <form className="editor-brief-form" onSubmit={async (event) => { event.preventDefault(); if (await save({ action: "brand", text: brandText })) setEditingBrand(false); }}>
        <textarea aria-label="Brand attributes" value={brandText} onChange={(event) => setBrandText(event.target.value)} placeholder="Describe the brand’s personality, colors, typography, visual style, and voice." rows={5} disabled={blocked} maxLength={32000} />
        <div className="editor-brief-form-actions"><button type="submit" disabled={blocked}>Save brand</button><button type="button" disabled={saving} onClick={() => setEditingBrand(false)}>Cancel</button></div>
      </form> : <p className="editor-brief-copy">{brief.brand || "Describe the visual style and voice Clippy should follow."}</p>}
      {brief.brandPackage && <p className="editor-brand-package">From {brief.brandPackage.name} · {brief.brandPackage.files?.length || 0} files <a href={`/projects?folder=${brief.brandPackage.folder.id}#templates`}>View package</a></p>}
      <div className="editor-brief-heading"><h3>Protected choices</h3><small>Always included</small></div>
      <div className="editor-protected-choices">
        {brief.choices.map((choice) => <div key={choice.id} className={`editor-protected-choice ${draft?.id === choice.id ? "editing" : ""}`} data-choice-id={choice.id}>
          <LockKeyhole size={12} /><div><p>{choice.text}</p></div>
          <div className="editor-choice-actions"><button aria-label={`Edit choice: ${choice.text}`} title="Edit choice" disabled={blocked} onClick={() => setDraft({ ...choice })}><Pencil size={13} /></button><button aria-label={`Delete choice: ${choice.text}`} title="Delete choice" disabled={blocked} onClick={async () => { if (await save({ action: "delete", id: choice.id }) && draft?.id === choice.id) setDraft(null); }}><X size={14} /></button></div>
        </div>)}
      </div>
      <button className="editor-add-choice" disabled={blocked} onClick={() => setDraft({ text: "", scope: scopes[0], property: "instruction" })}><Plus size={13} /> Add choice</button>
      {draft && <dialog className="editor-modal editor-choice-dialog" aria-labelledby="editor-choice-dialog-title"
        ref={(node) => { dialog.current = node; if (node && !node.open) { node.showModal(); node.querySelector("textarea")?.focus(); } }}
        onClose={() => setDraft(null)} onCancel={(event) => { if (saving) event.preventDefault(); }}>
        <header><h2 id="editor-choice-dialog-title">{draft.id ? "Edit protected choice" : "New protected choice"}</h2><button type="button" aria-label="Close choice editor" disabled={saving} onClick={() => dialog.current?.close()}><X size={16} /></button></header>
        <form className="editor-brief-form" onSubmit={async (event) => { event.preventDefault(); if (await save({ action: "choice", choice: draft })) dialog.current?.close(); }}>
        <label htmlFor="editor-choice-text">Decision to preserve</label>
        <textarea id="editor-choice-text" aria-label="Protected choice" value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} rows={3} maxLength={2000} placeholder="What should the agent preserve?" disabled={blocked} />
        <div className="editor-choice-details">
          <label>Applies to<select aria-label="Choice scope" value={target ? `layer:${target.id}` : scopeKey(draft.scope)} disabled={blocked} onChange={(event) => { const scope = scopes.find((scope) => scopeKey(scope) === event.target.value)!; setDraft({ ...draft, scope, property: "instruction" }); }}>
            {scopes.map((scope) => <option key={scopeKey(scope)} value={scopeKey(scope)}>{scope.kind === "layer" ? "Layer · " : scope.kind === "scene" ? "Scene · " : ""}{scope.label}</option>)}
          </select></label>
          <label>Preserve<select aria-label="Protected property" value={draft.property} disabled={blocked} onChange={(event) => selectProperty(event.target.value as ProtectedChoice["property"])}>
            <option value="instruction">Written instruction</option>
            {draft.scope.kind === "video" && <option value="aspectRatio">Current aspect ratio</option>}
            {target && !["audio", "video", "img"].includes(target.tag) && <option value="text">Current text</option>}
            {target?.source && <option value="mediaSource">Current media source</option>}
          </select></label>
          {draft.property !== "instruction" && <p>{draft.id ? "The saved source value stays protected when you edit its description." : "The current source value is captured when you save."}</p>}
          {savedChoice?.value && draft.property === savedChoice.property && <label>Saved {propertyNames[savedChoice.property].toLowerCase()}<output className="editor-choice-value">{typeof savedChoice.value === "string" ? savedChoice.value : savedChoice.value.source}</output></label>}
        </div>
        <div className="editor-brief-form-actions"><button type="submit" disabled={blocked || !draft.text.trim()}>Save choice</button><button type="button" disabled={saving} onClick={() => dialog.current?.close()}>Cancel</button></div>
        </form>
      </dialog>}
      <p className="editor-brief-help">The brief and brand guide edits. Protected choices require your approval to change.</p>
      {disabled && <p className="editor-brief-help">{preview ? "Choices can be edited on the current version when the agent is idle." : "Choices are unavailable."}</p>}
    </div>
  </aside>;
}
