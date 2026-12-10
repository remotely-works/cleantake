"use client";
import { useState } from "react";

type Brand = { name?: string; theme?: string; tokens: Record<string, unknown>; files: string[] };
const fields = { displayFont: "Display font", bodyFont: "Body font", monoFont: "Monospace font", accent: "Accent color", ground: "Background color", ink: "Text color" };

export function BrandEditor({ admin, isRepo, title, brand, inherited, voice, version, save }: {
  admin: boolean; isRepo: boolean; title: string; brand: Brand; inherited?: Brand; voice?: string; version: string; save: (form: FormData) => Promise<string>;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const tokens = [...new Set([...Object.keys(fields), ...Object.keys(inherited?.tokens || {}), ...Object.keys(brand.tokens)])]
    .filter(key => typeof (brand.tokens[key] ?? inherited?.tokens[key] ?? "") === "string");
  const paths = [...new Set([...(inherited?.files || []), ...brand.files])];
  return <form key={version} className="panel inset brand-editor" onSubmit={async e => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSaving(true);
    setMessage("");
    try { setMessage(await save(form) || "Brand saved."); }
    catch { setMessage("Could not save this brand. Check the file size and try again."); }
    finally { setSaving(false); }
  }}>
    <h2>{title}</h2>
    <fieldset disabled={!admin || saving}><legend>Identity</legend><div className="field-grid">
      <label>Brand name<input name="name" defaultValue={brand.name || ""} placeholder={inherited?.name || "default"} /></label>
      <label>Theme<input name="theme" defaultValue={brand.theme || ""} placeholder={inherited?.theme || "light"} /></label>
    </div></fieldset>
    <fieldset disabled={!admin || saving}><legend>Design tokens</legend><div className="field-grid">
      {tokens.map(key => <label key={key}>{fields[key] || key}<input name={`token:${key}`} defaultValue={String(brand.tokens[key] ?? "")} placeholder={String(inherited?.tokens[key] ?? "")} /></label>)}
    </div>
    {admin && <details><summary>Add a design token</summary><div className="field-grid"><label>Token name<input name="customKey" /></label><label>Value<input name="customValue" /></label></div></details>}
    </fieldset>
    <fieldset disabled={!admin || saving}><legend>Brand assets</legend>
      {paths.map(path => <div key={path} className="asset-row"><span>{path}</span>{brand.files.includes(path)
        ? admin && <label className="check"><input type="checkbox" name="removeAsset" value={path} /> Remove</label>
        : <small>Inherited</small>}</div>)}
      {!paths.length && <p className="muted">No brand files saved.</p>}
      {admin && <label className="file-picker">Add or replace files<input type="file" name="assets" multiple /></label>}
    </fieldset>
    {voice && <p className="muted">Default narration voice · {voice}</p>}
    {admin && <div className="actions"><button disabled={saving} className="primary">{saving ? "Saving…" : isRepo ? "Save repository brand" : "Save organization brand"}</button></div>}
    {message && <p className="notice" role="status">{message}</p>}
  </form>;
}
