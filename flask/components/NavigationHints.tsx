"use client";
import { useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./app-navigation.css";

export function NavigationHints({ children, side = "right" }: { children: ReactNode; side?: "left" | "right" }) {
  const id = useId();
  const [hint, setHint] = useState<{ trigger: HTMLElement; label: string; description: string; left: number; top: number } | null>(null);
  function close() { hint?.trigger.removeAttribute("aria-describedby"); setHint(null); }
  function show(target: EventTarget | null) {
    const trigger = target instanceof Element ? target.closest<HTMLElement>("[data-nav-label]") : null;
    if (!trigger || trigger === hint?.trigger) return;
    hint?.trigger.removeAttribute("aria-describedby");
    const box = trigger.getBoundingClientRect();
    trigger.setAttribute("aria-describedby", id);
    setHint({ trigger, label: trigger.dataset.navLabel || "", description: trigger.dataset.navDescription || "", left: Math.max(8, Math.min(innerWidth - 240, side === "left" ? box.left - 240 : box.right + 12)), top: Math.max(48, Math.min(innerHeight - 48, box.top + box.height / 2)) });
  }
  return <div className="navigation-hints" onPointerOver={(event) => show(event.target)} onPointerLeave={close} onFocus={(event) => show(event.target)} onBlur={close} onClickCapture={close} onKeyDownCapture={(event) => { if (event.key === "Escape") close(); }}>
    {children}
    {hint && createPortal(<div id={id} role="tooltip" className="navigation-tooltip" style={{ left: hint.left, top: hint.top }}><strong>{hint.label}</strong><span>{hint.description}</span></div>, document.body)}
  </div>;
}
