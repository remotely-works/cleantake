"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Maximize2, Minus, Plus } from "lucide-react";

type ScreenItem = {
  id: string;
  title: string;
  flow: string;
  route?: string;
  release?: string;
  components?: string[];
  sha256: string;
  anchors?: Record<string, { x: number; y: number; w: number; h: number; radius?: number }>;
};

type Props = {
  orgSlug: string;
  data: {
    storyboard: { id: string; app_name: string; platform: string; repo_full_name?: string; latest_version_number: number };
    version: { id: string; version_number: number; pr_number?: number; commit_sha?: string; manifest_json: { device?: { kind?: string; width?: number; height?: number; cornerRadius?: number } }; screens_json: ScreenItem[]; selected_ids_json: string[]; diff_summary_json?: { added?: string[]; updated?: string[]; removed?: string[] } };
    versions: { id: string; version_number: number; pr_number?: number; commit_sha?: string }[];
    comments: { id: string; screen_id: string; author_name: string; body: string }[];
  };
};

export function CloudStoryboard({ orgSlug, data }: Props) {
  const { storyboard, version, versions } = data;
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(version.selected_ids_json || version.screens_json.map((s) => s.id)));
  const [showAnchors, setShowAnchors] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [transform, setTransform] = useState({ scale: 0.75, tx: 60, ty: 80 });
  const dragRef = useRef({ active: false, sx: 0, sy: 0, stx: 0, sty: 0 });

  const device = version.manifest_json?.device || { kind: "mac", width: 1280, height: 720, cornerRadius: 14 };
  const isMac = device.kind === "mac" || (device.width || 1280) > 700;
  const scaleDown = isMac ? 0.52 : 0.72;
  const cardW = Math.round((device.width || 1280) * scaleDown);
  const cardH = Math.round((device.height || 720) * scaleDown);
  const radius = Math.max(8, Math.round((device.cornerRadius ?? 14) * scaleDown));
  const gap = 84;
  const padX = 80;

  const layout = useMemo(
    () => (version.screens_json || []).map((s, idx) => ({ ...s, idx, x: padX + idx * (cardW + gap), y: 124, width: cardW, height: cardH })),
    [version.screens_json, cardW, cardH],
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

  useEffect(() => { fitAll(); window.addEventListener("resize", fitAll); return () => window.removeEventListener("resize", fitAll); }, [fitAll]);

  async function saveSelection() {
    const ordered = version.screens_json.filter((s) => selected.has(s.id)).map((s) => s.id);
    const res = await fetch(`/v1/storyboards/${storyboard.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version_number: version.version_number, selectedIds: ordered }),
    });
    const out = await res.json();
    setNotice(res.ok ? `Saved ${ordered.length} approved screens on v${version.version_number}` : (out.error || "Sign in to save selection"));
    setTimeout(() => setNotice(null), 2500);
  }

  const diffAdded = new Set(version.diff_summary_json?.added || []);
  const diffUpdated = new Set(version.diff_summary_json?.updated || []);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0d0f14", color: "#f4f5f8", overflow: "hidden" }}>
      <header style={{ position: "fixed", top: 16, left: 18, right: 18, zIndex: 40, display: "flex", justifyContent: "space-between", alignItems: "center", pointerEvents: "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 14px", borderRadius: 999, background: "rgba(22,25,33,0.92)", border: "1px solid rgba(255,255,255,0.11)", pointerEvents: "auto" }}>
          <Link href={`/${orgSlug}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#f4f5f8", textDecoration: "none", fontSize: 13 }}><ArrowLeft size={14} /> {orgSlug}</Link>
          <span style={{ color: "rgba(255,255,255,0.2)" }}>/</span>
          <strong style={{ fontSize: 13 }}>{storyboard.repo_full_name || storyboard.app_name}</strong>
          <div style={{ display: "flex", gap: 4 }}>
            {versions.slice(0, 6).map((v) => (
              <Link key={v.id} href={`/${orgSlug}/storyboards/${storyboard.id}?version=${v.version_number}`} style={{
                padding: "3px 8px", borderRadius: 999, fontSize: 11.5, textDecoration: "none",
                background: v.version_number === version.version_number ? "#8b7cf6" : "rgba(255,255,255,0.08)",
                color: v.version_number === version.version_number ? "#0d0f14" : "#f4f5f8", fontWeight: 600,
              }}>
                v{v.version_number}{v.pr_number ? ` (#${v.pr_number})` : ""}
              </Link>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", borderRadius: 999, background: "rgba(22,25,33,0.92)", border: "1px solid rgba(255,255,255,0.11)", pointerEvents: "auto" }}>
          <button type="button" onClick={() => setShowAnchors((v) => !v)} style={btn}>{showAnchors ? "Hide anchors" : "Show anchors"}</button>
          <button type="button" onClick={() => setTransform((p) => ({ ...p, scale: Math.max(0.12, p.scale * 0.8) }))} style={btn}><Minus size={14} /></button>
          <span style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, color: "#9aa3b2" }}>{Math.round(transform.scale * 100)}%</span>
          <button type="button" onClick={() => setTransform((p) => ({ ...p, scale: Math.min(4, p.scale * 1.25) }))} style={btn}><Plus size={14} /></button>
          <button type="button" onClick={fitAll} style={btn}><Maximize2 size={13} /> Fit</button>
          <button type="button" onClick={saveSelection} style={{ ...btn, background: "#8b7cf6", color: "#0d0f14", fontWeight: 600 }}>Approve ({selected.size})</button>
        </div>
      </header>

      {notice && <div style={{ position: "fixed", top: 68, right: 20, zIndex: 50, padding: "8px 14px", borderRadius: 10, background: "#1e2925", border: "1px solid rgba(46,196,156,0.45)", color: "#a3f7df", fontSize: 12.5 }}>{notice}</div>}

      <div
        ref={viewportRef}
        onWheel={(e) => {
          e.preventDefault();
          if (e.ctrlKey || e.metaKey) {
            const f = Math.exp(-e.deltaY * 0.004);
            setTransform((p) => { const n = Math.max(0.12, Math.min(4, p.scale * f)); const r = n / p.scale; return { scale: n, tx: e.clientX - (e.clientX - p.tx) * r, ty: e.clientY - (e.clientY - p.ty) * r }; });
          } else {
            setTransform((p) => ({ ...p, tx: p.tx - e.deltaX, ty: p.ty - e.deltaY }));
          }
        }}
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button,a")) return; dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, stx: transform.tx, sty: transform.ty }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (!dragRef.current.active) return; const d = dragRef.current; setTransform((p) => ({ ...p, tx: d.stx + (e.clientX - d.sx), ty: d.sty + (e.clientY - d.sy) })); }}
        onPointerUp={() => { dragRef.current.active = false; }}
        style={{ position: "fixed", inset: 0, cursor: "grab", backgroundImage: "radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)", backgroundSize: "24px 24px" }}
      >
        <div style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: `translate(${transform.tx.toFixed(2)}px,${transform.ty.toFixed(2)}px) scale(${transform.scale.toFixed(4)})` }}>
          {layout.map((s, idx) => {
            const on = selected.has(s.id);
            return (
              <div key={s.id}>
                <section style={{ position: "absolute", left: s.x, top: s.y, width: s.width, display: "flex", flexDirection: "column", gap: 10, opacity: on ? 1 : 0.35 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <div style={{ fontSize: 15, fontWeight: 650 }}>
                      {s.title}
                      {diffAdded.has(s.id) && <span style={{ marginLeft: 8, fontSize: 11, padding: "2px 7px", borderRadius: 999, background: "rgba(46,196,156,0.2)", color: "#7ef2d2" }}>Added</span>}
                      {diffUpdated.has(s.id) && <span style={{ marginLeft: 8, fontSize: 11, padding: "2px 7px", borderRadius: 999, background: "rgba(228,242,34,0.2)", color: "#e4f222" }}>Updated</span>}
                    </div>
                    <button type="button" onClick={() => setSelected((p) => { const n = new Set(p); n.has(s.id) ? n.delete(s.id) : n.add(s.id); return n; })} style={{ ...btn, background: on ? "rgba(46,196,156,0.18)" : "rgba(255,255,255,0.06)", color: on ? "#7ef2d2" : "#9aa3b2" }}>
                      {on && <Check size={12} />} {on ? "Included" : "Excluded"}
                    </button>
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, color: "#9aa3b2", minHeight: 34 }}>{s.flow}</p>
                  <div style={{ position: "relative", width: s.width + 20, height: s.height + 20, padding: 10, borderRadius: radius + 10, background: "#181a22", border: "1.5px solid rgba(255,255,255,0.16)" }}>
                    <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: radius, overflow: "hidden" }}>
                      <img src={`/v1/storyboards/${storyboard.id}/blobs/${s.sha256}`} alt={s.title} draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", pointerEvents: "none" }} />
                      {showAnchors && s.anchors && Object.entries(s.anchors).map(([key, box]) => (
                        <div key={key} title={key} style={{
                          position: "absolute", left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%`,
                          border: "2px solid #8b7cf6", background: "rgba(139,124,246,0.12)", borderRadius: `${(box.radius || 6) * scaleDown}px`, pointerEvents: "none",
                        }} />
                      ))}
                    </div>
                  </div>
                </section>
                {idx < layout.length - 1 && <div style={{ position: "absolute", left: s.x + s.width + 36, top: s.y + 104 + Math.round(s.height / 2), fontSize: 28, color: "#5e677a" }}>→</div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "#f4f5f8", fontSize: 12, cursor: "pointer" };
