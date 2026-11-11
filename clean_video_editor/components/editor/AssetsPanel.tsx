"use client";
import { useRef, useState } from "react";
import { AtSign, FileAudio, FileType, Image as ImageIcon, RefreshCw, Trash2, Upload, Video } from "lucide-react";
import type { ProjectAsset } from "./types";

const icons = { video: Video, audio: FileAudio, image: ImageIcon, font: FileType };
const order: ProjectAsset["type"][] = ["video", "image", "audio", "font"];
const labels = { video: "Video", image: "Images", audio: "Audio", font: "Fonts" };
const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

type Props = {
  assets: ProjectAsset[];
  fileUrl: (path: string) => string;
  disabled: boolean;
  onUpload: (files: File[]) => Promise<void>;
  onReplace: (asset: ProjectAsset, file: File) => Promise<void>;
  onDelete: (asset: ProjectAsset) => Promise<void>;
  onReference: (asset: ProjectAsset) => void;
};

export function AssetsPanel({ assets, fileUrl, disabled, onUpload, onReplace, onDelete, onReference }: Props) {
  const upload = useRef<HTMLInputElement>(null);
  const replace = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<ProjectAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = disabled || busy;
  async function run(work: () => Promise<void>) {
    setBusy(true);
    try { await work(); } finally { setBusy(false); }
  }
  return <aside className="editor-right editor-assets-panel" aria-label="Assets">
    <div className="editor-panel-title">
      <strong>Assets</strong><p>Files this video can use</p>
      <button type="button" className="editor-assets-add" disabled={blocked} onClick={() => upload.current?.click()}><Upload size={13} />Add files</button>
    </div>
    <input ref={upload} type="file" multiple hidden aria-label="Add project assets" onChange={(event) => {
      const files = Array.from(event.target.files || []);
      event.target.value = "";
      if (files.length) void run(() => onUpload(files));
    }} />
    <input ref={replace} type="file" hidden aria-label="Replace project asset" onChange={(event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file && target) void run(() => onReplace(target, file));
    }} />
    <div className="editor-assets-content">
      {!assets.length && <p className="editor-assets-empty">No media yet. Add images, video, audio or fonts, then mention them in chat with @.</p>}
      {order.filter((type) => assets.some((asset) => asset.type === type)).map((type) => {
        const Icon = icons[type];
        return <section key={type} aria-label={labels[type]}>
          <h4>{labels[type]}</h4>
          <ul>
            {assets.filter((asset) => asset.type === type).map((asset) => {
              const used = asset.layers.length ? asset.layers.join(", ") : asset.usedBy.length ? asset.usedBy.join(", ") : "";
              return <li key={asset.path} className="editor-asset" data-asset-path={asset.path}>
                <div className="editor-asset-preview">
                  {type === "image" ? <img src={fileUrl(asset.path)} alt="" loading="lazy" /> : type === "video" ? <video src={fileUrl(asset.path)} preload="metadata" muted /> : <Icon size={18} />}
                </div>
                <div className="editor-asset-info">
                  <strong title={asset.path}>{asset.name}</strong>
                  <small>{size(asset.size)} · {used ? `Used by ${used}` : "Not used yet"}</small>
                </div>
                <div className="editor-asset-actions">
                  <button type="button" aria-label={`Mention ${asset.name} in chat`} title="Mention in chat" disabled={blocked} onClick={() => onReference(asset)}><AtSign size={13} /></button>
                  <button type="button" aria-label={`Replace ${asset.name}`} title="Replace with a new file of the same type" disabled={blocked} onClick={() => { setTarget(asset); replace.current?.click(); }}><RefreshCw size={13} /></button>
                  <button type="button" aria-label={`Delete ${asset.name}`} title={asset.usedBy.length ? "Remove it from the video first" : "Delete"} disabled={blocked || asset.usedBy.length > 0} onClick={() => void run(() => onDelete(asset))}><Trash2 size={13} /></button>
                </div>
              </li>;
            })}
          </ul>
        </section>;
      })}
    </div>
  </aside>;
}
