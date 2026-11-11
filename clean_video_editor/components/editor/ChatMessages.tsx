"use client";
import { useCallback, useRef, useState, type ReactNode, type RefObject } from "react";
import { ArrowDown } from "lucide-react";

export type ChatScroll = { followLatest: () => void };

export function ChatMessages({ children, controller: controllerRef, enabled }: { children: ReactNode; controller: RefObject<ChatScroll | null>; enabled: boolean }) {
  const following = useRef(true);
  const [reading, setReading] = useState(false);
  const bind = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const followLatest = () => {
      following.current = true;
      setReading(false);
      node.scrollTop = node.scrollHeight;
    };
    controllerRef.current = { followLatest };
    const observer = new ResizeObserver(() => {
      if (enabled && following.current && node.clientHeight) node.scrollTop = node.scrollHeight;
    });
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    return () => {
      observer.disconnect();
      controllerRef.current = null;
    };
  }, [controllerRef, enabled]);
  return <div className="editor-thread">
    <div className="editor-messages" ref={bind} onScroll={(event) => {
      const node = event.currentTarget;
      if (!node.clientHeight) return;
      const atBottom = node.scrollHeight - node.clientHeight - node.scrollTop <= 40;
      following.current = atBottom;
      setReading(!atBottom);
    }}><div className="editor-message-list">{children}</div></div>
    {enabled && reading && <button type="button" className="editor-jump-latest" onClick={() => controllerRef.current?.followLatest()}><ArrowDown size={12} />Jump to latest</button>}
  </div>;
}
