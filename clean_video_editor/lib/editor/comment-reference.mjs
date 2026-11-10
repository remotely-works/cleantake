export function commentReference(comment, parent) {
  const anchor = comment.selection || parent?.selection;
  const format = (value) => {
    const tenths = Math.round(Math.max(0, value || 0) * 10);
    return `${Math.floor(tenths / 600)}:${Math.floor(tenths / 10 % 60).toString().padStart(2, "0")}${tenths % 10 ? `.${tenths % 10}` : ""}`;
  };
  const author = !comment.author || comment.author === "You" ? "Jan Carbonell" : comment.author;
  const scope = anchor ? `${anchor.name} · ${format(anchor.time ?? anchor.start)}${anchor.end !== undefined ? `–${format(anchor.end)}` : ""}` : "General";
  return {
    kind: "annotation", id: comment.id, token: `@comment-${comment.id}`,
    label: `${author} · ${scope}`,
    description: [comment.text || comment.transcript || "Comment", comment.recording && "Voice note", comment.strokes?.length && "Drawing", ...(comment.tags || [])].filter(Boolean).join(" · "),
  };
}
