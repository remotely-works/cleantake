"use client";
import { useRef, useState } from "react";
import { AtSign, File, History, Layers, MessageSquareMore, Scissors, Video, X } from "lucide-react";
import { referenceNames } from "./chat-references";
import type { ChatReference } from "./types";

const icons = { asset: File, annotation: MessageSquareMore, version: History, scene: Video, layer: Layers };
type Props = {
  value: string;
  references: ChatReference[];
  choices: ChatReference[];
  disabled: boolean;
  placeholder: string;
  onChange: (value: string) => void;
  onReferencesChange: (references: ChatReference[]) => void;
  onSubmit: () => void;
};
export function ChatInput({ value, references, choices, disabled, placeholder, onChange, onReferencesChange, onSubmit }: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const match = value.slice(0, caret).match(/(?:^|\s)@([^\s@]*)$/);
  const query = match?.[1].toLowerCase() || "";
  const slashMatch = value.slice(0, caret).match(/^\s*\/(\w*)$/);
  const commandQuery = slashMatch?.[1].toLowerCase() || "";
  const shown = choices.filter((choice) => `${choice.label} ${choice.description || ""} ${referenceNames[choice.kind]} ${choice.token}`.toLowerCase().includes(query));
  const counts = new Map<string, number>();
  const options = query ? shown.slice(0, 30) : shown.filter((choice) => {
    const count = counts.get(choice.kind) || 0;
    counts.set(choice.kind, count + 1);
    return count < 3;
  });
  const referencesOpen = Boolean(match && dismissed !== value && !disabled);
  const commandsOpen = Boolean(slashMatch && dismissed !== value && !disabled);
  const trimMatches = "trim".startsWith(commandQuery);
  const open = referencesOpen || commandsOpen;
  const optionCount = commandsOpen ? Number(trimMatches) : options.length;
  const selected = Math.min(active, Math.max(0, optionCount - 1));
  function focusAt(position: number) {
    setCaret(position);
    queueMicrotask(() => {
      input.current?.focus();
      input.current?.setSelectionRange(position, position);
    });
  }
  function choose(reference: ChatReference) {
    if (!match) return;
    const start = caret - query.length - 1;
    const next = value.slice(0, start) + reference.token + " " + value.slice(caret);
    onChange(next);
    if (!references.some((item) => item.kind === reference.kind && item.id === reference.id)) onReferencesChange([...references, reference]);
    setDismissed(next);
    focusAt(start + reference.token.length + 1);
  }
  function chooseTrim() {
    const start = caret - commandQuery.length - 1;
    const next = value.slice(0, start) + "/trim @scene:" + value.slice(caret);
    onChange(next);
    setDismissed(null);
    setActive(0);
    focusAt(start + "/trim @scene:".length);
  }
  return (
    <div className="editor-chat-input">
      <textarea ref={input} aria-label="Message CleanTake" value={value} placeholder={placeholder} disabled={disabled}
        aria-autocomplete="list" aria-haspopup="listbox" aria-controls={commandsOpen ? "editor-chat-commands" : referencesOpen ? "editor-reference-options" : undefined}
        aria-activedescendant={open && optionCount ? commandsOpen ? "editor-command-trim" : `editor-reference-${selected}` : undefined}
        onChange={(event) => { onChange(event.target.value); setCaret(event.target.selectionStart); setActive(0); setDismissed(null); }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onFocus={() => { setCaret(input.current?.selectionStart || 0); setDismissed(null); }}
        onBlur={(event) => { if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) setDismissed(value); }}
        onKeyDown={(event) => {
          if (open && optionCount && ["ArrowDown", "ArrowUp", "Enter", "Tab"].includes(event.key) && !event.metaKey && !event.ctrlKey) {
            event.preventDefault();
            if (event.key === "Enter" || event.key === "Tab") {
              if (commandsOpen) chooseTrim(); else choose(options[selected]);
            }
            else {
              const next = (selected + (event.key === "ArrowDown" ? 1 : -1) + optionCount) % optionCount;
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
      {commandsOpen && <div ref={menu} className="editor-reference-menu" id="editor-chat-commands" role="listbox" aria-label="Chat commands">
        {trimMatches ? <div><small>Commands</small><button type="button" role="option" id="editor-command-trim" aria-label="/trim" aria-selected="true" onMouseDown={(event) => event.preventDefault()} onClick={chooseTrim}>
          <Scissors size={15} /><span><strong>/trim</strong><small>Cut a section from a tagged scene</small></span>
        </button></div> : <p>No matching commands</p>}
      </div>}
      {referencesOpen && <div ref={menu} className="editor-reference-menu" id="editor-reference-options" role="listbox" aria-label="Project references">
        {!options.length && <p>No matching references</p>}
        {options.map((reference, index) => {
          const Icon = icons[reference.kind];
          return <div key={`${reference.kind}:${reference.id}`}>
            {(index === 0 || reference.kind !== options[index - 1].kind) && <small>{referenceNames[reference.kind]}</small>}
            <button type="button" id={`editor-reference-${index}`} role="option" aria-label={`${referenceNames[reference.kind]}: ${reference.label}`} aria-selected={index === selected}
              onMouseDown={(event) => event.preventDefault()} onClick={() => choose(reference)}>
              <Icon size={15} /><span><strong>{reference.label}</strong><small>{reference.description}</small></span>
            </button>
          </div>;
        })}
      </div>}
    </div>
  );
}
