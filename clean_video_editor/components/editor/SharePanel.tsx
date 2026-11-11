"use client";
import { useState } from "react";
import { Check, Copy, ExternalLink, Eye, EyeOff, RefreshCw } from "lucide-react";

type ShareOptions = { access: string; password: string; expiresAt: string | null; pinned: boolean; checkpointId: string | null };
type ShareVersion = { id: string; number: number; label: string };
type Expiration = "never" | "week" | "fortnight" | "month" | "custom";
const localDateTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export function SharePanel({ disabled, version, onCreate }: { disabled: boolean; version?: ShareVersion; onCreate: (options: ShareOptions) => Promise<string | null> }) {
  const [url, setUrl] = useState("");
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [pinned, setPinned] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordCopied, setPasswordCopied] = useState(false);
  const [expiration, setExpiration] = useState<Expiration>("never");
  const [expiresAt, setExpiresAt] = useState("");
  function chooseExpiration(value: Expiration) {
    setExpiration(value);
    if (value === "never") { setExpiresAt(""); return; }
    if (value === "custom") return;
    const date = new Date();
    if (value === "month") {
      const day = date.getDate();
      date.setDate(1); date.setMonth(date.getMonth() + 1);
      date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
    } else date.setDate(date.getDate() + (value === "week" ? 7 : 14));
    setExpiresAt(localDateTime(date));
  }
  return <aside className="editor-right editor-share-panel" aria-label="Share">
    <div className="editor-panel-title"><strong>Share</strong><p>Review link</p></div>
    <div className="editor-share-content">
      <p>Invite others to watch and leave feedback.</p>
      <form onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const expiry = expiresAt ? new Date(expiresAt) : null;
        if (expiration !== "never" && (!expiry || !Number.isFinite(expiry.getTime()) || expiry.getTime() <= Date.now())) {
          setError("Choose an expiration in the future."); return;
        }
        setCreating(true);
        setError("");
        try {
          const next = await onCreate({ access: String(form.get("access")), password, expiresAt: expiry?.toISOString() || null, pinned, checkpointId: pinned ? version?.id || null : null });
          if (next) { setUrl(next); setCopied(false); }
          else setError("Could not create a review link. Try again.");
        } catch { setError("Could not create a review link. Try again."); }
        finally { setCreating(false); }
      }}>
        <fieldset disabled={disabled || creating}>
          <label>Access<select name="access" aria-label="Access" defaultValue="comment"><option value="comment">Can comment</option><option value="view">Can view</option></select></label>
          <section className="editor-share-section">
            <span className="editor-share-field-title">Version</span>
            <label className="editor-share-pin"><input type="checkbox" name="pinned" checked={pinned} disabled={!version} onChange={(event) => setPinned(event.target.checked)} aria-label={version ? `Pin v${version.number}` : "Pin current version"} />
              <span><strong>{version ? `Pin v${version.number}` : "Pin current version"}</strong>{version && <small title={version.label}>{version.label}</small>}</span>
            </label>
            <p className="editor-share-help">{pinned ? "Reviewers will always see this cut, even after new edits." : "The link follows your latest edits. Pin it to share a fixed cut."}</p>
          </section>
          <section className="editor-share-section">
            <div className="editor-share-field-title"><label htmlFor="share-passphrase">Passphrase</label><small>Optional</small></div>
            <div className="editor-share-password">
              <input id="share-passphrase" name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="No passphrase" value={password} onChange={(event) => { setPassword(event.target.value); setPasswordCopied(false); }} />
              {password && <><button type="button" aria-label={showPassword ? "Hide passphrase" : "Show passphrase"} title={showPassword ? "Hide passphrase" : "Show passphrase"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                <button type="button" aria-label={passwordCopied ? "Passphrase copied" : "Copy passphrase"} title="Copy passphrase" onClick={async () => {
                  try { await navigator.clipboard.writeText(password); setPasswordCopied(true); setError(""); }
                  catch { setError("Could not copy the passphrase. Select it and copy it instead."); }
                }}>{passwordCopied ? <Check size={14} /> : <Copy size={14} />}</button></>}
              <button type="button" className="editor-share-generate" onClick={() => {
                const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
                const value = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => alphabet[byte & 63]).join("");
                setPassword(value); setShowPassword(true); setPasswordCopied(false);
              }}><RefreshCw size={12} />Generate</button>
            </div>
          </section>
          <section className="editor-share-section">
            <span className="editor-share-field-title">Expires</span>
            <div className="editor-share-expirations" role="group" aria-label="Link expiration">
              {([["never", "Never"], ["week", "1 week"], ["fortnight", "2 weeks"], ["month", "1 month"], ["custom", "Custom"]] as const).map(([value, label]) =>
                <button key={value} type="button" aria-pressed={expiration === value} onClick={() => chooseExpiration(value)}>{label}</button>)}
            </div>
            {expiration !== "never" && <input name="expiresAt" aria-label="Expires" type="datetime-local" value={expiresAt} onChange={(event) => { setExpiresAt(event.target.value); setExpiration("custom"); }} />}
          </section>
          <button type="submit" className="primary">{creating ? "Creating link…" : "Create review link"}</button>
        </fieldset>
      </form>
      {url && <div className="editor-share-result">
        <label>Review link<input aria-label="Review link" readOnly value={url} onFocus={(event) => event.target.select()} /></label>
        <div><button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(url); setCopied(true); setError(""); }
          catch { setError("Could not copy the link. Select the link and copy it instead."); }
        }}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied" : "Copy link"}</button><a href={url} target="_blank" rel="noreferrer"><ExternalLink size={14} />Open link</a></div>
      </div>}
      {error && <p role="alert">{error}</p>}
    </div>
  </aside>;
}
