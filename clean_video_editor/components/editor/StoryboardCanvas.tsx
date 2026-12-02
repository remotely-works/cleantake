"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Maximize2, Minus, Plus } from "lucide-react";

export type StoryboardScreen = {
  id: string;
  title: string;
  flow: string;
  route: string;
  release: string;
  components: string[];
  capture: string | null;
  imageUrl: string | null;
};

export type StoryboardData = {
  available: boolean;
  project: { id: string; name: string };
  app?: string;
  repository?: string;
  platform?: string;
  window?: string;
  device?: { kind: string; width: number; height: number; cornerRadius: number };
  screens: StoryboardScreen[];
  selectedIds: string[];
  updatedAt?: string | null;
};

export function StoryboardCanvas({ initial }: { initial: StoryboardData }) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial.selectedIds));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [transform, setTransform] = useState({ scale: 0.75, tx: 60, ty: 80 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; stx: number; sty: number }>({
    active: false, sx: 0, sy: 0, stx: 0, sty: 0,
  });

  const device = initial.device || { kind: "mac", width: 1280, height: 720, cornerRadius: 14 };
  const isMac = device.kind === "mac" || device.width > 700;
  const scaleDown = isMac ? 0.52 : 0.72;
  const cardW = Math.round(device.width * scaleDown);
  const cardH = Math.round(device.height * scaleDown);
  const radius = Math.max(8, Math.round(device.cornerRadius * scaleDown));
  const gap = 84;
  const padX = 80;

  const layout = useMemo(
    () => initial.screens.map((screen, index) => ({
      ...screen,
      index,
      x: padX + index * (cardW + gap),
      y: 120,
      width: cardW,
      height: cardH,
    })),
    [initial.screens, cardW, cardH],
  );

  const fitBounds = useCallback((x0: number, y0: number, x1: number, y1: number, pad = 72) => {
    const el = viewportRef.current;
    const vw = (el?.clientWidth || window.innerWidth) - pad * 2;
    const vh = (el?.clientHeight || window.innerHeight) - pad * 2 - 64;
    const bw = Math.max(1, x1 - x0);
    const bh = Math.max(1, y1 - y0);
    const scale = Math.max(0.12, Math.min(2.2, Math.min(vw / bw, vh / bh)));
    const tx = ((el?.clientWidth || window.innerWidth) - bw * scale) / 2 - x0 * scale;
    const ty = ((el?.clientHeight || window.innerHeight) - bh * scale) / 2 - y0 * scale;
    setTransform({ scale, tx, ty });
  }, []);

  const fitAll = useCallback(() => {
    if (!layout.length) return;
    const last = layout[layout.length - 1];
    fitBounds(padX - 20, 20, last.x + last.width + 40, last.y + last.height + 160);
  }, [layout, fitBounds]);

  useEffect(() => {
    fitAll();
    window.addEventListener("resize", fitAll);
    return () => window.removeEventListener("resize", fitAll);
  }, [fitAll]);

  const zoomStep = useCallback((factor: number) => {
    const el = viewportRef.current;
    const cx = (el?.clientWidth || window.innerWidth) / 2;
    const cy = (el?.clientHeight || window.innerHeight) / 2;
    setTransform((prev) => {
      const next = Math.max(0.12, Math.min(4, prev.scale * factor));
      const ratio = next / prev.scale;
      return { scale: next, tx: cx - (cx - prev.tx) * ratio, ty: cy - (cy - prev.ty) * ratio };
    });
  }, []);

  const handleWheel = useCallback((event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) {
      const factor = Math.exp(-event.deltaY * 0.004);
      const rect = viewportRef.current?.getBoundingClientRect();
      const px = event.clientX - (rect?.left || 0);
      const py = event.clientY - (rect?.top || 0);
      setTransform((prev) => {
        const next = Math.max(0.12, Math.min(4, prev.scale * factor));
        const ratio = next / prev.scale;
        return { scale: next, tx: px - (px - prev.tx) * ratio, ty: py - (py - prev.ty) * ratio };
      });
    } else {
      setTransform((prev) => ({ ...prev, tx: prev.tx - event.deltaX, ty: prev.ty - event.deltaY }));
    }
  }, []);

  const toggleScreen = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const saveSelection = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const ordered = initial.screens.filter((s) => selected.has(s.id)).map((s) => s.id);
      const res = await fetch(`/api/editor/projects/${initial.project.id}/storyboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedIds: ordered }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Save failed");
      setNotice(`Saved ${ordered.length} of ${initial.screens.length} screens`);
      setTimeout(() => setNotice(null), 2500);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save selection");
    } finally {
      setSaving(false);
    }
  };

  if (!initial.available) {
    return (
      <main style={{ minHeight: "100vh", background: "#0d0f14", color: "#f4f5f8", display: "grid", placeItems: "center", padding: 32 }}>
        <div style={{ maxWidth: 480, textAlign: "center", display: "flex", flexDirection: "column", gap: 16, alignItems: "center" }}>
          <h1 style={{ fontSize: 22, fontWeight: 600 }}>No storyboard mapped yet</h1>
          <p style={{ color: "#9aa3b2", fontSize: 14, lineHeight: 1.5 }}>
            Add <code style={{ color: "#cfc7ff" }}>storyboard/screens.json</code> and captures under <code style={{ color: "#cfc7ff" }}>storyboard/captures/</code> to inspect and select screens on the infinite canvas.
          </p>
          <Link href={`/projects/${initial.project.id}`} style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "9px 16px", borderRadius: 999, background: "#8b7cf6", color: "#0d0f14", fontWeight: 600, fontSize: 13, textDecoration: "none" }}>
            <ArrowLeft size={15} /> Back to Editor
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0d0f14", color: "#f4f5f8", fontFamily: "Inter, -apple-system, sans-serif", overflow: "hidden" }}>
      <header style={{ position: "fixed", top: 16, left: 18, right: 18, zIndex: 40, display: "flex", justifyContent: "space-between", alignItems: "center", pointerEvents: "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 14px", borderRadius: 999, background: "rgba(22,25,33,0.92)", border: "1px solid rgba(255,255,255,0.11)", backdropFilter: "blur(12px)", pointerEvents: "auto" }}>
          <Link href={`/projects/${initial.project.id}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#f4f5f8", textDecoration: "none", fontSize: 13, fontWeight: 500 }}>
            <ArrowLeft size={15} /> Editor
          </Link>
          <span style={{ color: "rgba(255,255,255,0.2)" }}>/</span>
          <strong style={{ fontSize: 13 }}>{initial.app || initial.project.name} Storyboard</strong>
          <span style={{ fontSize: 12, color: "#9aa3b2" }}>{selected.size}/{initial.screens.length} included</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", borderRadius: 999, background: "rgba(22,25,33,0.92)", border: "1px solid rgba(255,255,255,0.11)", backdropFilter: "blur(12px)", pointerEvents: "auto" }}>
          <button type="button" onClick={() => zoomStep(0.8)} aria-label="Zoom out" style={hudBtn}><Minus size={14} /></button>
          <span style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, color: "#9aa3b2", minWidth: 42, textAlign: "center" }}>{Math.round(transform.scale * 100)}%</span>
          <button type="button" onClick={() => zoomStep(1.25)} aria-label="Zoom in" style={hudBtn}><Plus size={14} /></button>
          <button type="button" onClick={fitAll} aria-label="Fit all" style={hudBtn}><Maximize2 size={13} /> Fit</button>
          <button type="button" onClick={saveSelection} disabled={saving} style={{ ...hudBtn, background: "#8b7cf6", color: "#0d0f14", borderColor: "transparent", fontWeight: 600 }}>
            {saving ? "Saving…" : "Save selection"}
          </button>
        </div>
      </header>

      {notice && (
        <div style={{ position: "fixed", top: 68, right: 20, zIndex: 50, padding: "8px 14px", borderRadius: 10, background: "#1e2925", border: "1px solid rgba(46,196,156,0.45)", color: "#a3f7df", fontSize: 12.5 }}>
          {notice}
        </div>
      )}

      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button,a")) return;
          dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, stx: transform.tx, sty: transform.ty };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const { sx, sy, stx, sty } = dragRef.current;
          setTransform((prev) => ({ ...prev, tx: stx + (e.clientX - sx), ty: sty + (e.clientY - sy) }));
        }}
        onPointerUp={() => { dragRef.current.active = false; }}
        style={{
          position: "fixed", inset: 0, cursor: "grab",
          backgroundImage: "radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      >
        <div style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: `translate(${transform.tx.toFixed(2)}px, ${transform.ty.toFixed(2)}px) scale(${transform.scale.toFixed(4)})` }}>
          <div style={{ position: "absolute", left: padX, top: 28, pointerEvents: "none" }}>
            <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", margin: 0 }}>{initial.app} — Screen Storyboard</h1>
            <p style={{ fontSize: 13, color: "#9aa3b2", marginTop: 4 }}>
              {[initial.repository, initial.platform, initial.window, `${device.width}×${device.height}`].filter(Boolean).join(" · ")}
            </p>
          </div>

          {layout.map((screen, idx) => {
            const isIncluded = selected.has(screen.id);
            const isFocused = activeId === screen.id;
            return (
              <div key={screen.id}>
                <section
                  style={{
                    position: "absolute", left: screen.x, top: screen.y, width: screen.width,
                    display: "flex", flexDirection: "column", gap: 10,
                    opacity: isIncluded ? 1 : 0.36, filter: isIncluded ? "none" : "grayscale(0.65)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                    <div style={{ fontSize: 15, fontWeight: 650 }}>{screen.title}</div>
                    <button
                      type="button"
                      onClick={() => toggleScreen(screen.id)}
                      style={{
                        flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 5,
                        padding: "5px 10px", borderRadius: 999, fontSize: 12, fontWeight: 500, cursor: "pointer",
                        border: isIncluded ? "1px solid rgba(46,196,156,0.5)" : "1px solid rgba(255,255,255,0.12)",
                        background: isIncluded ? "rgba(46,196,156,0.16)" : "rgba(255,255,255,0.05)",
                        color: isIncluded ? "#7ef2d2" : "#9aa3b2",
                      }}
                    >
                      {isIncluded && <Check size={12} />} {isIncluded ? "Included" : "Excluded"}
                    </button>
                  </div>
                  <p style={{ fontSize: 12.5, color: "#9aa3b2", minHeight: 36, margin: 0 }}>{screen.flow}</p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                    {screen.release && <span style={chipStyle}>{screen.release}</span>}
                    {screen.route && <span style={{ ...chipStyle, background: "rgba(255,255,255,0.06)", color: "#c9d0dc", borderColor: "rgba(255,255,255,0.12)" }}>{screen.route}</span>}
                    {screen.components.slice(0, 5).map((comp) => <span key={comp} style={chipStyle}>{comp}</span>)}
                  </div>
                  <div
                    onDoubleClick={() => {
                      setActiveId(screen.id);
                      fitBounds(screen.x - 24, screen.y - 24, screen.x + screen.width + 24, screen.y + screen.height + 150, 72);
                    }}
                    style={{
                      width: screen.width + 20, height: screen.height + 20, padding: 10,
                      borderRadius: radius + 10, background: "#181a22",
                      border: isFocused ? "1.5px solid #8b7cf6" : "1.5px solid rgba(255,255,255,0.16)",
                      boxShadow: isFocused ? "0 0 0 3px rgba(139,124,246,0.25), 0 28px 64px -18px rgba(0,0,0,0.72)" : "0 28px 64px -18px rgba(0,0,0,0.72)",
                    }}
                  >
                    {screen.imageUrl ? (
                      <img src={screen.imageUrl} alt={screen.title} draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: radius, display: "block", userSelect: "none", pointerEvents: "none" }} />
                    ) : (
                      <div style={{ width: "100%", height: "100%", borderRadius: radius, background: "#12131a", display: "grid", placeItems: "center", color: "#9aa3b2", fontSize: 13 }}>Missing capture</div>
                    )}
                  </div>
                </section>
                {idx < layout.length - 1 && (
                  <div style={{ position: "absolute", left: screen.x + screen.width + 36, top: screen.y + 112 + Math.round(screen.height / 2), fontSize: 28, color: "#5e677a", pointerEvents: "none", userSelect: "none" }}>→</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <footer style={{ position: "fixed", bottom: 16, left: "50%", transform: "translateX(-50%)", zIndex: 40, display: "flex", gap: 6, padding: "8px 12px", borderRadius: 999, background: "rgba(22,25,33,0.92)", border: "1px solid rgba(255,255,255,0.11)", backdropFilter: "blur(12px)", maxWidth: "calc(100vw - 32px)", overflowX: "auto" }}>
        {layout.map((screen, idx) => (
          <button
            key={screen.id}
            type="button"
            onClick={() => {
              setActiveId(screen.id);
              fitBounds(screen.x - 24, screen.y - 24, screen.x + screen.width + 24, screen.y + screen.height + 150, 72);
            }}
            style={{ ...hudBtn, opacity: selected.has(screen.id) ? 1 : 0.45, borderColor: activeId === screen.id ? "#8b7cf6" : "rgba(255,255,255,0.11)" }}
          >
            {idx + 1}. {screen.id}
          </button>
        ))}
      </footer>
    </div>
  );
}

const hudBtn: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 5,
  padding: "6px 11px", borderRadius: 999,
  border: "1px solid rgba(255,255,255,0.11)",
  background: "rgba(255,255,255,0.06)", color: "#f4f5f8",
  fontSize: 12.5, fontWeight: 500, cursor: "pointer", whiteSpace: "nowrap",
};

const chipStyle: React.CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: 11, fontWeight: 500, padding: "4px 8px", borderRadius: 999,
  background: "rgba(139,124,246,0.18)", color: "#cfc7ff",
  border: "1px solid rgba(139,124,246,0.28)",
};
