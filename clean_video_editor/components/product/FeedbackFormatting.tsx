"use client";
import { useCallback, useSyncExternalStore } from "react";
import type { Editor } from "@tiptap/react";
import { Icon, type IconName } from "./ui";

const formats: { name: string; label: string; icon: IconName; apply: (editor: Editor) => void; attributes?: Record<string, unknown> }[] = [
  { name: "bold", label: "Bold", icon: "Bold", apply: (editor) => { editor.chain().focus().toggleBold().run(); } },
  { name: "italic", label: "Italic", icon: "Italic", apply: (editor) => { editor.chain().focus().toggleItalic().run(); } },
  { name: "heading", label: "Heading", icon: "Heading2", attributes: { level: 2 }, apply: (editor) => { editor.chain().focus().toggleHeading({ level: 2 }).run(); } },
  { name: "bulletList", label: "Bulleted list", icon: "List", apply: (editor) => { editor.chain().focus().toggleBulletList().run(); } },
  { name: "orderedList", label: "Numbered list", icon: "ListOrdered", apply: (editor) => { editor.chain().focus().toggleOrderedList().run(); } },
];
export function FeedbackFormatting({ editor, disabled, onAttach, onContext }: { editor: Editor | null; disabled: boolean; onAttach: () => void; onContext: () => void }) {
  const subscribe = useCallback((listener: () => void) => {
    editor?.on("transaction", listener);
    return () => { editor?.off("transaction", listener); };
  }, [editor]);
  const getSnapshot = useCallback(() => formats.filter((format) => editor?.isActive(format.name, format.attributes)).map((format) => format.name).join(","), [editor]);
  const active = useSyncExternalStore(subscribe, getSnapshot, () => "");
  return <div className="feedback-formatting" role="toolbar" aria-label="Comment formatting">
    {formats.map((format) => <button key={format.name} type="button" title={format.label} aria-label={format.label} aria-pressed={active.split(",").includes(format.name)} disabled={disabled || !editor}
      onMouseDown={(event) => event.preventDefault()} onClick={() => editor && format.apply(editor)}><Icon name={format.icon} size={15} /></button>)}
    <span className="feedback-formatting-divider" />
    <button type="button" title="Attach image or file" aria-label="Attach image or file" disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onAttach}><Icon name="Image" size={15} /></button>
    <button type="button" title="Tag context" aria-label="Tag context" disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onContext}><Icon name="AtSign" size={15} /></button>
  </div>;
}
