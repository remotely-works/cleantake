"use client";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { BrandAssets, type Asset, type AssetChanges } from "./BrandAssets";
import { Copy, Download, Plus, RotateCcw, X } from "lucide-react";
import {
  BRAND_SECTIONS, countBrandValues, customTokenKeys, isHexColor, mergeBrandFiles,
  parseBrandFile, readBrandValue, stringifyBrandFile, writeBrandValue,
} from "@/lib/brand-file.mjs";

type BrandFile = Record<string, any>;
type Section = (typeof BRAND_SECTIONS)[number];
type Field = Section["fields"][number];
type Mode = "fields" | "file";
type Props = {
  admin: boolean; scope: string; orgName: string; version: string; file: BrandFile; inherited: BrandFile | null;
  assets: Asset[]; inheritedAssets: Asset[]; save: (form: FormData) => Promise<string>;
};

const colorFields = BRAND_SECTIONS.find(section => section.id === "color").fields;
const tokenName = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

export function BrandEditor(props: Props) {
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState<Mode>("fields");
  return <BrandForm key={props.version} {...props} message={message} report={setMessage} mode={mode} setMode={setMode} />;
}

function BrandForm({ admin, scope, orgName, file, inherited, assets, inheritedAssets, save, message, report, mode, setMode }: Props & { message: string; report: (text: string) => void; mode: Mode; setMode: (mode: Mode) => void }) {
  const saved = stringifyBrandFile(file);
  const form = useRef<HTMLFormElement>(null);
  const [doc, setDoc] = useState<BrandFile>(file);
  const [text, setText] = useState(saved);
  const [errors, setErrors] = useState<string[]>([]);
  const [changes, setChanges] = useState<AssetChanges>(new Map());
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState("");
  const isRepo = Boolean(inherited);
  const effective = isRepo ? mergeBrandFiles(inherited, doc) : doc;
  const source = stringifyBrandFile(doc);
  const dirty = source !== saved || errors.length > 0 || changes.size > 0;
  const locked = !admin || saving;
  const fileName = isRepo ? `brand.${scope.split("/").pop()}.json` : "brand.json";

  function replace(next: BrandFile) {
    setDoc(next);
    setText(stringifyBrandFile(next));
    setErrors([]);
    report("");
  }
  function set(path: string, value: unknown) {
    replace(writeBrandValue(doc, path, value));
  }
  function edit(value: string) {
    const parsed = parseBrandFile(value);
    setText(value);
    setErrors(parsed.errors);
    if (!parsed.errors.length) setDoc(parsed.doc);
    report("");
  }
  function discard() {
    form.current?.reset();
    setChanges(new Map());
    replace(file);
  }
  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(""), 1600);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("document", source);
    for (const [path, file] of changes) {
      if (file) data.append("assets", file, path);
      else data.append("removeAsset", path);
    }
    setSaving(true);
    report("");
    try { report(await save(data) || "Brand saved."); }
    catch { report("Could not save this brand. Check the file size and try again."); }
    finally { setSaving(false); }
  }

  return <form ref={form} className="brand-editor" onSubmit={submit}>
    <div className="brand-head">
      <div><h2>{scope}</h2>
        <p className="muted">{isRepo ? `Only what differs from ${orgName} is stored here. Everything else is inherited.` : "The default for every repository."}</p></div>
      <div className="actions">
        {admin && isRepo && countBrandValues(doc) > 0 && <button type="button" disabled={saving} onClick={() => replace({})}>Clear all overrides</button>}
        <div className="segmented" role="tablist" aria-label="Brand view">
          <button type="button" role="tab" aria-selected={mode === "fields"} disabled={errors.length > 0} title={errors.length ? "Fix brand.json first" : undefined} onClick={() => setMode("fields")}>Brand sheet</button>
          <button type="button" role="tab" aria-selected={mode === "file"} onClick={() => setMode("file")}>{fileName}</button>
        </div>
      </div>
    </div>

    <BrandGlance brand={effective} />

    {mode === "file" && <section className="panel brand-file">
      <header><code>{fileName}</code><div className="actions">
        <button type="button" onClick={() => copy("file", text)}><Copy size={14} />{copied === "file" ? "Copied" : "Copy"}</button>
        {isRepo && <button type="button" onClick={() => copy("resolved", stringifyBrandFile(effective))}><Copy size={14} />{copied === "resolved" ? "Copied" : "Copy resolved brand"}</button>}
        <a className="button" download={fileName} href={`data:application/json;charset=utf-8,${encodeURIComponent(text)}`}><Download size={14} />Download</a>
      </div></header>
      {errors.length > 0 && <ul className="brand-errors" role="alert">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
      <textarea className="brand-source" aria-label={`${fileName} source`} aria-invalid={errors.length > 0} spellCheck={false} readOnly={locked} value={text} onChange={event => edit(event.target.value)} />
      <p className="muted">{isRepo
        ? `This file holds only the overrides for ${scope}. Remove a key to inherit it from ${orgName} again.`
        : "This file is the brand. The fields view reads and writes the same values, so edit whichever is faster."}</p>
    </section>}

    <fieldset className="brand-fields" disabled={locked}>
      {mode === "fields" && <>
        {BRAND_SECTIONS.map(section => <BrandSection key={section.id} section={section} doc={doc} inherited={inherited} orgName={orgName} admin={admin} set={set} />)}
        <CustomTokens doc={doc} inherited={inherited} orgName={orgName} admin={admin} set={set} />
      </>}
      <BrandAssets assets={assets} inherited={inheritedAssets} orgName={orgName} admin={admin} changes={changes}
        onChange={next => { setChanges(next); report(""); }} />
    </fieldset>

    {admin && <div className="brand-save" data-dirty={dirty}>
      <span role="status">{message || (errors.length ? `Fix ${fileName} before saving` : dirty ? "Unsaved changes" : "No unsaved changes")}</span>
      <div className="actions">
        <button type="button" disabled={saving || !dirty} onClick={discard}>Discard</button>
        <button className="primary" disabled={saving || !dirty || errors.length > 0}>{saving ? "Saving…" : "Save brand"}</button>
      </div>
    </div>}
    {!admin && message && <p className="notice" role="status">{message}</p>}
  </form>;
}

function BrandSection({ section, doc, inherited, orgName, admin, set }: { section: Section; doc: BrandFile; inherited: BrandFile | null; orgName: string; admin: boolean; set: (path: string, value: unknown) => void }) {
  const [editing, setEditing] = useState(false);
  return <section className="panel brand-section">
    <header><div><h2>{section.title}</h2><p>{section.note}</p></div>
      {admin && <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit"}</button>}</header>
    {editing
      ? section.fields.map(field => <FieldRow key={field.path} field={field} doc={doc} inherited={inherited} orgName={orgName} set={set} />)
      : <SectionSheet section={section} doc={doc} inherited={inherited} orgName={orgName} />}
  </section>;
}

function SectionSheet({ section, doc, inherited, orgName }: { section: Section; doc: BrandFile; inherited: BrandFile | null; orgName: string }) {
  const entries = section.fields.map(field => {
    const own = readBrandValue(doc, field.path);
    const base = inherited ? readBrandValue(inherited, field.path) : undefined;
    const origin = !inherited || !field.inherits ? "" : own !== undefined ? "Override" : base !== undefined ? `From ${orgName}` : "";
    return { field, value: own ?? base, origin };
  });
  if (section.id === "color") {
    return <ul className="swatch-tiles">{entries.map(({ field, value, origin }) => <li key={field.path} data-unset={!isHexColor(value) || undefined}>
      <span className="tile" style={isHexColor(value) ? { background: value } : undefined} />
      <strong>{field.label}</strong><code>{isHexColor(value) ? value.toUpperCase() : "Not set"}</code>{origin && <small>{origin}</small>}
    </li>)}</ul>;
  }
  if (section.id === "type") {
    return <ul className="type-specimens">{entries.map(({ field, value, origin }) => {
      const family = value ? fontStack(value, field.path.endsWith("monoFont") ? "ui-monospace, monospace" : "sans-serif") : undefined;
      return <li key={field.path} data-unset={!value || undefined}>
        <span className="aa" style={{ fontFamily: family }}>Aa</span>
        <div><strong>{value || "Not set"}</strong><small>{[field.label, origin].filter(Boolean).join(" · ")}</small></div>
        <p style={{ fontFamily: family }}>The quick brown fox jumps over the lazy dog</p>
      </li>;
    })}</ul>;
  }
  return <dl className="brand-sheet">{entries.map(({ field, value, origin }) => <div key={field.path} data-path={field.path}>
    <dt>{field.label}{origin && <small>{origin}</small>}</dt>
    <dd><SheetValue path={field.path} value={value} /></dd>
  </div>)}</dl>;
}

function SheetValue({ path, value }: { path: string; value: unknown }) {
  if (value === undefined || value === "") return <span className="muted">Not set</span>;
  if (typeof value !== "string") return <code>{JSON.stringify(value)}</code>;
  const lines = value.split("\n").filter(line => line.trim());
  if (path === "cta.target") return <pre>{value}</pre>;
  if (lines.length > 1) return <ul>{lines.map(line => <li key={line}>{line}</li>)}</ul>;
  return <p>{value}</p>;
}

function fontStack(name: unknown, fallback: string) {
  return `"${String(name).replace(/[^\w .-]/g, "")}", ${fallback}`;
}

function FieldRow({ field, doc, inherited, orgName, set }: { field: Field; doc: BrandFile; inherited: BrandFile | null; orgName: string; set: (path: string, value: unknown) => void }) {
  const own = readBrandValue(doc, field.path);
  const base = inherited ? readBrandValue(inherited, field.path) : undefined;
  const overridden = Boolean(inherited) && own !== undefined;
  return <div className="brand-row" data-overridden={overridden || undefined}>
    <div className="brand-label"><label htmlFor={`brand-${field.path}`}>{field.label}</label><small>{field.help}</small></div>
    <div className="brand-control">
      <FieldControl field={field} own={own} base={base} inherits={Boolean(inherited)} set={value => set(field.path, value)} />
      {field.inherits
        ? <Inheritance show={Boolean(inherited)} overridden={overridden} known={base !== undefined} orgName={orgName} reset={() => set(field.path, undefined)} />
        : inherited && own === undefined && <small>Set per product. Nothing is inherited here.</small>}
    </div>
  </div>;
}

function Inheritance({ show, overridden, known, orgName, reset }: { show: boolean; overridden: boolean; known: boolean; orgName: string; reset: () => void }) {
  if (!show) return null;
  if (overridden) return <button type="button" className="reset" onClick={reset}><RotateCcw size={12} />Use the {orgName} value</button>;
  return <small>{known ? `Inherited from ${orgName}` : `Not set by ${orgName}`}</small>;
}

function FieldControl({ field, own, base, inherits, set }: { field: Field; own: any; base: any; inherits: boolean; set: (value: unknown) => void }) {
  const id = `brand-${field.path}`;
  const blank = (label: unknown) => inherits && label !== undefined ? `Inherit · ${label}` : "Not set";
  if (field.kind === "color") {
    const shown = [own, base].find(isHexColor);
    return <div className="color-control">
      <input type="color" aria-label={`${field.label} picker`} data-unset={!shown || undefined} value={pickerValue(shown)} onChange={event => set(event.target.value.toUpperCase())} />
      <input id={id} value={own ?? ""} placeholder={base ?? "#000000"} spellCheck={false} autoComplete="off" aria-invalid={own !== undefined && !isHexColor(own)} onChange={event => set(event.target.value.trim())} />
    </div>;
  }
  if (field.kind === "select") {
    const options = own === undefined || field.options.includes(own) ? field.options : [own, ...field.options];
    return <select id={id} value={own ?? ""} onChange={event => set(event.target.value)}>
      <option value="">{blank(base)}</option>{options.map(option => <option key={option} value={option}>{option}</option>)}
    </select>;
  }
  if (field.kind === "textarea") {
    const lines = String(own ?? base ?? "").split("\n").length;
    return <textarea id={id} rows={Math.min(Math.max(lines + 1, 3), 12)} value={own ?? ""} placeholder={base ?? ""} onChange={event => set(event.target.value)} />;
  }
  return <input id={id} value={own ?? ""} placeholder={base ?? ""} autoComplete="off" onChange={event => set(event.target.value)} />;
}

function TokenSwatch({ value, token, fonts }: { value: unknown; token?: string; fonts?: BrandFile }) {
  const text = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
  const [converted, setConverted] = useState<{ text: string; hex: string }>();
  useEffect(() => {
    if (!text || isHexColor(text) || !CSS.supports("color", text) || /^(inherit|initial|unset|revert|revert-layer|currentcolor)$|\b(var|env)\(/i.test(text)) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = text;
    ctx.fillRect(0, 0, 1, 1);
    const rgba = ctx.getImageData(0, 0, 1, 1).data;
    const bytes = rgba[3] === 255 ? rgba.slice(0, 3) : rgba;
    setConverted({ text, hex: "#" + Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("") });
  }, [text]);
  const hex = isHexColor(text) ? text : converted?.text === text ? converted.hex : null;
  if (hex) return <><span aria-hidden="true" className="swatch" style={{ backgroundColor: text }} />{token && <code title={text}>{hex.toUpperCase()}</code>}</>;
  if (!token) return null;
  const family = /display|heading|title/i.test(token) ? "displayFont" : /mono/i.test(token) ? "monoFont" : "bodyFont";
  const weight = /weight/i.test(token) && (/^(normal|bold)$/i.test(text) || (Number(text) >= 1 && Number(text) <= 1000));
  const radius = /radius/i.test(token) && /^\d+(?:\.\d+)?(?:px|rem|em|%)?$/i.test(text);
  return <>
    {radius && <span aria-hidden="true" className="token-corner" style={{ borderTopLeftRadius: /^\d+(?:\.\d+)?$/.test(text) ? `${text}px` : text }} />}
    {weight && <span aria-hidden="true" style={{ fontFamily: fontStack(fonts?.[family] || (family === "displayFont" ? "Roobert" : "Inter"), "sans-serif"), fontWeight: text }}>Sample</span>}
    <SheetValue path={`tokens.${token}`} value={value} />
  </>;
}

function CustomTokens({ doc, inherited, orgName, admin, set }: { doc: BrandFile; inherited: BrandFile | null; orgName: string; admin: boolean; set: (path: string, value: unknown) => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const keys = customTokenKeys(doc, inherited);
  const fonts = { ...inherited?.tokens, ...doc.tokens };
  const key = name.trim();
  const problem = !key ? "" : !tokenName.test(key) ? "Start with a letter and use letters, digits, hyphens or underscores."
    : readBrandValue(doc, `tokens.${key}`) !== undefined || readBrandValue(inherited, `tokens.${key}`) !== undefined ? "That token already exists. Edit it above." : "";
  function add() {
    if (!key || !value.trim() || problem) return;
    set(`tokens.${key}`, value.trim());
    setName("");
    setValue("");
  }
  return <section className="panel brand-section">
    <header><div><h2>Custom tokens</h2><p>Named values of your own that scenes can read, beyond the fields above.</p></div>
      {admin && <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit"}</button>}</header>
    {!editing && keys.length > 0 && <dl className="brand-sheet token-grid">{keys.map(token => {
      const own = readBrandValue(doc, `tokens.${token}`);
      const base = inherited ? readBrandValue(inherited, `tokens.${token}`) : undefined;
      return <div key={token}>
        <dt><code>{token}</code>{inherited && <small>{own !== undefined ? "Override" : `From ${orgName}`}</small>}</dt>
        <dd className="token-value"><TokenSwatch value={own ?? base} token={token} fonts={fonts} /></dd>
      </div>;
    })}</dl>}
    {editing && keys.map(token => {
      const path = `tokens.${token}`;
      const own = readBrandValue(doc, path);
      const base = inherited ? readBrandValue(inherited, path) : undefined;
      const editable = own === undefined || typeof own === "string";
      return <div key={token} className="brand-row" data-overridden={(Boolean(inherited) && own !== undefined) || undefined}>
        <div className="brand-label"><label htmlFor={`brand-${path}`}><code>{token}</code></label></div>
        <div className="brand-control">
          {editable
            ? <div className="inline-control"><TokenSwatch value={own ?? base} /><input id={`brand-${path}`} value={own ?? ""} placeholder={typeof base === "string" ? base : ""} autoComplete="off" onChange={event => set(path, event.target.value)} />
              {!inherited && <button type="button" className="icon" aria-label={`Remove ${token}`} onClick={() => set(path, undefined)}><X size={14} /></button>}</div>
            : <code className="brand-json">{JSON.stringify(own)}</code>}
          {!editable && <small>Edit this value in brand.json.</small>}
          <Inheritance show={Boolean(inherited)} overridden={own !== undefined} known={base !== undefined} orgName={orgName} reset={() => set(path, undefined)} />
        </div>
      </div>;
    })}
    {!keys.length && <p className="brand-empty muted">No custom tokens.</p>}
    {admin && editing && <div className="brand-row">
      <div className="brand-label"><label htmlFor="brand-new-token">Add a token</label><small>A name and its value.</small></div>
      <div className="brand-control">
        <div className="inline-control" onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); add(); } }}>
          <input id="brand-new-token" value={name} placeholder="cardRadius" autoComplete="off" aria-invalid={Boolean(problem)} onChange={event => setName(event.target.value)} />
          <TokenSwatch value={value} />
          <input value={value} placeholder="20px" aria-label="Token value" autoComplete="off" onChange={event => setValue(event.target.value)} />
          <button type="button" disabled={!key || !value.trim() || Boolean(problem)} onClick={add}><Plus size={14} />Add</button>
        </div>
        {problem && <small role="alert">{problem}</small>}
      </div>
    </div>}
  </section>;
}

function BrandGlance({ brand }: { brand: BrandFile }) {
  const tokens = brand.tokens || {};
  const color = (key: string, fallback: string) => isHexColor(tokens[key]) ? tokens[key] : fallback;
  const family = (key: string, fallback: string) => fontStack(tokens[key] || fallback, `${fallback}, sans-serif`);
  const style = {
    "--bp-ground": color("ground", "#FFFFFF"), "--bp-ink": color("ink", "#191918"), "--bp-muted": color("muted", "#656461"),
    "--bp-accent": color("accent", color("ink", "#191918")), "--bp-underline": color("titleUnderline", "transparent"),
    "--bp-border": color("border", "#E5E5E1"), "--bp-frame": color("frame", color("surface2", "#EFEFEB")),
    "--bp-display": family("displayFont", "Roobert"), "--bp-body": family("bodyFont", "Inter"), "--bp-mono": family("monoFont", "ui-monospace"),
  } as CSSProperties;
  const signature = isHexColor(tokens.titleUnderline) ? "underline" : "plain";
  const line = String(tokens.positioning || "A title card in your brand.").trim();
  const sentences = line.split(/(?<=[.!?])\s+/);
  const words = line.split(/\s+/);
  const [lead, marked] = sentences.length > 1
    ? [sentences.slice(0, -1).join(" "), sentences[sentences.length - 1]]
    : ["", words.slice(0, 3).join(" ")];
  const rest = sentences.length > 1 ? "" : words.slice(3).join(" ");
  const action = brand.cta?.line || String(brand.cta?.target || "").split("\n")[0];
  const swatches = colorFields.filter(field => isHexColor(readBrandValue(brand, field.path)));
  const fonts = [["Display", tokens.displayFont, "--bp-display"], ["Body", tokens.bodyFont, "--bp-body"], ["Mono", tokens.monoFont, "--bp-mono"]].filter(font => font[1]);
  return <section className="panel inset brand-glance" style={style} aria-label="Brand preview">
    <div className="brand-card"><div className="bc-frame">
      <div className="bc-top"><span className="bc-wordmark">{brand.name || "brand"}</span><span className="bc-over">{brand.theme || "light"} theme</span></div>
      <p className="bc-title">{lead} <span className="bc-mark" data-signature={signature}>{marked}</span> {rest}</p>
      <div className="bc-foot">{action && <span className="bc-line">{action}</span>}<span className="bc-sign">{tokens.footerLine}</span></div>
      <div className="bc-progress" />
    </div></div>
    <div className="brand-summary">
      <h3>Palette</h3>
      <ul className="swatches">{swatches.map(field => <li key={field.path}><span className="swatch" style={{ background: readBrandValue(brand, field.path) }} />
        <span>{field.label}<code>{String(readBrandValue(brand, field.path)).toUpperCase()}</code></span></li>)}</ul>
      {!swatches.length && <p className="muted">No colors set.</p>}
      <h3>Type</h3>
      <dl className="specimens">{fonts.map(([role, name, variable]) => <div key={role}><dt>{role}</dt><dd style={{ fontFamily: `var(${variable})` }}>{name}</dd></div>)}</dl>
      {!fonts.length && <p className="muted">No fonts set.</p>}
      {brand.voice?.default && <><h3>Voice</h3><p className="brand-voice">{[brand.voice.default, brand.voice.stability].filter(Boolean).join(" · ")}</p></>}
    </div>
  </section>;
}

function pickerValue(color: string | undefined) {
  if (!color) return "#ffffff";
  const digits = color.slice(1);
  const full = digits.length <= 4 ? [...digits].map(digit => digit + digit).join("") : digits;
  return `#${full.slice(0, 6).toLowerCase()}`;
}
