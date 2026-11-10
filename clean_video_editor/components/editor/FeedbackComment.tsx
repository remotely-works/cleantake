"use client";
import { Check, Pencil, Sparkles, MessageSquarePlus } from "lucide-react";
import { Avatar, avatarInitials } from "../product/ui";
import { Markdown } from "../product/markdown";
import defaultLabels from "@/lib/product/default-labels.json";
import { formatFeedbackTime } from "../product/FeedbackTiming";
import { referenceNames } from "./chat-references";
import type { ChatReference, Entry } from "./types";

const reviewerColors = ["#b4a1d5", "#8ebfcb", "#c6ad7c", "#8db698", "#d5a0aa", "#9aaee1", "#c2ba8b", "#b1aa9d"];
export function feedbackAvatarColors(entries: Entry[]) {
  const colors = new Map<string, string>();
  for (const entry of entries) {
    if (entry.role !== "comment") continue;
    const initials = avatarInitials(!entry.author || entry.author === "You" ? "Jan Carbonell" : entry.author);
    if (!colors.has(initials)) colors.set(initials, reviewerColors[colors.size % reviewerColors.length]);
  }
  return colors;
}
export function FeedbackComment({ entry, projectId, color, disabled, hasRequestedEdit, onInspect, onReference, onFix, onAddToChat, onReply, onDone, onViewEdit }: {
  entry: Entry; projectId: string; color?: string; disabled?: boolean; hasRequestedEdit?: boolean;
  onInspect?: () => void; onReference?: (reference: ChatReference) => void; onFix?: () => void;
  onReply?: () => void; onDone?: () => void; onViewEdit?: () => void;
  onAddToChat?: () => void;
}) {
  const author = !entry.author || entry.author === "You" ? "Jan Carbonell" : entry.author;
  const selection = entry.selection;
  const references = (entry.references || []).filter((reference) =>
    !(reference.kind === "scene" && reference.id === selection?.sceneId) &&
    !(reference.kind === "layer" && reference.id === selection?.id));
  const text = entry.demo ? (entry.text || "").replace(/^\[Demo(?: · AI voice)?\]\s*/, "") : entry.text || "";
  const time = selection ? `${formatFeedbackTime(selection.time ?? selection.start ?? 0)}${selection.end !== undefined ? `–${formatFeedbackTime(selection.end)}` : ""}` : "";
  return <div className={`editor-message comment editor-feedback-comment${entry.replyTo ? " editor-feedback-reply-message" : ""}`}>
    <header title={`Posted ${new Date(entry.at).toLocaleString()}`}>
      <span className="editor-feedback-author"><Avatar name={author} color={color} size={21} /><span>{author}</span></span>
      {!!entry.tags?.length && <span className="editor-feedback-tags">{entry.tags.map((id) => {
        const label = defaultLabels.find((item) => item.id === id);
        return label ? <span key={id} style={{ color: label.color }}>{label.name}</span> : null;
      })}</span>}
      {selection && <button type="button" className="context-chip" title={`${selection.name} · ${time}`} aria-label={`View feedback: ${selection.name} at ${time}`} onClick={onInspect}>
        {!!entry.strokes?.length && <Pencil size={10} aria-label="Includes drawing" />}
        <span>{selection.name}</span><small>{time}</small>
      </button>}
      {entry.demo && <span className="editor-feedback-demo" title="Fictional reviewer and sample feedback">Demo</span>}
      {entry.replyTo && <button type="button" className="editor-comment-context" aria-label="Add reply to chat" title="Add this reply to chat" disabled={disabled} onClick={onAddToChat}><MessageSquarePlus size={12} /></button>}
    </header>
    <Markdown text={text} />
    {(entry.recording || entry.recordingMedia) && <audio controls aria-label={`Voice note from ${author}${entry.demo ? " (AI-generated demo)" : ""}`} src={entry.recordingMedia?.url || `/api/editor/projects/${projectId}/recordings/${entry.recording}`} />}
    {entry.visuals?.map((visual) => <video key={visual.file.key} className="editor-feedback-video" controls src={visual.file.url} />)}
    {entry.attachments?.map((file) => <a key={file.key} href={file.url} target="_blank" rel="noreferrer">{file.name}</a>)}
    {!!references.length && <div className="editor-message-references">{references.map((reference) => <button type="button" key={`${reference.kind}:${reference.id}`} title={`${referenceNames[reference.kind]}: ${reference.label}`} onClick={() => onReference?.(reference)}>{reference.kind === "transcript" ? `“${reference.label}”` : reference.label}</button>)}</div>}
    {!entry.replyTo && (onReply || onDone || onFix || onAddToChat) && <div className="editor-comment-actions">
      {onReply && <button type="button" disabled={disabled} onClick={onReply}>Reply</button>}
      {onDone && <button type="button" disabled={disabled} onClick={onDone}><Check size={11} />Done</button>}
      {onFix && <button type="button" disabled={disabled} onClick={onFix} title="Ask Clippy to address this feedback"><Sparkles size={11} />Try a fix</button>}
      {onAddToChat && <button type="button" disabled={disabled} onClick={onAddToChat} title="Reference this comment in Clippy"><MessageSquarePlus size={11} />Add to chat</button>}
      {hasRequestedEdit && <button type="button" onClick={onViewEdit}>View edit</button>}
    </div>}
  </div>;
}
