import type { EditorState, Selection, Stroke, ViewSnapshot, VersionDiff } from "./types";
import { getLayerType, groupLayers, layerKey } from "@/lib/editor/layer-types.mjs";
export class EditorStore {
  data: EditorState;
  listeners = new Set<() => void>();
  timer: ReturnType<typeof setInterval> | null = null;
  iframe: HTMLIFrameElement | null = null;
  versionDiffs = new Map<string, VersionDiff>();
  diffRequests = new Map<string, Promise<VersionDiff | null>>();
  review: { diff: VersionDiff; changeId: string; side: "before" | "after" } | null = null;
  private reviewRequest = 0;
  get reviewChange() { return this.review?.diff.changes.find((item) => item.id === this.review?.changeId); }
  get reviewTarget() { return this.reviewChange?.[this.review?.side || "after"]; }
  async loadVersionDiff(id: string): Promise<VersionDiff | null> {
    if (this.versionDiffs.has(id)) return this.versionDiffs.get(id)!;
    if (this.diffRequests.has(id)) return this.diffRequests.get(id)!;
    const request = (async () => {
      try {
        const response = await fetch(`/api/editor/projects/${this.data.project.id}/checkpoints/${id}/changes`);
        const diff = await response.json();
        if (!response.ok) throw new Error(diff.error || "Could not compare versions");
        this.versionDiffs.set(id, diff);
        return diff;
      } catch (error) { this.setError(String(error)); return null; }
      finally { this.diffRequests.delete(id); this.emit(); }
    })();
    this.diffRequests.set(id, request);
    this.emit();
    return request;
  }
  async reviewVersion(id: string, changeId?: string) {
    const request = ++this.reviewRequest;
    const diff = await this.loadVersionDiff(id);
    if (!diff || request !== this.reviewRequest) return;
    const change = diff.changes.find((item) => item.id === changeId) || diff.changes.find((item) => item.kind !== "file") || diff.changes[0];
    this.review = { diff, changeId: change?.id || "", side: change?.status === "removed" ? "before" : "after" };
    const target = this.reviewTarget;
    const durationChange = change?.properties.some((item) => item.property === "data-duration") && !change.properties.some((item) => item.property === "text" || item.property.startsWith("style:") || item.property.startsWith("css:") || item.property.startsWith("animation:"));
    const offset = durationChange ? Math.max(0, Math.min(change?.before?.duration || 0, change?.after?.duration || 0) - 1 / 30) : Math.min(.35, (target?.duration || 0) / 2);
    await this.viewCheckpoint(this.review.side === "before" ? diff.beforeId : diff.afterId, { review: true, time: (target?.start || 0) + offset });
  }
  async setReviewSide(side: "before" | "after") {
    if (!this.review || side === this.review.side) return;
    const previous = this.reviewTarget;
    let offset = Math.max(0, this.time - (previous?.start || 0));
    this.review = { ...this.review, side };
    const target = this.reviewTarget;
    if (previous && target && ["audio", "video"].includes(target.tag || "") && previous.mediaSource === target.mediaSource)
      offset = ((previous.mediaStart || 0) + offset * (previous.playbackRate || 1) - (target.mediaStart || 0)) / (target.playbackRate || 1);
    const time = target ? target.start + Math.max(0, Math.min(offset, Math.max(0, target.duration - 1 / 30))) : this.time;
    await this.viewCheckpoint(side === "before" ? this.review.diff.beforeId : this.review.diff.afterId, { review: true, time });
  }
  highlightReview() {
    this.command("review-highlight", { selector: this.reviewTarget?.selector || null, start: this.reviewTarget?.start || 0, duration: this.reviewTarget?.duration || 0, status: this.reviewChange?.status || "modified" });
  }
  selection: Selection | null = null;
  selectionRange: { start: number; end: number } | null = null;
  hoveredId: string | null = null;
  configureSelection() {
    this.syncLayerVisibility();
    const elements = (this.preview.elements || []).filter((item) => !this.hiddenLayers.has(layerKey(item))).map((item) => ({ ...item, kind: "layer" }));
    const scenes = (this.preview.scenes || []).map((item) => ({ ...item, kind: "scene", id: `scene:${item.id}`, sceneId: item.id, selector: `[data-composition-id="${item.id}"]` }));
    this.command("selection-context", { candidates: [...scenes, ...elements], enabled: !this.data.busy && !this.review });
  }
  setRange(start: number, end: number) {
    this.selectionRange = { start, end };
    this.seek(start);
  }
  clearRange() { this.selectionRange = null; this.emit(); }
  restoreRequest(selection: Selection | null) {
    this.selection = selection;
    this.selectionRange = selection?.end !== undefined ? { start: selection.time || 0, end: selection.end } : null;
    this.seek(selection?.time || 0);
  }
  viewSnapshot: ViewSnapshot | null = null;
  private inspectionId = 0;
  private inspectedFrame = "";
  private inspectedAt = 0;
  private inspectionWaiters = new Map<number, (snapshot: ViewSnapshot) => void>();
  inspectView(force = false) {
    const frame = `${this.preview.revision}:${Math.round(this.time * 30)}`;
    const now = performance.now();
    if (!force && (frame === this.inspectedFrame || now - this.inspectedAt < 150)) return;
    this.inspectedFrame = frame;
    this.inspectedAt = now;
    const requestId = ++this.inspectionId;
    this.command("inspect-view", { requestId, revision: this.preview.revision, time: this.time,
      candidates: (this.preview.elements || []).filter((item) => !this.hiddenLayers.has(layerKey(item))).map(({ id, selector, tag, start, duration }) => ({ id, selector, tag, start, duration })) });
    return requestId;
  }
  readViewContext(): Promise<ViewSnapshot> {
    this.command("pause");
    this.playing = false;
    const requestId = this.inspectView(true);
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { this.inspectionWaiters.delete(requestId!); reject(new Error("Could not read the current frame. Try again.")); }, 2000);
      this.inspectionWaiters.set(requestId!, (snapshot) => { clearTimeout(timeout); resolve(snapshot); });
    });
  }
  viewedCheckpoint: string | null = null;
  viewedPreview: EditorState["preview"] | null = null;
  private viewRequest = 0;
  private pendingViewTime: number | null = null;
  get preview() { return this.viewedPreview || this.data.preview; }
  async viewCheckpoint(id: string | null, options?: { review?: boolean; time: number }) {
    if (!options?.review) { this.review = null; this.reviewRequest++; }
    const request = ++this.viewRequest;
    this.command("pause");
    this.playing = false;
    try {
      const response = id ? await fetch(`/api/editor/projects/${this.data.project.id}/checkpoints/${id}`) : null;
      const preview = response ? await response.json() : null;
      if (request !== this.viewRequest) return;
      if (response && !response.ok) throw new Error(preview.error || "Could not open version");
      const sameFrame = this.viewedCheckpoint === id;
      this.viewedCheckpoint = id;
      this.viewedPreview = preview;
      this.selection = null;
      this.selectionRange = null;
      this.time = Math.min(options?.time || 0, Math.max(0, (this.preview.duration || 0) - 1 / 30));
      this.pendingViewTime = this.time;
      if (sameFrame) { this.command("seek", { time: this.time }); this.highlightReview(); }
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
  private refreshRequest: Promise<void> | null = null;
  hiddenLayers = new Set<string>();
  private layerVisibilityLoaded = false;
  private namingPending = false;
  private namingAttempt = "";
  private syncLayerVisibility() {
    this.command("layer-visibility", { selectors: (this.preview.elements || []).filter((item) => this.hiddenLayers.has(layerKey(item))).map((item) => item.selector).filter(Boolean) });
  }
  toggleLayer(id: string) {
    if (this.hiddenLayers.has(id)) this.hiddenLayers.delete(id);
    else this.hiddenLayers.add(id);
    try { localStorage.setItem(`clean-video:hidden-layers:${this.data.project.id}`, JSON.stringify([...this.hiddenLayers])); } catch {}
    this.configureSelection();
    this.inspectView(true);
    this.emit();
  }
  private async ensureLayerNames() {
    const missing = groupLayers(this.data.preview.elements).filter((group) => !this.data.layerNames?.items[group.id]).map((group) => group.id).join(",");
    if (!missing || this.data.busy || this.namingPending || this.namingAttempt === missing) return;
    this.namingAttempt = missing;
    this.namingPending = true;
    try {
      const response = await fetch(`/api/editor/projects/${this.data.project.id}/layer-names`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const result = await response.json();
      if (response.status === 423) { this.namingAttempt = ""; return; }
      if (!response.ok) throw new Error(result.error || "Clippy could not name these layers.");
      this.data = { ...this.data, layerNames: result };
      this.namingAttempt = groupLayers(this.data.preview.elements).some((group) => !result.items[group.id]) ? missing : "";
      this.emit();
    } catch (error) { this.setError(error instanceof Error ? error.message : "Could not name the layers."); }
    finally { this.namingPending = false; }
  }
  constructor(initial: EditorState) {
    this.data = initial;
  }
  setFrame(node: HTMLIFrameElement | null) {
    this.iframe = node;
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
    if (!value) this.selectionRange = null;
    this.command("select", { selector: value?.selector || null });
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
      if (!this.layerVisibilityLoaded) {
        try {
          const saved = JSON.parse(localStorage.getItem(`clean-video:hidden-layers:${this.data.project.id}`) || "[]");
          if (Array.isArray(saved)) this.hiddenLayers = new Set(saved.filter((id) => typeof id === "string"));
        } catch {}
        this.layerVisibilityLoaded = true;
        this.emit();
      }
      this.timer = setInterval(() => void this.refresh(), 1200);
      window.addEventListener("message", this.onMessage);
      void this.act("read");
      void this.ensureLayerNames();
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
    const frameUrl = new URL(this.iframe!.contentWindow!.location.href);
    if (this.viewedCheckpoint ? frameUrl.searchParams.get("checkpoint") !== this.viewedCheckpoint : frameUrl.searchParams.get("v") !== this.data.preview.revision) return;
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
              layerType: original?.layerType || getLayerType({ tag: c.tagName, name: c.label, subtitles: base.subtitles?.some((item) => item.id === c.parentCompositionId) }),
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
      this.inspectView(true);
      this.configureSelection();
      void this.ensureLayerNames();
      this.emit();
      return;
    }
    if (event.data?.source === "hf-preview" && event.data?.type === "state") {
      if (this.pendingViewTime !== null) {
        if (Math.abs(event.data.currentTime - this.pendingViewTime) > 1 / 30) return;
        this.pendingViewTime = null;
      }
      this.time = event.data.currentTime;
      this.playing = event.data.isPlaying;
      this.inspectView();
      this.emit();
      return;
    }
    if (event.data?.source === "hf-preview" && event.data?.type === "ready") {
      this.command("set-playback-rate", { playbackRate: this.playbackRate });
      this.command("seek", { time: this.pendingViewTime ?? this.time });
      this.highlightReview();
      this.configureSelection();
      return;
    }
    if (event.data?.source === "hf-preview" && event.data?.type === "assets-ready") { this.inspectView(true); this.configureSelection(); }
    if (!event.data?.flask) return;
    const { type } = event.data;
    if (type === "view-context") {
      const snapshot = { revision: event.data.revision, time: event.data.time, elements: event.data.elements } as ViewSnapshot;
      if (snapshot.revision === this.preview.revision) this.viewSnapshot = snapshot;
      const waiter = this.inspectionWaiters.get(event.data.requestId);
      if (waiter) { this.inspectionWaiters.delete(event.data.requestId); waiter(snapshot); }
      this.emit();
      return;
    }
    if (type === "selection") {
      if (this.data.busy || this.review) return;
      this.selection = event.data.selection;
      this.selectionRange = null;
      this.command("pause");
      this.playing = false;
      this.emit();
    }
    if (type === "selection-geometry" && this.selection && this.selection.id === event.data.id) {
      this.selection = { ...this.selection, box: event.data.box };
      this.emit();
    }
    if (type === "selection-hover" && this.hoveredId !== event.data.id) {
      this.hoveredId = event.data.id;
      this.emit();
    }
    if (type === "time") {
      this.time = event.data.time;
      this.playing = event.data.playing;
      this.emit();
    }
    if (type === "ready") {
      this.command("seek", { time: Math.min(this.pendingViewTime ?? this.time, this.preview.duration || 0) });
      this.highlightReview();
      this.configureSelection();
    }
  };
  command(type: string, extra: Record<string, unknown> = {}) {
    for (const frame of [this.iframe])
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
  select(selection: Selection, keepTime = false) {
    this.selectionRange = null;
    if (selection.start !== undefined && (!keepTime || this.time < selection.start || this.time >= selection.start + (selection.duration || 0)))
      this.seek(selection.start + (keepTime ? Math.min(.1, (selection.duration || 0) / 2) : 0));
    this.selection = { ...selection, time: this.time };
    this.command("pause");
    this.playing = false;
    this.configureSelection();
    this.command("select", { selector: selection.selector });
    this.emit();
  }
  refresh(afterMutation = false): Promise<void> {
    if (this.refreshRequest) return afterMutation ? this.refreshRequest.then(() => this.refresh()) : this.refreshRequest;
    this.refreshRequest = this.readState().finally(() => { this.refreshRequest = null; });
    return this.refreshRequest;
  }
  private async readState() {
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
      this.configureSelection();
      void this.ensureLayerNames();
      this.emit();
    } catch (error) {
      this.error = String(error);
      this.emit();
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
      await this.refresh(true);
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
    await this.refresh(true);
    return result as { path: string; transcript?: string; warning?: string };
  }
}
