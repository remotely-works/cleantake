"use client";
import { useCallback, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { File, History, Layers, MessageSquareMore, Scissors, Video, X, Quote, Workflow, Columns2, ChevronLeft, ChevronRight, ScanEye, Captions, FileText, Palette, BookOpen } from "lucide-react";
import { referenceNames } from "./chat-references";
import { ClippyIcon } from "./ClippyIcon";
import type { ChatReference, Workflows } from "./types";

const icons = { video: Video, asset: File, annotation: MessageSquareMore, version: History, scene: Video, layer: Layers, transcript: Quote, agent: ClippyIcon, brief: FileText, brand: Palette, template: BookOpen };
type Scope = ChatReference["kind"] | "in-view";
type Option = { type: "reference"; reference: ChatReference; group: string }
  | { type: "command"; name: string; description: string; group: string }
  | { type: "category"; scope: Scope; label: string; group: string }
  | { type: "more"; count: number; group: string };
type Props = {
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  value: string;
  workflows?: Workflows;
  onManageWorkflows: () => void;
  onReference?: (reference: ChatReference) => void;
  references: ChatReference[];
  choices: ChatReference[];
  visibleReferences: string[];
  disabled: boolean;
  placeholder: string;
  onChange: (value: string) => void;
  onReferencesChange: (references: ChatReference[]) => void;
  onSubmit: () => void;
};
function caretAnchor(node: HTMLTextAreaElement) {
  const style = getComputedStyle(node);
  const mirror = document.createElement("div");
  for (const key of ["font", "fontSize", "fontFamily", "fontWeight", "lineHeight", "letterSpacing", "padding", "border", "boxSizing", "textIndent"] as const) mirror.style[key] = style[key];
  Object.assign(mirror.style, { position: "fixed", visibility: "hidden", whiteSpace: "pre-wrap", overflowWrap: "break-word", width: `${node.clientWidth}px`, left: "0", top: "0" });
  mirror.textContent = node.value.slice(0, node.selectionStart);
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.append(marker);
  document.body.append(mirror);
  const box = node.getBoundingClientRect();
  const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
  const anchor = { left: box.left + marker.offsetLeft - node.scrollLeft, top: box.top + marker.offsetTop - node.scrollTop, bottom: box.top + marker.offsetTop - node.scrollTop + lineHeight };
  mirror.remove();
  return anchor;
}
export function ChatInput({ inputRef, value, workflows, onManageWorkflows, onReference, references, choices, visibleReferences, disabled, placeholder, onChange, onReferencesChange, onSubmit }: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  const bindInput = useCallback((node: HTMLTextAreaElement | null) => { input.current = node; if (inputRef) inputRef.current = node; }, [inputRef]);
  const menu = useRef<HTMLDivElement>(null);
  const [caret, setCaret] = useState(0);
  const [anchor, setAnchor] = useState<ReturnType<typeof caretAnchor> | null>(null);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [scope, setScope] = useState<{ start: number; kind: Scope } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const before = value.slice(0, caret);
  const referenceMatch = before.match(/(?:^|\s)(@)([^@\n]*)$/);
  const mention = referenceMatch && before.slice(caret - referenceMatch[2].length - 1);
  const tagged = references.some((ref) => mention?.startsWith(ref.token)) || /^@clippy\s/i.test(mention || "");
  const match = (tagged ? null : referenceMatch) || before.match(/(?:^|\s)(\/)([^\s/]*)$/);
  const query = match?.[2].toLowerCase() || "";
  const commands = match?.[1] === "/";
  const start = caret - query.length - 1;
  const currentScope = !commands && scope?.start === start ? scope.kind : null;
  const inView = (choice: ChatReference) => visibleReferences.includes(`${choice.kind}:${choice.id}`);
  const matches = choices.filter((choice) => `${choice.label} ${choice.description || ""} ${referenceNames[choice.kind]} ${choice.kind} ${choice.token}`.toLowerCase().includes(query));
  const scoped = matches.filter((choice) => !currentScope || (currentScope === "in-view" ? inView(choice) : choice.kind === currentScope));
  const ordered = [...scoped.filter(inView), ...scoped.filter((choice) => !inView(choice))];
  const actions = [
    { name: "brief", description: "Draft changes to the brief and protected choices" },
    { name: "brand", description: "Draft changes to brand attributes" },
    { name: "trim", description: "Cut a tagged scene or transcript quote" },
    { name: "compare", description: "Compare two tagged versions in chat" },
    { name: "subtitles", description: "Show, hide, or style spoken captions" },
    { name: "workflows", description: "Create or edit reusable instructions" },
  ];
  let options: Option[];
  if (commands) {
    const saved = (workflows?.items || []).filter((item) => item.name.startsWith(query));
    const visible = expanded || query ? saved : saved.slice(0, 3);
    options = [
      ...visible.map((item): Option => ({ type: "command", name: item.name, description: item.instructions, group: "Workflows" })),
      ...(visible.length < saved.length ? [{ type: "more" as const, count: saved.length - visible.length, group: "Workflows" }] : []),
      ...actions.filter((item) => item.name.startsWith(query)).map((item): Option => ({ type: "command", ...item, group: "Actions" })),
    ];
  } else if (!query && !currentScope) {
    const categories: Scope[] = ["in-view", "brief", "brand", "template", "asset", "scene", "layer", "transcript", "annotation", "version"];
    options = categories.filter((kind) => choices.some((choice) => kind === "in-view" ? inView(choice) : choice.kind === kind)).map((kind) => ({ type: "category", scope: kind, label: kind === "in-view" ? "In view" : referenceNames[kind], group: "" }));
    options.splice(options[0]?.type === "category" && options[0].scope === "in-view" ? 1 : 0, 0, ...choices.filter((choice) => choice.kind === "video").map((reference): Option => ({ type: "reference", reference, group: "" })));
    options.push(...choices.filter((choice) => choice.kind === "agent").map((reference): Option => ({ type: "reference", reference, group: "" })));
  } else {
    const visible = expanded ? ordered : ordered.slice(0, 12);
    options = visible.map((reference): Option => ({ type: "reference", reference, group: currentScope ? "" : inView(reference) ? "In view" : referenceNames[reference.kind] }));
    if (visible.length < ordered.length) options.push({ type: "more", count: ordered.length - visible.length, group: "" });
  }
  const open = Boolean(match && dismissed !== value && !disabled && anchor);
  const selected = Math.min(active, Math.max(0, options.length - 1));
  const selectedOption = options[selected];
  const detail = selectedOption?.type === "command" ? { title: `/${selectedOption.name}`, text: selectedOption.description }
    : selectedOption?.type === "reference" ? { title: selectedOption.reference.label, text: selectedOption.reference.description, kind: referenceNames[selectedOption.reference.kind] } : null;
  const menuId = commands ? "editor-chat-commands" : "editor-reference-options";
  const taggedReferences = references.filter((reference) => value.includes(reference.token));
  function focusAt(position: number) {
    setCaret(position);
    queueMicrotask(() => {
      input.current?.focus();
      input.current?.setSelectionRange(position, position);
      if (input.current) setAnchor(caretAnchor(input.current));
    });
  }
  function back() { setScope(null); setActive(0); setExpanded(false); input.current?.focus(); }
  function choose(option: Option) {
    if (!match) return;
    if (option.type === "category") { setScope({ start, kind: option.scope }); setActive(0); setExpanded(false); input.current?.focus(); return; }
    if (option.type === "more") { setExpanded(true); return; }
    if (option.type === "command" && option.name === "workflows") { onChange(value.slice(0, start) + value.slice(caret)); setDismissed(value); onManageWorkflows(); return; }
    const replacement = option.type === "command" ? `/${option.name} ${["trim", "compare"].includes(option.name) ? "@" : ""}` : option.reference.token + " ";
    const next = value.slice(0, start) + replacement + value.slice(caret);
    onChange(next);
    if (option.type === "reference" && !references.some((item) => item.kind === option.reference.kind && item.id === option.reference.id)) onReferencesChange([...references, option.reference]);
    if (option.type === "reference") onReference?.(option.reference);
    setDismissed(option.type === "command" ? null : next);
    setScope(null); setExpanded(false); setActive(0);
    focusAt(start + replacement.length);
  }
  return (
    <div className="editor-chat-input">
      <textarea ref={bindInput} aria-label="Message Clippy" value={value} placeholder={placeholder} disabled={disabled}
        aria-autocomplete="list" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? menuId : undefined}
        aria-activedescendant={open && options.length ? `editor-reference-${selected}` : undefined}
        onChange={(event) => { onChange(event.target.value); if (scope && event.target.value[scope.start] !== "@") setScope(null); setCaret(event.target.selectionStart); setAnchor(caretAnchor(event.target)); setActive(0); setExpanded(false); setDismissed(null); }}
        onSelect={(event) => { setCaret(event.currentTarget.selectionStart); setAnchor(caretAnchor(event.currentTarget)); }}
        onFocus={() => { setCaret(input.current?.selectionStart || 0); setDismissed(null); if (input.current) setAnchor(caretAnchor(input.current)); }}
        onBlur={(event) => { if (!menu.current?.contains(event.relatedTarget)) setDismissed(value); }}
        onScroll={(event) => setAnchor(caretAnchor(event.currentTarget))}
        onKeyDown={(event) => {
          if (open && currentScope && !query && ["ArrowLeft", "Backspace"].includes(event.key)) { event.preventDefault(); back(); }
          else if (open && options.length && ["ArrowDown", "ArrowUp", "Enter", "Tab", "ArrowRight"].includes(event.key) && !event.metaKey && !event.ctrlKey) {
            if (event.key === "ArrowRight" && selectedOption.type !== "category") return;
            event.preventDefault();
            if (["Enter", "Tab", "ArrowRight"].includes(event.key)) choose(options[selected]);
            else {
              const next = (selected + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
              setActive(next);
              queueMicrotask(() => menu.current?.querySelectorAll("[role=option]")[next]?.scrollIntoView({ block: "nearest" }));
            }
          } else if (event.key === "Escape") { event.preventDefault(); setDismissed(value); setScope(null); }
          else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); onSubmit(); }
        }} />
      {taggedReferences.length > 0 && <div className="editor-chat-references">
        {taggedReferences.map((reference) => {
          const Icon = icons[reference.kind];
          return <button type="button" className="editor-reference-chip" key={`${reference.kind}:${reference.id}`} title={`${referenceNames[reference.kind]} · ${reference.description || reference.label}`} aria-label={`Remove reference: ${reference.label}`}
            onClick={() => { onChange(value.replaceAll(reference.token, "").replace(/ {2,}/g, " ")); onReferencesChange(references.filter((item) => item !== reference)); }}><Icon size={12} /><span>{reference.label}</span><X size={10} /></button>;
        })}
      </div>}
      {open && anchor && createPortal(<div className="editor-chat-popover" ref={(node) => {
        if (!node) return;
        const place = () => {
          if (!input.current) return;
          const cursor = caretAnchor(input.current);
          const width = Math.min(320, innerWidth - 24);
          const left = Math.min(Math.max(12, cursor.left), innerWidth - width - 12);
          node.style.width = `${width}px`;
          const height = node.getBoundingClientRect().height;
          node.style.left = `${left}px`;
          const top = Math.max(12, cursor.bottom + height + 8 < innerHeight - 12 ? cursor.bottom + 6 : cursor.top - height - 6);
          node.style.top = `${top}px`;
          node.dataset.detailSide = left + width + 276 < innerWidth ? "right" : left > 276 ? "left" : "hidden";
          const detail = node.querySelector<HTMLElement>(".editor-reference-detail");
          if (detail) detail.style.top = `${Math.min(0, innerHeight - 12 - top - detail.getBoundingClientRect().height)}px`;
        };
        const outside = (event: PointerEvent) => {
          if (!node.contains(event.target as Node) && !input.current?.parentElement?.contains(event.target as Node)) setDismissed(value);
        };
        const scroll = (event: Event) => { if (!node.contains(event.target as Node)) place(); };
        place();
        document.addEventListener("pointerdown", outside);
        window.addEventListener("resize", place);
        window.addEventListener("scroll", scroll, true);
        return () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("resize", place); window.removeEventListener("scroll", scroll, true); };
      }}>
        <div ref={menu} className="editor-reference-menu" id={menuId} role="listbox" aria-label={commands ? "Chat commands" : "Project references"}>
          {currentScope && <button type="button" className="editor-reference-back" aria-label="Back to context categories" onMouseDown={(event) => event.preventDefault()} onClick={back}><ChevronLeft size={13} />{currentScope === "in-view" ? "In view" : referenceNames[currentScope]}</button>}
          {!options.length && <p>No matches</p>}
          {options.map((option, index) => {
            const Icon = option.type === "category" ? option.scope === "in-view" ? ScanEye : icons[option.scope]
              : option.type === "command" ? option.name === "trim" ? Scissors : option.name === "compare" ? Columns2 : option.name === "subtitles" ? Captions : Workflow
              : option.type === "reference" ? icons[option.reference.kind] : ChevronRight;
            return <div key={option.type === "command" ? `command:${option.name}` : option.type === "reference" ? `${option.reference.kind}:${option.reference.id}` : option.type === "category" ? option.scope : `more:${option.group}`}>
              {option.group && (index === 0 || option.group !== options[index - 1].group) && <small>{option.group}</small>}
              <button type="button" id={`editor-reference-${index}`} role="option" aria-label={option.type === "command" ? `/${option.name}` : option.type === "reference" ? `${referenceNames[option.reference.kind]}: ${option.reference.label}` : option.type === "category" ? option.label : `Show ${option.count} more`}
                aria-selected={index === selected} className={option.type === "more" ? "editor-reference-more" : ""}
                onMouseEnter={() => setActive(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}>
                <Icon size={15} /><span><strong>{option.type === "command" ? `/${option.name}` : option.type === "reference" ? option.reference.label : option.type === "category" ? option.label : `Show ${option.count} more`}</strong>
                  {option.type === "command" && <small>{option.description}</small>}</span>
                {option.type === "category" && <ChevronRight size={12} className="editor-reference-chevron" />}
                {option.type === "reference" && <small className="editor-reference-meta">{option.reference.description}</small>}
              </button>
            </div>;
          })}
        </div>
        {detail && <aside className="editor-reference-detail"><strong>{detail.title}</strong>{"kind" in detail && <small>{detail.kind}</small>}<p>{detail.text}</p></aside>}
      </div>, document.body)}
    </div>
  );
}
