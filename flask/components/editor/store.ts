import type { EditorState, Selection, Stroke } from "./types";
export class EditorStore {
  data: EditorState;
  listeners = new Set<() => void>();
  timer: ReturnType<typeof setInterval> | null = null;
  iframe: HTMLIFrameElement | null = null;
  comparison: HTMLIFrameElement | null = null;
  selection: Selection | null = null;
  viewedCheckpoint: string | null = null;
  viewedPreview: EditorState["preview"] | null = null;
  private viewRequest = 0;
  get preview() { return this.viewedPreview || this.data.preview; }
  async viewCheckpoint(id: string | null) {
    const request = ++this.viewRequest;
    this.command("pause");
    this.playing = false;
    try {
      const response = id ? await fetch(`/api/editor/projects/${this.data.project.id}/checkpoints/${id}`) : null;
      const preview = response ? await response.json() : null;
      if (request !== this.viewRequest) return;
      if (response && !response.ok) throw new Error(preview.error || "Could not open version");
      this.viewedCheckpoint = id;
      this.viewedPreview = preview;
      this.selection = null;
      this.time = 0;
      this.emit();
    } catch (error) { if (request === this.viewRequest) this.setError(String(error)); }
  }
  time = 0;
  playing = false;
  playbackRate = 1;
  reviewRecording = false;
  reviewStrokes: Stroke[] = [];
  resolvedPreview: EditorState["preview"] | null = null;
  mode: "edit" | "feedback" = "edit";
  error = "";
  version = 0;
  pending = false;
  constructor(initial: EditorState) {
    this.data = initial;
  }
  setFrame(node: HTMLIFrameElement | null) {
    this.iframe = node;
  }
  setComparison(node: HTMLIFrameElement | null) {
    this.comparison = node;
  }
  setError(value: string) {
    this.error = value;
    this.emit();
  }
  setMode(value: "edit" | "feedback") {
    this.mode = value;
    this.emit();
  }
  setSelection(value: Selection | null) {
    this.selection = value;
    this.emit();
  }
  togglePlayback() {
    this.command(this.playing ? "pause" : "play");
    this.playing = !this.playing;
    this.emit();
  }
  setPlaybackRate(rate: number) {
    if (!Number.isFinite(rate) || rate < 1 || rate > 4) return;
    this.playbackRate = rate;
    this.command("set-playback-rate", { playbackRate: rate });
    this.emit();
  }
  setReviewStrokes(strokes: Stroke[]) {
    this.reviewStrokes = strokes;
    if (this.reviewRecording) this.emit();
  }
  setReviewRecording(active: boolean) {
    this.reviewRecording = active;
    if (active) this.command("pause");
    this.emit();
  }
  getSnapshot = () => this.version;
  emit = () => {
    if (this.reviewRecording) window.dispatchEvent(new CustomEvent("flask-review-moment", { detail: {
      videoTime: this.time,
      strokes: this.reviewStrokes.map((stroke, index) => ({ ...stroke, id: `stroke-${index}`, width: 3, startTimestamp: this.time })),
    } }));
    this.version++;
    for (const listener of this.listeners) listener();
  };
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.timer = setInterval(() => void this.refresh(), 1200);
      window.addEventListener("message", this.onMessage);
      void this.act("read");
    }
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) {
        if (this.timer) clearInterval(this.timer);
        window.removeEventListener("message", this.onMessage);
      }
    };
  };
  onMessage = (event: MessageEvent) => {
    if (
      event.origin !== location.origin ||
      event.source !== this.iframe?.contentWindow
    )
      return;
    if (
      event.data?.source === "hf-preview" &&
      event.data?.type === "timeline"
    ) {
      const packet = event.data;
      const base = this.preview;
      const clips = (packet.clips || []) as {
        kind: string;
        id: string;
        tagName: string;
        label: string;
        start: number;
        duration: number;
        track: number;
        parentCompositionId: string;
        assetUrl?: string;
      }[];
      const resolved = {
        ...base,
        duration: packet.durationSeconds,
        width: packet.compositionWidth,
        height: packet.compositionHeight,
        scenes: (packet.scenes || []).map(
          (scene: {
            id: string;
            label: string;
            start: number;
            duration: number;
          }) => ({
            ...scene,
            name:
              base.scenes?.find((s) => s.id === scene.id)?.name || scene.label,
          }),
        ),
        elements: clips
          .filter((c) => c.kind !== "composition")
          .map((c) => {
            const original = base.elements?.find(
              (e) => e.sourceId === c.id || e.id === c.id,
            );
            return {
              ...original,
              id: original?.id || c.id,
              name: original?.name || c.label,
              selector: original?.selector || "#" + CSS.escape(c.id),
              tag: c.tagName,
              start: c.start,
              duration: c.duration,
              track: c.track,
              sceneId: c.parentCompositionId,
              source: original?.source || c.assetUrl,
            };
          }),
      };
      if (this.viewedCheckpoint) this.viewedPreview = resolved;
      else {
        this.resolvedPreview = resolved;
        this.data = { ...this.data, preview: resolved };
      }
      this.emit();
      return;
    }
    if (event.data?.source === "hf-preview" && event.data?.type === "state") {
      this.time = event.data.currentTime;
      this.playing = event.data.isPlaying;
      this.emit();
      return;
    }
    if (event.data?.source === "hf-preview" && event.data?.type === "ready") {
      this.command("set-playback-rate", { playbackRate: this.playbackRate });
      return;
    }
    if (!event.data?.flask) return;
    const { type } = event.data;
    if (type === "selection") {
      this.selection = event.data.selection;
      this.emit();
    }
    if (type === "time") {
      this.time = event.data.time;
      this.playing = event.data.playing;
      this.emit();
    }
    if (type === "ready")
      this.command("seek", {
        time: Math.min(this.time, this.preview.duration || 0),
      });
  };
  command(type: string, extra: Record<string, unknown> = {}) {
    for (const frame of [this.iframe, this.comparison])
      frame?.contentWindow?.postMessage(
        ["play", "pause", "seek", "set-playback-rate"].includes(type)
          ? {
              source: "hf-parent",
              type: "control",
              action: type,
              timeSeconds: extra.time,
              playbackRate: extra.playbackRate,
              frame:
                typeof extra.time === "number"
                  ? Math.round(extra.time * 30)
                  : undefined,
              protocolVersion: 1,
              capabilities: ["seconds-time", "rational-fps"],
              fps: { numerator: 30, denominator: 1 },
            }
          : { flask: true, type, ...extra },
        location.origin,
      );
  }
  seek(time: number) {
    this.time = time;
    this.playing = false;
    this.command("seek", { time });
    this.emit();
  }
  select(selection: Selection) {
    this.selection = { ...selection, time: this.time };
    if (selection.start !== undefined) this.seek(selection.start);
    this.command("select", { selector: selection.selector });
    this.emit();
  }
  async refresh() {
    if (this.pending) return;
    this.pending = true;
    try {
      const response = await fetch(
        "/api/editor/projects/" + this.data.project.id,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error("Could not refresh this project");
      this.data = await response.json();
      if (
        this.resolvedPreview &&
        this.resolvedPreview.revision === this.data.preview.revision
      )
        this.data = { ...this.data, preview: this.resolvedPreview };
      this.emit();
    } catch (error) {
      this.error = String(error);
      this.emit();
    } finally {
      this.pending = false;
    }
  }
  async act(action: string, body: unknown = {}) {
    this.error = "";
    try {
      const response = await fetch(
        "/api/editor/projects/" + this.data.project.id + "/" + action,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Action failed");
      await this.refresh();
      return result;
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
      this.emit();
      return null;
    }
  }
  async upload(file: File, recording = false, transcribe = true) {
    const response = await fetch(
      "/api/editor/projects/" +
        this.data.project.id +
        "/" +
        (recording ? "recording" : "upload") +
        "?name=" +
        encodeURIComponent(file.name) + (recording ? "&transcribe=" + (transcribe ? "1" : "0") : ""),
      { method: "PUT", body: file },
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    await this.refresh();
    return result as { path: string; transcript?: string; warning?: string };
  }
}
