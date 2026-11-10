"use client";
import { useCallback, type RefObject } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "@tiptap/markdown";

export function RichEditor({
  editorRef,
  label,
  placeholder,
  onChange,
  onFocus,
  onSubmit,
  onEscape,
  onMenuKey,
  onEditor,
}: {
  editorRef: RefObject<Editor | null>;
  label: string;
  placeholder: string;
  onChange: (markdown: string) => void;
  onFocus: () => void;
  onSubmit: () => void;
  onEscape: () => void;
  onMenuKey: (event: KeyboardEvent) => boolean;
  onEditor?: (editor: Editor | null) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      Markdown,
      Placeholder.configure({
        placeholder: ({ editor }) =>
          editor.view.dom
            .closest(".rich-editor")
            ?.getAttribute("data-placeholder") || placeholder,
      }),
    ],
    content: "",
    editorProps: {
      attributes: {
        "aria-label": label,
        role: "textbox",
        "aria-multiline": "true",
      },
    },
    onFocus: ({ editor }) => {
      onFocus();
      queueMicrotask(() => {
        if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr);
      });
    },
    onUpdate: ({ editor }) => onChange(editor.getMarkdown()),
  });
  const bind = useCallback((node: HTMLDivElement | null) => {
    editorRef.current = node ? editor : null;
    onEditor?.(node ? editor : null);
    if (node && editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr);
  }, [editor, editorRef, onEditor]);
  return (
    <div
      ref={bind}
      className="rich-editor"
      data-placeholder={placeholder}
      onKeyDownCapture={(event) => {
        if (onMenuKey(event.nativeEvent)) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          onSubmit();
        } else if (event.key === "Escape") onEscape();
      }}
    >
      <EditorContent editor={editor} />
    </div>
  );
}
