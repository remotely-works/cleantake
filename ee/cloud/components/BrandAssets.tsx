import { useEffect, useId, useRef, useState } from "react";
import { Download, FileText } from "lucide-react";

export type Asset = { path: string; content_base64: string };
export type AssetChanges = Map<string, File | null>;
const images = new Map(Object.entries({ svg: "svg+xml", png: "png", jpg: "jpeg", jpeg: "jpeg", webp: "webp", gif: "gif", avif: "avif" }));
const extension = (path: string) => path.split(".").pop()?.toLowerCase() || "";

function Miniature({ path, data }: { path: string; data: string }) {
  const ext = extension(path);
  const image = images.get(ext);
  const font = `asset-${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    setLoaded(false);
    if (!/^(woff2?|otf|ttf)$/.test(ext)) return;
    const face = new FontFace(font, `url(data:font/${ext};base64,${data})`);
    document.fonts.add(face);
    face.load().then(() => setLoaded(true), () => setFailed(true));
    return () => { document.fonts.delete(face); };
  }, [font, data, ext]);
  if (image && !failed) return <img alt="" loading="lazy" src={`data:image/${image};base64,${data}`} onError={() => setFailed(true)} />;
  if (loaded) return <span style={{ fontFamily: `"${font}"`, fontSize: 28 }}>Aa</span>;
  if (/^(json|css|md|txt|yaml|yml)$/.test(ext)) {
    const bytes = Uint8Array.from(atob(data.slice(0, 512)), c => c.charCodeAt(0));
    return <pre>{new TextDecoder().decode(bytes)}</pre>;
  }
  return <FileText size={22} />;
}

function AssetRow({ path, file, saved, status, admin, change }: {
  path: string; file?: File; saved?: Asset; status: string; admin: boolean;
  change: (file: File | null | undefined) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ file: File; data: string }>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPreview({ file, data: String(reader.result).split(",")[1] });
    reader.onerror = () => setError("Could not read this file.");
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  const data = file ? preview?.file === file && preview.data : saved?.content_base64;
  return <div className="asset-row">
    <div className="asset-thumb" aria-hidden="true">{data && <Miniature key={file ? "draft" : "saved"} path={path} data={data} />}</div>
    <div className="brand-label"><code>{path}</code>{status && <small>{status}</small>}{error && <small role="alert">{error}</small>}</div>
    <div className="actions">
      {data && <a className="button" aria-label={`Download ${path}`} download={path} href={`data:application/octet-stream;base64,${data}`}><Download size={14} />Download</a>}
      {admin && <>
        <input hidden ref={picker} type="file" accept={`.${extension(path)}`} onChange={event => {
          const next = event.target.files?.[0];
          event.target.value = "";
          if (!next) return;
          if (extension(next.name) !== extension(path) || !next.size) return setError(`Choose a non-empty .${extension(path)} file.`);
          setError("");
          change(next);
        }} />
        <button type="button" aria-label={`Replace ${path}`} onClick={() => picker.current?.click()}>Replace</button>
        {file && saved && <button type="button" aria-label={`Undo replacement of ${path}`} onClick={() => change(undefined)}>Undo</button>}
        <button type="button" className="asset-delete" aria-label={`Delete ${path}`} onClick={() => change(saved ? null : undefined)}>Delete</button>
      </>}
    </div>
  </div>;
}

export function BrandAssets({ assets, inherited, orgName, admin, changes, onChange }: {
  assets: Asset[]; inherited: Asset[]; orgName: string; admin: boolean; changes: AssetChanges; onChange: (changes: AssetChanges) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const own = new Map(assets.map(asset => [asset.path, asset]));
  const base = new Map(inherited.map(asset => [asset.path, asset]));
  const paths = [...new Set([...base.keys(), ...own.keys(), ...changes.keys()])];
  function change(path: string, file: File | null | undefined) {
    const next = new Map(changes);
    if (file === undefined) next.delete(path);
    else next.set(path, file);
    setError("");
    onChange(next);
  }
  return <section className="panel brand-section">
    <header><div><h2>Brand assets</h2><p>Logos, fonts and look files delivered with this brand.</p></div>
      {admin && <><button type="button" onClick={() => picker.current?.click()}>Add files</button>
        <input hidden type="file" multiple ref={picker} onChange={event => {
          const files = Array.from(event.target.files || []);
          event.target.value = "";
          const next = new Map(changes);
          for (const file of files) {
            if (!file.size) return setError(`${file.name} is empty.`);
            if (next.get(file.name) || (own.has(file.name) && !next.has(file.name))) return setError(`Use Replace to update ${file.name}.`);
            next.set(file.name, file);
          }
          setError("");
          onChange(next);
        }} /></>}
    </header>
    {error && <p className="brand-empty" role="alert">{error}</p>}
    {!paths.length && <p className="brand-empty muted">No brand files saved.</p>}
    {paths.map(path => {
      const file = changes.get(path);
      const saved = own.get(path);
      const inherited = base.get(path);
      if (file === null) return <div className="asset-removed" key={path}>
        <span role="status">Deleted {path}.{inherited && ` The version from ${orgName} will be used.`}</span>
        <button type="button" aria-label={`Undo deletion of ${path}`} onClick={() => change(path, undefined)}>Undo</button>
      </div>;
      const status = file ? saved ? `Replacing with ${file.name}` : "Added" : saved ? inherited ? "Override" : "" : `Inherited from ${orgName}`;
      return <AssetRow key={path} path={path} saved={saved || (file ? undefined : inherited)} file={file} status={status}
        admin={admin && Boolean(saved || file)} change={value => change(path, value)} />;
    })}
  </section>;
}
