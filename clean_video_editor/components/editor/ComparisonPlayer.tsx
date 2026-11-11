"use client";
import { useCallback, useRef, useState } from "react";
import { Maximize2, Minimize2, Pause, Play } from "lucide-react";
import type { Entry } from "./types";

export function ComparisonPlayer({ projectId, versions }: { projectId: string; versions: NonNullable<Entry["comparison"]> }) {
  const [side, setSide] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState("");
  const frames = useRef<(HTMLIFrameElement | null)[]>([]);
  const container = useRef<HTMLElement | null>(null);
  const active = useRef(0);
  const position = useRef(0);
  const playState = useRef(false);
  const durations = useRef(versions.map((version) => version.duration));
  const [duration, setDuration] = useState(versions[0]?.duration || 0);
  const command = useCallback((index: number, action: string, timeSeconds?: number) => {
    frames.current[index]?.contentWindow?.postMessage({ source: "hf-parent", type: "control", action, timeSeconds, frame: timeSeconds === undefined ? undefined : Math.round(timeSeconds * 30), protocolVersion: 1, capabilities: ["seconds-time", "rational-fps"], fps: { numerator: 30, denominator: 1 } }, location.origin);
  }, []);
  const bind = useCallback((node: HTMLElement | null) => {
    container.current = node;
    if (!node) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== location.origin) return;
      const index = frames.current.findIndex((frame) => frame?.contentWindow === event.source);
      if (index < 0) return;
      if (event.data?.source === "hf-preview" && event.data.type === "timeline") {
        durations.current[index] = event.data.durationSeconds;
        if (index === active.current) setDuration(event.data.durationSeconds);
      }
      if ((event.data?.source === "hf-preview" && event.data.type === "ready") || (event.data?.cleanVideo && event.data.type === "ready")) {
        command(index, "pause");
        command(index, "seek", Math.min(position.current, durations.current[index]));
      }
      if (index === active.current && event.data?.source === "hf-preview" && event.data.type === "state") {
        position.current = event.data.currentTime;
        playState.current = event.data.isPlaying;
        setTime(event.data.currentTime);
        setPlaying(event.data.isPlaying);
      }
    };
    const onFullscreen = () => setFullscreen(document.fullscreenElement === node);
    window.addEventListener("message", onMessage);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      frames.current.forEach((_, index) => command(index, "pause"));
      window.removeEventListener("message", onMessage);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [command]);
  function select(index: number) {
    command(active.current, "pause");
    active.current = index;
    setSide(index);
    const next = Math.min(position.current, durations.current[index]);
    position.current = next;
    setTime(next);
    setDuration(durations.current[index]);
    playState.current = false;
    setPlaying(false);
    command(index, "seek", next);
  }
  return <section ref={bind} className="editor-comparison" aria-label="Version comparison">
    <header><div role="group" aria-label="Comparison version">{versions.map((version, index) => <button key={version.id} type="button" aria-pressed={side === index} onClick={() => select(index)}>{version.label}</button>)}</div>
      <button type="button" aria-label={fullscreen ? "Exit comparison fullscreen" : "Expand comparison fullscreen"} onClick={async () => { try { if (document.fullscreenElement === container.current) await document.exitFullscreen(); else await container.current?.requestFullscreen(); } catch { setError("Fullscreen is unavailable in this browser."); } }}>{fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button></header>
    <div className="editor-comparison-canvas">{versions.map((version, index) => <iframe key={version.id} ref={(node) => { frames.current[index] = node; }} title={`Compare ${version.label}`} src={`/api/editor/projects/${projectId}/preview?checkpoint=${version.id}`} hidden={index !== side} sandbox="allow-scripts allow-same-origin" />)}</div>
    <footer><button type="button" aria-label={playing ? "Pause comparison" : "Play comparison"} onClick={() => { playState.current = !playState.current; setPlaying(playState.current); command(side, playState.current ? "play" : "pause"); }}>{playing ? <Pause size={13} /> : <Play size={13} />}</button>
      <input type="range" aria-label="Comparison playhead" min={0} max={duration || .01} step={1 / 30} value={Math.min(time, duration)} onChange={(event) => { const next = Number(event.target.value); position.current = next; setTime(next); command(side, "seek", next); }} /><span>{time.toFixed(1)} / {duration.toFixed(1)}s</span></footer>
    {error && <small role="alert">{error}</small>}
  </section>;
}
