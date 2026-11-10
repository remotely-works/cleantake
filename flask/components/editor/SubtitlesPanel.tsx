"use client";
import { useState } from "react";
import { Captions } from "lucide-react";
import type { EditorState } from "./types";

const styles = [
  { id: "clean", name: "Clean", description: "Regular white text, a subtle dark shadow, and no background box." },
  { id: "boxed", name: "Boxed", description: "White text on a dark translucent rounded background with modest padding." },
  { id: "bold", name: "Bold", description: "Bold, high-contrast text with a restrained dark outline." },
];
type Props = { preview: EditorState["preview"]; disabled: boolean; onVisibility: (enabled: boolean) => Promise<unknown>; onAgentEdit: (request: string) => Promise<unknown> };
export function SubtitlesPanel({ preview, disabled, onVisibility, onAgentEdit }: Props) {
  const tracks = preview.subtitles || [];
  const [pendingVisibility, setPendingVisibility] = useState<boolean | null>(null);
  const [sending, setSending] = useState(false);
  const enabled = pendingVisibility ?? tracks.some((track) => track.enabled);
  const blocked = disabled || pendingVisibility !== null || sending;
  async function setVisible(value: boolean) {
    setPendingVisibility(value);
    try { await onVisibility(value); }
    finally { setPendingVisibility(null); }
  }
  async function requestEdit(text: string) {
    setSending(true);
    try { await onAgentEdit(text); }
    finally { setSending(false); }
  }
  const currentStyle = tracks.length && tracks.every((track) => track.style === tracks[0].style) ? tracks[0].style : "custom";
  return <aside className="editor-right editor-subtitles-panel" aria-label="Subtitles">
    <div className="editor-panel-title"><strong>Subtitles</strong><p>Speech on screen</p></div>
    <div className="editor-subtitles-content">
      {tracks.length ? <>
        <label className="editor-subtitle-toggle"><span>Show subtitles</span><input type="checkbox" aria-label="Show subtitles" checked={enabled} disabled={blocked} onChange={(event) => void setVisible(event.target.checked)} /></label>
        <div className="editor-subtitle-styles" role="group" aria-label="Subtitle style">
          {styles.map((style) => <button key={style.id} className={`editor-subtitle-style ${style.id}`} disabled={blocked || !enabled} aria-label={`${style.name} subtitles`} aria-pressed={currentStyle === style.id}
            onClick={() => void requestEdit(`Restyle only the existing subtitle tracks marked data-track-kind="captions" with the ${style.name} style: ${style.description} Preserve every subtitle word, timing, language, and all non-caption content. Keep existing word emphasis and animation timing where compatible. Apply the styling to the actual subtitle source, including imported compositions. Set data-flask-subtitle-style="${style.id}" on each caption host after applying it. Do not mistake headings or decorative subtitles for spoken captions.`)}>
            <span>Make it clear.</span><small>{style.name}</small>
          </button>)}
        </div>
        <p className="editor-subtitle-help">{enabled ? "CleanTake applies the style to your subtitles." : "Turn subtitles on to change their style."}</p>
      </> : <div className="editor-subtitles-empty"><Captions size={24} /><p>No subtitle track yet.</p><button disabled={blocked} onClick={() => void requestEdit('Add synchronized subtitles for the narration already in this video. Use the real speech and its timing; do not invent a transcript. Keep subtitle groups inside a HyperFrames host marked data-track-kind="captions". Preserve all existing visuals, speech and duration. If there is no narration or reliable timing, ask one focused question before changing anything.')}>Add subtitles with AI</button></div>}
    </div>
  </aside>;
}
