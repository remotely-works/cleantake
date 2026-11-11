"use client";
import { useCallback, useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import { AudioLines, Captions, Image, Shapes, Maximize2, Type, Video, X } from "lucide-react";
import type { EditorState, ElementInfo, LayerType, LayerNames } from "./types";
import { canPlaceInLayer, getLayerType, layerLabels } from "@/lib/editor/layer-types.mjs";
import { LayerHeader } from "./LayerHeader";

type Scene = NonNullable<EditorState["preview"]["scenes"]>[number];
type Change = { start: number; duration: number; track: number; layerType: LayerType; operation?: "move" | "trim" };
type Props = {
  projectId: string;
  checkpointId?: string | null;
  preview: EditorState["preview"];
  time: number;
  visibleSeconds: number;
  selectedId?: string;
  changes?: { id: string; kind: string; status: "added" | "removed" | "modified"; active: boolean }[];
  sceneId?: string;
  rangeStart?: number;
  rangeEnd?: number;
  hoveredId?: string | null;
  busy: boolean;
  layerNames?: LayerNames;
  layerNamingFailed?: boolean;
  hiddenLayers: Set<string>;
  onRenameLayer: (id: string, name: string) => Promise<void>;
  onToggleLayer: (id: string) => void;
  onNewLayer: () => void;
  onSeek: (time: number) => void;
  onRange: (start: number, end: number) => void;
  onClearRange: () => void;
  onScene: (scene: Scene) => void;
  onElement: (element: ElementInfo) => void;
  onEdit: (element: ElementInfo, change: Change) => Promise<void>;
};
type Gesture = {
  element: ElementInfo;
  mode: "move" | "start" | "end";
  x: number;
  y: number;
  width: number;
  change: Change;
  moved: boolean;
  allowed: boolean;
};
const stamp = (time: number) =>
  `${Math.floor(time / 60)}:${Math.floor(time % 60).toString().padStart(2, "0")}`;
const icons = { audio: AudioLines, image: Image, video: Video, subtitles: Captions, effect: Maximize2, text: Type, graphic: Shapes };

export function Timeline(props: Props) {
  const [rangeAnchor, setRangeAnchor] = useState<number | null>(null);
  const rangeDrag = useRef<{ x: number; width: number; start: number; end: number } | null>(null);
  const revealSelection = useCallback((node: HTMLButtonElement | null) => {
    if (node && props.selectedId) node.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [props.selectedId]);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const [draft, setDraft] = useState<{ id: string; change: Change; allowed: boolean; target?: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const duration = props.preview.duration || 1;
  const extent = Math.max(duration, props.visibleSeconds);
  const scenes = props.preview.scenes || [];
  const allElements = props.preview.elements || [];
  const elements = allElements.filter((element) => element.duration > 0);
  const tracks = new Map<string, { track: number; type: LayerType; clips: ElementInfo[] }>();
  for (const element of elements) {
    const type = getLayerType(element);
    const key = `${element.track}:${type}`;
    const group = tracks.get(key) || { track: element.track, type, clips: [] };
    group.clips.push(element);
    tracks.set(key, group);
  }
  const rows = [...tracks.values()].sort((a, b) => a.track - b.track || a.type.localeCompare(b.type)).flatMap(({ track, type, clips }) => {
    const lanes: ElementInfo[][] = [];
    for (const clip of clips.sort((a, b) => a.start - b.start)) {
      const lane = lanes.find((items) => items.every((item) =>
        item.start + item.duration <= clip.start || clip.start + clip.duration <= item.start,
      ));
      if (lane) lane.push(clip);
      else lanes.push([clip]);
    }
    return lanes.map((items, lane) => ({ track, type, lane, clips: items }));
  });
  const blocked = props.busy || saving;
  const difference = (kind: string, id: string) => props.changes?.find((change) => change.kind === kind && change.id === id);
  function position(at: number, length: number): CSSProperties {
    const left = Math.max(0, Math.min(duration, at));
    return {
      left: `${left / extent * 100}%`,
      width: `${Math.max(0, Math.min(duration, at + length) - left) / extent * 100}%`,
    };
  }
  function at(event: { currentTarget: HTMLDivElement; clientX: number }) {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(duration, (event.clientX - box.left) / box.width * extent));
  }
  function begin(event: PointerEvent<HTMLElement>, element: ElementInfo, mode: Gesture["mode"]) {
    if (blocked || event.button !== 0) return;
    setNotice("");
    event.stopPropagation();
    const lane = event.currentTarget.closest(".editor-track-lane")!;
    const button = event.currentTarget.closest("button")!;
    button.setPointerCapture(event.pointerId);
    gesture.current = {
      element, mode, x: event.clientX, y: event.clientY, width: lane.getBoundingClientRect().width,
      change: { start: element.start, duration: element.duration, track: element.track, layerType: getLayerType(element) }, moved: false, allowed: true,
    };
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current;
    if (!active) return;
    const scroll = event.currentTarget.closest<HTMLElement>(".editor-timeline-scroll");
    if (scroll) {
      const bounds = scroll.getBoundingClientRect();
      if (event.clientY > bounds.bottom - 28) scroll.scrollTop += 16;
      else if (event.clientY < bounds.top + 28) scroll.scrollTop -= 16;
    }
    const delta = (event.clientX - active.x) / active.width * extent;
    if (Math.abs(event.clientX - active.x) > 3 || Math.abs(event.clientY - active.y) > 3) active.moved = true;
    const { element, mode } = active;
    const scene = scenes.find((item) => item.id === element.sceneId);
    const lower = scene?.start || 0;
    const upper = scene ? Math.min(duration, scene.start + scene.duration) : duration;
    const snap = (value: number) => {
      const targets = [props.time, lower, upper, ...elements.filter((item) => item.id !== element.id).flatMap((item) => [item.start, item.start + item.duration])];
      const nearest = targets.reduce((best, point) => Math.abs(point - value) < Math.abs(best - value) ? point : best, targets[0]);
      return !event.shiftKey && Math.abs(nearest - value) < extent / active.width * 7 ? nearest : Math.round(value * 30) / 30;
    };
    let start = element.start;
    let end = element.start + element.duration;
    let track = element.track;
    let targetKey;
    active.allowed = true;
    if (mode === "start") start = Math.max(lower, Math.min(end - 1 / 30, snap(start + delta)));
    else if (mode === "end") end = Math.min(upper, Math.max(start + 1 / 30, snap(end + delta)));
    else {
      start = Math.max(lower, Math.min(upper - element.duration, snap(start + delta)));
      end = start + element.duration;
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-drop-track]");
      if (target) {
        track = Number(target.dataset.dropTrack);
        targetKey = `${track}:${target.dataset.layerType}`;
        active.allowed = canPlaceInLayer(allElements, element, track, target.dataset.layerType);
      } else active.allowed = false;
      if (track !== element.track) active.moved = true;
    }
    active.change = { start, duration: end - start, track, layerType: getLayerType(element), operation: mode === "move" ? "move" : "trim" };
    setDraft({ id: element.id!, change: active.change, allowed: active.allowed, target: targetKey });
  }
  async function finish() {
    const active = gesture.current;
    gesture.current = null;
    if (!active) return;
    suppressClick.current = active.moved;
    if (!active.moved || blocked) { setDraft(null); return; }
    if (!active.allowed) {
      setNotice("Move this clip to a matching layer, or ask Clippy to create one.");
      setDraft(null);
      return;
    }
    setSaving(true);
    try { await props.onEdit(active.element, active.change); }
    finally { setDraft(null); setSaving(false); }
  }
  const tickStep = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1800, 3600].find((step) => step >= props.visibleSeconds / 8) || props.visibleSeconds / 8;
  const tickCount = Math.floor(extent / tickStep);
  return (
    <section className="editor-timeline" aria-label="Full video timeline" aria-busy={saving}
      onKeyDown={(event) => {
        if (!blocked && ["Escape", "Delete", "Backspace"].includes(event.key) && (rangeAnchor !== null || props.rangeEnd !== undefined)) {
          event.preventDefault(); event.stopPropagation(); setRangeAnchor(null); props.onClearRange();
        }
      }}>
      <div className="editor-timeline-scroll">
        <div className="editor-timeline-content" style={{ width: `calc(var(--timeline-label-width) + (100% - var(--timeline-label-width) - 10px) * ${extent / props.visibleSeconds} + 10px)` }}>
          <div className="editor-ruler" aria-label="Select a video time range" tabIndex={0}
            title={rangeAnchor === null ? "Click to seek · Double-click to start an interval" : "Double-click to finish the interval · Esc to cancel"}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              props.onSeek(at(event));
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => { if (event.buttons === 1) props.onSeek(at(event)); }}
            onDoubleClick={(event) => {
              if (blocked) return;
              const position = Math.round(at(event) * 30) / 30;
              if (rangeAnchor === null) setRangeAnchor(position);
              else {
                if (Math.abs(position - rangeAnchor) >= 1 / 30) props.onRange(Math.min(rangeAnchor, position), Math.max(rangeAnchor, position));
                setRangeAnchor(null);
              }
            }}>
            {Array.from({ length: tickCount + 1 }, (_, i) => <span key={i} style={{ left: `${i * tickStep / extent * 100}%` }}>{stamp(i * tickStep)}</span>)}
            {rangeAnchor !== null && <div className="editor-range-anchor" style={{ left: `${rangeAnchor / extent * 100}%` }}><span>Double-click the end</span></div>}
            {props.rangeStart !== undefined && props.rangeEnd !== undefined && <div className="editor-ruler-range" style={position(props.rangeStart, props.rangeEnd - props.rangeStart)}>
              <button type="button" className="editor-range-drag" aria-label="Selected time range" title="Drag to move · Esc or Delete to clear" disabled={blocked}
                onDoubleClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => {
                  if (event.button !== 0 || blocked) return;
                  event.stopPropagation(); event.currentTarget.focus({ preventScroll: true }); event.currentTarget.setPointerCapture(event.pointerId);
                  rangeDrag.current = { x: event.clientX, width: event.currentTarget.closest(".editor-ruler")!.getBoundingClientRect().width, start: props.rangeStart!, end: props.rangeEnd! };
                }}
                onPointerMove={(event) => {
                  const drag = rangeDrag.current;
                  if (!drag) return;
                  event.stopPropagation();
                  const length = drag.end - drag.start;
                  const start = Math.max(0, Math.min(duration - length, Math.round((drag.start + (event.clientX - drag.x) / drag.width * extent) * 30) / 30));
                  props.onRange(start, start + length);
                }}
                onPointerUp={(event) => { event.stopPropagation(); rangeDrag.current = null; }}
                onPointerCancel={() => { rangeDrag.current = null; }}
                onLostPointerCapture={() => { rangeDrag.current = null; }}>
                <span>{stamp(props.rangeStart)}–{stamp(props.rangeEnd)}</span>
              </button>
              <button type="button" className="editor-range-clear" aria-label="Clear time range" title="Clear time range" disabled={blocked}
                onPointerDown={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}
                onClick={(event) => { event.stopPropagation(); setRangeAnchor(null); props.onClearRange(); }}><X size={10} /></button>
            </div>}
          </div>
          <div className="editor-timeline-tracks">
            <div className="editor-track editor-scene-track">
              <div className="editor-track-name"><Video size={14} /> Scenes</div>
              <div className="editor-track-lane">
                {scenes.map((scene, index) => (
                  <button key={scene.id} className={scene.id === props.sceneId ? "selected" : ""}
                    data-inline-selected={props.selectedId === `scene:${scene.id}`} data-hovered={props.hoveredId === `scene:${scene.id}`}
                    data-diff-status={difference("scene", scene.id)?.status} data-diff-active={difference("scene", scene.id)?.active}
                    aria-label={`Scene ${index + 1}: ${scene.name}`}
                    title={`${scene.name} · ${stamp(scene.start)}–${stamp(scene.start + scene.duration)}`}
                    style={position(scene.start, scene.duration)} onClick={() => props.onScene(scene)}>
                    <img alt="" loading="lazy" src={`/api/editor/projects/${props.projectId}/thumbnail?start=${scene.start}&v=${props.preview.revision}${props.checkpointId ? "&checkpoint=" + props.checkpointId : ""}`} />
                    <span>{String(index + 1).padStart(2, "0")} {scene.name}</span>
                  </button>
                ))}
              </div>
            </div>
            {rows.map(({ track, type, lane, clips }) => {
              const LayerIcon = icons[type];
              const id = `${track}:${type}`;
              const hidden = props.hiddenLayers.has(id);
              return <div className="editor-track" key={`${track}:${type}:${lane}`} data-layer-type={type} data-layer-id={id} data-layer-hidden={hidden} data-selected={clips.some((item) => item.id === props.selectedId)}>
                <LayerHeader name={props.layerNames?.items[id]?.name} pending={!props.layerNamingFailed} typeLabel={layerLabels[type]} hidden={hidden} disabled={blocked}
                  icon={<LayerIcon size={14} />} onRename={(name) => props.onRenameLayer(id, name)} onToggle={() => props.onToggleLayer(id)} />
                <div className="editor-track-lane" data-drop-track={track} data-layer-type={type}
                  data-drop-active={draft?.allowed && draft.change.track === track && draft.change.layerType === type}
                  data-drop-rejected={draft && !draft.allowed && draft.target === `${track}:${type}`}>
                  {clips.map((element) => {
                    const type = getLayerType(element);
                    const change = draft && draft.id === element.id ? draft.change : element;
                    return (
                      <button key={element.id} className={`editor-clip editor-clip-${type} ${props.selectedId === element.id ? "selected" : ""} ${draft?.id === element.id ? "dragging" : ""}`}
                        data-drop-invalid={Boolean(draft && draft.id === element.id && !draft.allowed)}
                        ref={element.id === props.selectedId ? revealSelection : undefined}
                        data-inline-selected={props.selectedId === element.id} data-hovered={props.hoveredId === element.id}
                        data-diff-status={difference("layer", element.id!)?.status} data-diff-active={difference("layer", element.id!)?.active}
                        aria-label={`Select ${element.name}`} title={`${element.name} · ${stamp(change.start)}–${stamp(change.start + change.duration)}. Drag to move; use edges to trim.`}
                        style={position(change.start, change.duration)}
                        onKeyDown={async (event) => {
                          if (blocked || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                          event.preventDefault();
                          const scene = scenes.find((item) => item.id === element.sceneId);
                          const lower = scene?.start || 0;
                          const upper = scene ? Math.min(duration, scene.start + scene.duration) : duration;
                          const direction = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
                          const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
                          const change = {
                            start: horizontal ? Math.max(lower, Math.min(upper - element.duration, element.start + direction * (event.shiftKey ? 1 : 1 / 30))) : element.start,
                            duration: element.duration,
                            track: horizontal ? element.track : ([...new Set(rows.filter((row) => row.type === type).map((row) => row.track))]
                              .filter((track) => direction < 0 ? track < element.track : track > element.track)
                              .sort((a, b) => direction < 0 ? b - a : a - b)[0] ?? element.track),
                            layerType: type,
                          };
                          if (change.start === element.start && change.track === element.track) return;
                          setNotice("");
                          setSaving(true);
                          try { await props.onEdit(element, change); }
                          finally { setSaving(false); }
                        }}
                        onPointerDown={(event) => begin(event, element, "move")}
                        onPointerMove={move} onPointerUp={() => void finish()}
                        onLostPointerCapture={() => { gesture.current = null; }}
                        onPointerCancel={() => { gesture.current = null; setDraft(null); }}
                        onClick={() => {
                          if (suppressClick.current) { suppressClick.current = false; return; }
                          props.onElement(element);
                        }}>
                        {type === "audio" && element.source && <img className="editor-waveform" alt="" draggable={false} src={`/api/editor/projects/${props.projectId}/waveform?asset=${encodeURIComponent(element.source)}&start=${element.mediaStart || 0}&duration=${element.duration * (element.playbackRate || 1)}${props.checkpointId ? "&checkpoint=" + props.checkpointId : ""}`} />}
                        <span className="editor-clip-label"><span>{element.name}</span><small>{Number(change.duration.toFixed(1))}s</small></span>
                        <span className="editor-trim-handle start" aria-label={`Trim start of ${element.name}`} onPointerDown={(event) => begin(event, element, "start")} />
                        <span className="editor-trim-handle end" aria-label={`Trim end of ${element.name}`} onPointerDown={(event) => begin(event, element, "end")} />
                      </button>
                    );
                  })}
                </div>
              </div>;
            })}
            <div className="editor-timeline-overlay" aria-hidden="true">
              {props.rangeEnd !== undefined && props.rangeEnd > (props.rangeStart ?? props.time) && <div className="editor-time-range" style={position(props.rangeStart ?? props.time, props.rangeEnd - (props.rangeStart ?? props.time))} />}
              <div className="editor-playhead" style={{ left: `${Math.min(100, props.time / extent * 100)}%` }} />
            </div>
          </div>
        </div>
      </div>
            <div className="editor-layer-request">
              <button type="button" disabled={blocked} onClick={props.onNewLayer} title="Describe what the layer should contain and when it should appear. Clippy will create it."><span aria-hidden="true">✨</span> Ask Clippy for a new layer</button>
              <span>Describe what you need.</span>
            </div>
      {notice && <div className="editor-timeline-status" role="status">{notice}</div>}
    </section>
  );
}
