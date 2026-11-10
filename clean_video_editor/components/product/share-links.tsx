"use client";
import { useState } from "react";
import { copyText, Pill, useProduct } from "./ui";

export function ShareLinks({ assetId }: { assetId: string }) {
  const { data, store, notify } = useProduct();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [versionId, setVersionId] = useState("");
  const [comments, setComments] = useState(true);
  const [download, setDownload] = useState(false);
  const [busy, setBusy] = useState(false);
  const asset = data.assets.find((value) => value.id === assetId);
  const links = data.shareLinks.filter((value) => value.assetId === assetId);
  const observedAt = Date.parse(data.observedAt || "1970-01-01");
  async function create() {
    setBusy(true);
    try {
      await store.mutate("share-links", "POST", {
        assetId,
        name: name || "Review link",
        password,
        expiresAt: expiresAt
          ? new Date(`${expiresAt}T23:59:59`).toISOString()
          : null,
        versionId: versionId || null,
        allowComments: comments,
        allowDownload: download,
      });
      setPassword("");
      setName("");
      notify("Independent review link created");
    } catch (error) {
      notify(String(error));
    } finally {
      setBusy(false);
    }
  }
  async function update(id: string, body: Record<string, unknown>) {
    try {
      await store.mutate(`share-links/${id}`, "PATCH", body);
    } catch (error) {
      notify(String(error));
    }
  }
  return (
    <section className="workflow-form independent-links">
      <h3>Independent review links</h3>
      <label>
        Link name
        <input
          aria-label="Share link name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Client review"
        />
      </label>
      <label>
        Version
        <select
          aria-label="Share version policy"
          value={versionId}
          onChange={(event) => setVersionId(event.target.value)}
        >
          <option value="">Always latest version</option>
          {asset?.versionIds.map((id) => (
            <option key={id} value={id}>
              {data.versions.find((value) => value.id === id)?.name} · {id}
            </option>
          ))}
        </select>
      </label>
      <div className="workflow-actions">
        <label>
          Passphrase
          <input
            aria-label="Share passphrase"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
          />
        </label>
        <label>
          Expires
          <input
            aria-label="Share expiration"
            type="date"
            value={expiresAt}
            onChange={(event) => setExpiresAt(event.target.value)}
          />
        </label>
      </div>
      <label className="workflow-check">
        <input
          type="checkbox"
          checked={comments}
          onChange={(event) => setComments(event.target.checked)}
        />
        Allow comments
      </label>
      <label className="workflow-check">
        <input
          type="checkbox"
          checked={download}
          onChange={(event) => setDownload(event.target.checked)}
        />
        Allow downloads
      </label>
      <Pill primary disabled={busy} onClick={() => void create()}>
        Create independent link
      </Pill>
      {links.map((link) => (
        <div key={link.id} className="workflow-task">
          <strong>{link.name}</strong>
          <small>
            {link.revokedAt
              ? "Revoked"
              : link.expiresAt && Date.parse(link.expiresAt) <= observedAt
                ? "Expired"
                : "Active"}{" "}
            · {link.versionId ? "Pinned version" : "Latest version"}
            {link.passwordProtected ? " · Passphrase protected" : ""}
            {link.expiresAt
              ? ` · Until ${new Date(link.expiresAt).toLocaleDateString()}`
              : ""}
          </small>
          <div className="workflow-actions">
            <Pill
              onClick={() =>
                void copyText(`${location.origin}/s/${link.id}`, notify)
              }
            >
              Copy link
            </Pill>
            <a
              className="pill"
              href={`/s/${link.id}`}
              target="_blank"
              rel="noreferrer"
            >
              Preview
            </a>
            {!link.revokedAt && (
              <Pill onClick={() => void update(link.id, { revoked: true })}>
                Revoke
              </Pill>
            )}
          </div>
          {!link.revokedAt && (
            <div className="workflow-actions">
              <label className="workflow-check">
                <input
                  type="checkbox"
                  checked={link.allowComments}
                  onChange={(event) =>
                    void update(link.id, {
                      allowComments: event.target.checked,
                    })
                  }
                />
                Comments
              </label>
              <label className="workflow-check">
                <input
                  type="checkbox"
                  checked={link.allowDownload}
                  onChange={(event) =>
                    void update(link.id, {
                      allowDownload: event.target.checked,
                    })
                  }
                />
                Downloads
              </label>
            </div>
          )}
        </div>
      ))}
      <p className="muted small">
        These links use separate access controls. The local owner workspace
        remains local-only.
      </p>
    </section>
  );
}
