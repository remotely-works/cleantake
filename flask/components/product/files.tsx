"use client";
import { transferAttachment } from "@/lib/product/upload";
import { useRef, useState } from "react";
import { Icon, IconButton, Modal, Pill, copyText, useProduct } from "./ui";
import { Markdown } from "./markdown";
import { downloadFile } from "./library";
import type { Version } from "@/lib/product/types";

export function CodeContext({
  version,
  readonly,
  onFiles,
}: {
  version: Version;
  readonly: boolean;
  onFiles: () => void;
}) {
  const { store, notify } = useProduct();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  return (
    <div className="code-context">
      {version.workingFile ? (
        <button className="working-file" onClick={onFiles}>
          <Icon name="FileArchive" size={15} />
          <span>{version.workingFile.name}</span>
          <Icon name="ChevronRight" size={12} />
        </button>
      ) : (
        <button
          className="no-files"
          disabled={readonly}
          onClick={() => input.current?.click()}
        >
          <Icon name="Plus" size={13} />
          No files yet
        </button>
      )}
      <div className="context-label">
        <small>Context</small>
        {version.notes && (
          <IconButton
            icon="Copy"
            label="Copy Context"
            size={12}
            onClick={() => void copyText(version.notes, notify)}
          />
        )}
      </div>
      {readonly ? (
        <Markdown text={version.notes || "No context yet."} />
      ) : (
        <textarea
          key={`${version.id}-${version.notes}`}
          aria-label="Version Context"
          placeholder="Add Context..."
          defaultValue={version.notes}
          onBlur={async (event) => {
            if (event.target.value !== version.notes) {
              await store.mutate(`versions/${version.id}`, "PATCH", {
                notes: event.target.value,
              });
              notify("Context Saved");
            }
          }}
        />
      )}
      <input
        hidden
        type="file"
        accept=".zip,application/zip"
        ref={input}
        aria-label="Upload Working Files"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setUploading(true);
          try {
            if (!file.name.toLowerCase().endsWith(".zip"))
              throw new Error("Choose a ZIP of working files");
            const uploaded = await transferAttachment(file, file.name, store);
            await store.mutate(`versions/${version.id}`, "PATCH", {
              workingFile: uploaded,
            });
            notify("Working Files Attached");
          } catch (error) {
            notify(String(error));
          } finally {
            setUploading(false);
          }
        }}
      />
      {uploading && <small>Uploading files...</small>}
      <button
        className="subtle small"
        onClick={() =>
          notify(
            "Attach a ZIP of source files and add context so any teammate or agent can continue the work.",
          )
        }
      >
        <Icon name="Info" size={11} />
        About Code
      </button>
    </div>
  );
}
export function WorkingFiles({
  version,
  onClose,
}: {
  version: Version;
  onClose: () => void;
}) {
  const { notify } = useProduct();
  const [files, setFiles] = useState<Record<string, Uint8Array> | null>(null);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  async function inspect() {
    if (!version.workingFile) return;
    setLoading(true);
    try {
      const { unzipSync } = await import("fflate");
      const response = await fetch(version.workingFile.url);
      setFiles(unzipSync(new Uint8Array(await response.arrayBuffer())));
    } catch (error) {
      notify(String(error));
    } finally {
      setLoading(false);
    }
  }
  const content = files && selected ? files[selected] : null;
  const imageMime = /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(selected)
    ? selected.toLowerCase().endsWith(".svg")
      ? "image/svg+xml"
      : "image/" + (selected.split(".").pop()?.replace("jpg", "jpeg") || "png")
    : null;
  const imageUrl =
    content && imageMime
      ? `data:${imageMime};base64,${btoa(Array.from(content, (byte) => String.fromCharCode(byte)).join(""))}`
      : null;
  return (
    <Modal title="Code and Context" wide onClose={onClose}>
      <div className="working-files-header">
        <span>{version.workingFile?.name}</span>
        <Pill
          onClick={() => {
            if (version.workingFile) downloadFile(version.workingFile);
          }}
        >
          <Icon name="Download" />
          Download Files
        </Pill>
        <Pill disabled={loading} onClick={() => void inspect()}>
          {loading ? "Opening..." : "Browse Files"}
        </Pill>
      </div>
      {files && (
        <div className="file-browser">
          <aside>
            {Object.keys(files)
              .filter((path) => !path.endsWith("/"))
              .map((path) => (
                <button
                  className={selected === path ? "selected" : ""}
                  key={path}
                  onClick={() => setSelected(path)}
                >
                  <Icon name="File" size={13} />
                  {path}
                </button>
              ))}
          </aside>
          {imageUrl ? (
            <img className="working-file-image" src={imageUrl} alt={selected} />
          ) : (
            <pre>
              {content
                ? content.subarray(0, 8192).includes(0)
                  ? "Binary file. Download the archive to open it."
                  : new TextDecoder().decode(content)
                : "Select a file to preview"}
            </pre>
          )}
        </div>
      )}
      <div className="modal-body">
        <Markdown text={version.notes || "No context yet."} />
      </div>
    </Modal>
  );
}
