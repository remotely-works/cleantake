"use client";
import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { Workflows } from "./types";

export function WorkflowsDialog({ value, onSave, onClose }: { value: Workflows; onSave: (next: Workflows) => Promise<boolean>; onClose: () => void }) {
  const [items, setItems] = useState(value.items);
  const [saving, setSaving] = useState(false);
  return <dialog className="editor-modal editor-workflows-dialog" aria-label="Reusable workflows" ref={(node) => { if (node && !node.open) node.showModal(); }} onCancel={onClose}>
    <header><strong>Workflows</strong><button type="button" aria-label="Close workflows" onClick={onClose}><X size={16} /></button></header>
    <p>Save instructions. Run them with / in chat.</p>
    <form onSubmit={async (event) => { event.preventDefault(); setSaving(true); try { if (await onSave({ revision: value.revision, items })) onClose(); } finally { setSaving(false); } }}>
      {!items.length && <p className="editor-workflows-empty">No workflows yet.</p>}
      {items.map((item, index) => <fieldset key={index} disabled={saving}>
        <div><span>/</span><input aria-label={`Workflow ${index + 1} name`} placeholder="product-launch" value={item.name} required pattern="[a-z][a-z0-9-]{0,39}" onChange={(event) => setItems(items.map((current, position) => position === index ? { ...current, name: event.target.value } : current))} /><button type="button" aria-label={`Delete workflow ${index + 1}`} onClick={() => setItems(items.filter((_, position) => position !== index))}><Trash2 size={14} /></button></div>
        <textarea aria-label={`Workflow ${index + 1} instructions`} placeholder="Describe the reusable edit…" required value={item.instructions} onChange={(event) => setItems(items.map((current, position) => position === index ? { ...current, instructions: event.target.value } : current))} />
      </fieldset>)}
      <footer><button type="button" disabled={saving} onClick={() => setItems([...items, { name: "", instructions: "" }])}><Plus size={14} />Add workflow</button><button className="primary" disabled={saving}>Save</button></footer>
    </form>
  </dialog>;
}
