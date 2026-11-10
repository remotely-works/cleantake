"use client";
import { useCallback, useRef, useState, type RefObject } from "react";
import { File, History, Layers, MessageSquareMore, Scissors, AtSign, Video, X, Quote, Workflow, Columns2, Sparkles } from "lucide-react";
import { referenceNames } from "./chat-references";
import type { ChatReference, Workflows } from "./types";

const icons = { asset: File, annotation: MessageSquareMore, version: History, scene: Video, layer: Layers, transcript: Quote, agent: Sparkles };
type Option = { type: "reference"; reference: ChatReference; group: string } | { type: "command"; name: string; description: string; group: string };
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
export function ChatInput({ inputRef, value, workflows, onManageWorkflows, onReference, references, choices, visibleReferences, disabled, placeholder, onChange, onReferencesChange, onSubmit }: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  const bindInput = useCallback((node: HTMLTextAreaElement | null) => { input.current = node; if (inputRef) inputRef.current = node; }, [inputRef]);
  const menu = useRef<HTMLDivElement>(null);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const before = value.slice(0, caret);
  const referenceMatch = before.match(/(?:^|\s)(@)([^@\n]*)$/);
  const mention = referenceMatch && before.slice(caret - referenceMatch[2].length - 1);
  const tagged = references.some((ref) => mention?.startsWith(ref.token)) || /^@clippy\s/i.test(mention || "");
  const match = (tagged ? null : referenceMatch) || before.match(/(?:^|\s)(\/)([^\s/]*)$/);
  const query = match?.[2].toLowerCase() || "";
  const commands = match?.[1] === "/";
  const shown = choices.filter((choice) => `${choice.label} ${choice.description || ""} ${referenceNames[choice.kind]} ${choice.token}`.toLowerCase().includes(query));
  const inView = (choice: ChatReference) => visibleReferences.includes(`${choice.kind}:${choice.id}`);
  const counts = new Map<string, number>();
  const filtered = query ? shown.slice(0, 30) : shown.filter((choice) => {
    if (inView(choice)) return true;
    const count = counts.get(choice.kind) || 0;
    counts.set(choice.kind, count + 1);
    return count < 3;
  });
  const ordered = [...filtered.filter(inView), ...filtered.filter((choice) => !inView(choice))];
  const actions = [
    { name: "trim", description: "Cut a tagged scene or transcript quote" },
    { name: "compare", description: "Compare two tagged versions in chat" },
    { name: "subtitles", description: "Show, hide, or style spoken captions" },
    { name: "workflows", description: "Create or edit reusable instructions" },
  ];
  const options: Option[] = commands
    ? [...actions.filter((item) => item.name.startsWith(query)).map((item): Option => ({ type: "command", ...item, group: "Actions" })), ...(workflows?.items || []).filter((item) => item.name.startsWith(query)).map((item): Option => ({ type: "command", name: item.name, description: item.instructions, group: "Workflows" }))]
    : ordered.map((reference): Option => ({ type: "reference", reference, group: inView(reference) ? "In view" : referenceNames[reference.kind] }));
  const open = Boolean(match && dismissed !== value && !disabled);
  const selected = Math.min(active, Math.max(0, options.length - 1));
  const menuId = commands ? "editor-chat-commands" : "editor-reference-options";
  function focusAt(position: number) {
    setCaret(position);
    queueMicrotask(() => {
      input.current?.focus();
      input.current?.setSelectionRange(position, position);
    });
  }
  function choose(option: Option) {
    if (!match) return;
    const start = caret - query.length - 1;
    if (option.type === "command" && option.name === "workflows") { onChange(value.slice(0, start) + value.slice(caret)); setDismissed(value); onManageWorkflows(); return; }
    const replacement = option.type === "command" ? `/${option.name} ${["trim", "compare"].includes(option.name) ? "@" : ""}` : option.reference.token + " ";
    const next = value.slice(0, start) + replacement + value.slice(caret);
    onChange(next);
    if (option.type === "reference" && !references.some((item) => item.kind === option.reference.kind && item.id === option.reference.id)) onReferencesChange([...references, option.reference]);
    if (option.type === "reference") onReference?.(option.reference);
    setDismissed(option.type === "command" ? null : next);
    setActive(0);
    focusAt(start + replacement.length);
  }
  return (
    <div className="editor-chat-input">
      <textarea ref={bindInput} aria-label="Message Clippy" value={value} placeholder={placeholder} disabled={disabled}
        aria-autocomplete="list" aria-haspopup="listbox" aria-controls={open ? menuId : undefined}
        aria-activedescendant={open && options.length ? `editor-reference-${selected}` : undefined}
        onChange={(event) => { onChange(event.target.value); setCaret(event.target.selectionStart); setActive(0); setDismissed(null); }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onFocus={() => { setCaret(input.current?.selectionStart || 0); setDismissed(null); }}
        onBlur={(event) => { if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) setDismissed(value); }}
        onKeyDown={(event) => {
          if (open && options.length && ["ArrowDown", "ArrowUp", "Enter", "Tab"].includes(event.key) && !event.metaKey && !event.ctrlKey) {
            event.preventDefault();
            if (event.key === "Enter" || event.key === "Tab") choose(options[selected]);
            else {
              const next = (selected + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
              setActive(next);
              queueMicrotask(() => menu.current?.querySelectorAll("[role=option]")[next]?.scrollIntoView({ block: "nearest" }));
            }
          } else if (event.key === "Escape") { event.preventDefault(); setDismissed(value); }
          else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); onSubmit(); }
        }} />
      <div className="editor-chat-references">
        <button type="button" className="editor-add-context" aria-label="Add context" disabled={disabled}
          onClick={() => { const next = value + (value && !/\s$/.test(value) ? " @" : "@"); onChange(next); setDismissed(null); setActive(0); focusAt(next.length); }}><AtSign size={12} /> Add context</button>
        {references.filter((reference) => value.includes(reference.token)).map((reference) => {
          const Icon = icons[reference.kind];
          return <button type="button" className="editor-reference-chip" key={`${reference.kind}:${reference.id}`} title={`${referenceNames[reference.kind]} · ${reference.description || reference.label}`} aria-label={`Remove reference: ${reference.label}`}
            onClick={() => { onChange(value.replaceAll(reference.token, "").replace(/ {2,}/g, " ")); onReferencesChange(references.filter((item) => item !== reference)); }}><Icon size={12} /><span>{reference.label}</span><X size={10} /></button>;
        })}
      </div>
      {open && <div ref={menu} className="editor-reference-menu" id={menuId} role="listbox" aria-label={commands ? "Chat commands" : "Project references"}>
        {!options.length && <p>{commands ? "No matching actions" : "No matching references"}</p>}
        {options.map((option, index) => {
          const Icon = option.type === "command" ? option.name === "trim" ? Scissors : option.name === "compare" ? Columns2 : Workflow : icons[option.reference.kind];
          return <div key={option.type === "command" ? option.name : `${option.reference.kind}:${option.reference.id}`}>
            {(index === 0 || option.group !== options[index - 1].group) && <small>{option.group}</small>}
            <button type="button" id={`editor-reference-${index}`} role="option" aria-label={option.type === "command" ? `/${option.name}` : `${referenceNames[option.reference.kind]}: ${option.reference.label}`} aria-selected={index === selected}
              onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}>
              <Icon size={15} /><span><strong>{option.type === "command" ? `/${option.name}` : option.reference.label}</strong><small>{option.type === "command" ? option.description : option.reference.description}</small></span>
            </button>
          </div>;
        })}
      </div>}
    </div>
  );
}
