"use client";
import { Pause, Play, SkipBack, SkipForward, StepBack, StepForward, ZoomIn, ZoomOut } from "lucide-react";

type Props = {
  time: number;
  duration: number;
  playing: boolean;
  playbackRate: number;
  zoom: number;
  timelineZoom: number;
  timelineSeconds: number;
  onSeek: (time: number) => void;
  onPlay: () => void;
  onPlaybackRate: (rate: number) => void;
  onZoom: (zoom: number) => void;
  onTimelineZoom: (zoom: number) => void;
};
const playbackRates = [1, 1.25, 1.5, 2, 4];
const stamp = (seconds: number) => {
  const milliseconds = Math.max(0, Math.round(seconds * 1000));
  return `${Math.floor(milliseconds / 60000).toString().padStart(2, "0")}:${Math.floor(milliseconds / 1000 % 60).toString().padStart(2, "0")}.${(milliseconds % 1000).toString().padStart(3, "0")}`;
};

export function PlaybackToolbar(props: Props) {
  const lastFrame = Math.max(0, Math.ceil(props.duration * 30) - 1);
  const frame = Math.round(props.time * 30);
  const nextPlaybackRate = playbackRates[(playbackRates.indexOf(props.playbackRate) + 1) % playbackRates.length];
  return (
    <div className="editor-playback" role="toolbar" aria-label="Playback and timeline controls">
      <div className="editor-playback-layout">
        <div className="editor-playback-tools">
          <div className="editor-preview-controls" role="group" aria-label="Video controls">
            <button aria-label="Zoom out video" title="Zoom out video" disabled={props.zoom <= 0.25} onClick={() => props.onZoom(Math.max(0.25, props.zoom - 0.25))}><ZoomOut size={16} /></button>
            <output aria-label="Video zoom">{Math.round(props.zoom * 100)}%</output>
            <button aria-label="Zoom in video" title="Zoom in video" disabled={props.zoom >= 4} onClick={() => props.onZoom(Math.min(4, props.zoom + 0.25))}><ZoomIn size={16} /></button>
            <button aria-label="Fit video" title="Fit video" onClick={() => props.onZoom(1)}>Fit</button>
          </div>
          <div className="editor-time-readout">
            <output aria-label="Current video time" data-seconds={props.time}>{stamp(props.time)}</output>
            <span>/</span>
            <output aria-label="Total video time">{stamp(props.duration)}</output>
          </div>
        </div>
        <div className="editor-transport" role="group" aria-label="Playback">
          <button aria-label="First frame" title="First frame" disabled={frame <= 0} onClick={() => props.onSeek(0)}><SkipBack size={16} /></button>
          <button aria-label="Previous frame" title="Previous frame" disabled={frame <= 0} onClick={() => props.onSeek(Math.max(0, frame - 1) / 30)}><StepBack size={16} /></button>
          <button className="editor-play-button" aria-label={props.playing ? "Pause" : "Play"} title={props.playing ? "Pause" : "Play"} onClick={props.onPlay}>
            {props.playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          </button>
          <button aria-label="Next frame" title="Next frame" disabled={frame >= lastFrame} onClick={() => props.onSeek(Math.min(lastFrame, frame + 1) / 30)}><StepForward size={16} /></button>
          <button aria-label="Last frame" title="Last frame" disabled={frame >= lastFrame} onClick={() => props.onSeek(lastFrame / 30)}><SkipForward size={16} /></button>
        </div>
        <div className="editor-playback-settings">
          <div className="editor-timeline-zoom" role="group" aria-label="Timeline controls">
            <input aria-label="Timeline zoom" title={`Timeline zoom · ${Number(props.timelineSeconds.toFixed(2))} seconds visible`} aria-valuetext={`${Number(props.timelineSeconds.toFixed(2))} seconds visible`} type="range" min="0" max="100" step="1" value={props.timelineZoom} onChange={(event) => props.onTimelineZoom(Number(event.target.value))} />
            <button className="editor-playback-speed" aria-label="Playback speed" title={`Playback speed: ${props.playbackRate}×. Click for ${nextPlaybackRate}×`} onClick={() => props.onPlaybackRate(nextPlaybackRate)}>
              {props.playbackRate}×
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
