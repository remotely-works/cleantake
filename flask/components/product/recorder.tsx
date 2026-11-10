"use client";
import { useCallback, useImperativeHandle, useRef, useState } from "react";
import { Icon, IconButton, Menu, MenuItem, Pill } from "./ui";
import type { MediaFile, ReviewMoment } from "@/lib/product/types";

export type Recorded = {
  reviewMoments?: ReviewMoment[];
  file: MediaFile;
  transcript: string;
  organized?: string;
  segments?: { text: string; start: number; end: number }[];
  visuals?: {
    file: MediaFile;
    start: number;
    end: number;
    kind: "camera" | "screen";
  }[];
  waveform?: number[];
  duration?: number;
};
export async function transcribeBlob(
  blob: Blob,
  onProgress: (text: string) => void,
): Promise<string> {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(
      1,
      Math.ceil(buffer.duration * 16000),
      16000,
    );
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.connect(offline.destination);
    source.start();
    const audio = (await offline.startRendering()).getChannelData(0);
    return await new Promise((resolve, reject) => {
      const worker = new Worker("/transcription.worker.js", { type: "module" });
      worker.onmessage = (event: MessageEvent) => {
        if (event.data.type === "result") {
          worker.terminate();
          resolve(event.data.result.text || "");
        } else if (event.data.type === "error") {
          worker.terminate();
          reject(new Error(event.data.message));
        } else if (event.data.type === "progress") {
          const progress = event.data.progress;
          onProgress(
            progress.status === "progress"
              ? `Preparing transcription ${Math.round(progress.progress || 0)}%`
              : "Transcribing feedback...",
          );
        }
      };
      worker.onerror = () => {
        worker.terminate();
        reject(new Error("The transcription engine could not start"));
      };
      worker.postMessage({ audio }, [audio.buffer]);
    });
  } finally {
    await context.close();
  }
}
type Clip = {
  blob: Blob;
  start: number;
  end: number;
  kind: "camera" | "screen";
};
export type RecordingServices = {
  upload: (blob: Blob, name: string, progress: (percent: number) => void) => Promise<MediaFile>;
  transcribe: (file: MediaFile) => Promise<{ transcript: string; organized: string; segments: { text: string; start: number; end: number }[] }>;
  notify: (message: string) => void;
};
function recordingError(error: unknown, source: string) {
  if (error instanceof Error && ["NotAllowedError", "SecurityError"].includes(error.name))
    return `${source} access was not allowed. You can still type comments and attach drawings. To record, allow access in your browser or system settings.`;
  return error instanceof Error ? error.message : "Could not start recording";
}
export function Recorder({
  onRecorded,
  onStateChange,
  services,
}: {
  services: RecordingServices;
  onRecorded: (value: Recorded) => void;
  onStateChange?: (active: boolean) => void;
}) {
  const { notify } = services;
  const [phase, setPhase] = useState<"idle" | "starting" | "active" | "saving">(
    "idle",
  );
  const [mode, setMode] = useState<"voice" | "camera" | "screen">("voice");
  const [visual, setVisual] = useState<"camera" | "screen" | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [status, setStatus] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [microphone, setMicrophone] = useState("");
  const [camera, setCamera] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const visualRecorder = useRef<MediaRecorder | null>(null);
  const streams = useRef<MediaStream[]>([]);
  const visualStream = useRef<MediaStream | null>(null);
  const clips = useRef<Promise<Clip>[]>([]);
  const chunks = useRef<Blob[]>([]);
  const reviewMoments = useRef<ReviewMoment[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const cancelled = useRef(false);
  const preview = useRef<HTMLVideoElement | null>(null);
  const startTime = useRef(0);
  const elapsed = useRef(0);
  const startRef = useRef<
    (kind?: "voice" | "camera" | "screen") => Promise<void>
  >(async () => {});
  function showPreview(node: HTMLVideoElement, stream: MediaStream) {
    if (node.srcObject === stream) return;
    node.srcObject = stream;
    void node.play().catch((error: DOMException) => {
      if (error.name !== "AbortError") notify(error.message);
    });
  }
  function release() {
    streams.current.forEach((stream) =>
      stream.getTracks().forEach((track) => track.stop()),
    );
    streams.current = [];
    clearInterval(timer.current);
    if (preview.current) preview.current.srcObject = null;
  }
  function stopVisual() {
    if (visualRecorder.current?.state === "recording")
      visualRecorder.current.stop();
    visualRecorder.current = null;
    visualStream.current?.getVideoTracks().forEach((track) => track.stop());
    visualStream.current = null;
    setVisual(null);
    if (preview.current) preview.current.srcObject = null;
  }
  function beginVisual(stream: MediaStream, kind: "camera" | "screen") {
    const videoOnly = new MediaStream(stream.getVideoTracks());
    visualStream.current = videoOnly;
    streams.current.push(videoOnly);
    const mime = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find(
      (value) => MediaRecorder.isTypeSupported(value),
    );
    const instance = new MediaRecorder(
      videoOnly,
      mime ? { mimeType: mime } : undefined,
    );
    visualRecorder.current = instance;
    const start = (performance.now() - startTime.current) / 1000;
    const parts: Blob[] = [];
    const clip = new Promise<Clip>((resolve) => {
      instance.ondataavailable = (event) => {
        if (event.data.size) parts.push(event.data);
      };
      instance.onstop = () =>
        resolve({
          blob: new Blob(parts, { type: instance.mimeType }),
          kind,
          start,
          end: (performance.now() - startTime.current) / 1000,
        });
    });
    clips.current.push(clip);
    instance.start(250);
    setVisual(kind);
    if (preview.current) showPreview(preview.current, videoOnly);
    videoOnly.getVideoTracks().forEach(
      (track) =>
        (track.onended = () => {
          if (visualRecorder.current !== instance) return;
          if (instance.state === "recording") instance.stop();
          setVisual(null);
        }),
    );
  }
  async function switchVisual(kind: "camera" | "screen") {
    stopVisual();
    try {
      const stream =
        kind === "screen"
          ? await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: false,
            })
          : await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: camera ? { deviceId: { exact: camera } } : true,
            });
      beginVisual(stream, kind);
    } catch (error) {
      notify(recordingError(error, kind === "screen" ? "Screen sharing" : "Camera"));
    }
  }
  async function finish(blob: Blob, recordedClips: Clip[]) {
    setPhase("saving");
    setStatus("Saving feedback...");
    try {
      async function upload(blob: Blob, name: string) {
        return services.upload(blob, name, (percent) =>
          setStatus(`Saving feedback ${percent}%`),
        );
      }
      const file = await upload(
        blob,
        `feedback-${Date.now()}.${blob.type.includes("mp4") ? "mp4" : "webm"}`,
      );
      const visuals: NonNullable<Recorded["visuals"]> = [];
      for (const clip of recordedClips) {
        if (!clip.blob.size) continue;
        const file = await upload(clip.blob, `${clip.kind}-${Date.now()}.webm`);
        visuals.push({
          file,
          start: clip.start,
          end: clip.end,
          kind: clip.kind,
        });
      }
      let transcript = "";
      let organized = "";
      let segments: NonNullable<Recorded["segments"]> = [];
      try {
        try {
          const result = await services.transcribe(file);
          transcript = result.transcript;
          organized = result.organized;
          segments = result.segments;
        } catch {
          transcript = await transcribeBlob(blob, setStatus);
        }
      } catch (error) {
        notify(
          error instanceof Error
            ? `${error.message}. Your recording is saved.`
            : "Recording saved. Add a transcript manually.",
        );
      }
      let waveform: number[] = [];
      const context = new AudioContext();
      try {
        const audio = await context.decodeAudioData(await blob.arrayBuffer());
        const samples = audio.getChannelData(0);
        const width = Math.max(1, Math.floor(samples.length / 70));
        waveform = Array.from({ length: 70 }, (_, index) => {
          let sum = 0;
          for (
            let i = index * width;
            i < Math.min((index + 1) * width, samples.length);
            i++
          )
            sum += samples[i] * samples[i];
          return Math.sqrt(sum / width);
        });
        const max = Math.max(...waveform, 0.001);
        waveform = waveform.map((value) => value / max);
      } catch {
      } finally {
        await context.close();
      }
      onRecorded({
        reviewMoments: reviewMoments.current,
        file,
        transcript,
        organized: organized.replace(
          /\b(this|here|over here|right here|that moment)\b/gi,
          (phrase) => {
            const segment = segments.find((segment) =>
              segment.text.toLowerCase().includes(phrase.toLowerCase()),
            );
            return segment ? `[${phrase}](#rt=${segment.start})` : phrase;
          },
        ),
        segments,
        visuals,
        waveform,
        duration: elapsed.current,
      });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Recording failed");
    } finally {
      setPhase("idle");
      onStateChange?.(false);
      setStatus("");
    }
  }
  async function start(override?: "voice" | "camera" | "screen") {
    if (!navigator.mediaDevices) {
      notify("Recording requires HTTPS or localhost.");
      return;
    }
    const selected = override || mode;
    setMode(selected);
    setPhase("starting");
    setStatus("");
    cancelled.current = false;
    chunks.current = [];
    reviewMoments.current = [];
    clips.current = [];
    let permissionSource = selected === "screen" ? "Screen sharing" : "Microphone";
    try {
      let screen: MediaStream | undefined;
      if (selected === "screen") {
        screen = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        streams.current.push(screen);
      }
      permissionSource = selected === "camera" ? "Camera and microphone" : "Microphone";
      const user = await navigator.mediaDevices.getUserMedia({
        audio: microphone ? { deviceId: { exact: microphone } } : true,
        video:
          selected === "camera"
            ? camera
              ? { deviceId: { exact: camera } }
              : true
            : false,
      });
      streams.current.push(user);
      const spine = new MediaStream(user.getAudioTracks());
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(
        (value) => MediaRecorder.isTypeSupported(value),
      );
      const instance = new MediaRecorder(
        spine,
        mime ? { mimeType: mime } : undefined,
      );
      recorder.current = instance;
      startTime.current = performance.now();
      instance.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data);
      };
      instance.onstop = async () => {
        const blob = new Blob(chunks.current, { type: instance.mimeType });
        elapsed.current = (performance.now() - startTime.current) / 1000;
        const visuals = await Promise.all(clips.current);
        release();
        if (cancelled.current) {
          setPhase("idle");
          onStateChange?.(false);
          return;
        }
        void finish(blob, visuals);
      };
      instance.start(250);
      if (selected === "camera") beginVisual(user, "camera");
      if (screen) beginVisual(screen, "screen");
      setSeconds(0);
      timer.current = setInterval(() => setSeconds((value) => value + 1), 1000);
      setPhase("active");
      onStateChange?.(true);
    } catch (error) {
      stopVisual();
      release();
      setPhase("idle");
      onStateChange?.(false);
      notify(recordingError(error, permissionSource));
    }
  }
  useImperativeHandle(startRef, () => start);
  function stop(cancel = false) {
    cancelled.current = cancel;
    stopVisual();
    if (recorder.current?.state === "recording") recorder.current.stop();
    else release();
  }
  const lifecycle = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const screen = () => void startRef.current("screen");
    const camera = () => void startRef.current("camera");
    const moment = (event: Event) => {
      if (recorder.current?.state !== "recording") return;
      const detail = (event as CustomEvent<Omit<ReviewMoment, "recordingTime">>)
        .detail;
      reviewMoments.current.push({
        ...detail,
        recordingTime: (performance.now() - startTime.current) / 1000,
      });
    };
    window.addEventListener("flask-record-screen", screen);
    window.addEventListener("flask-record-camera", camera);
    window.addEventListener("flask-review-moment", moment);
    return () => {
      window.removeEventListener("flask-record-screen", screen);
      window.removeEventListener("flask-record-camera", camera);
      window.removeEventListener("flask-review-moment", moment);
      cancelled.current = true;
      if (visualRecorder.current?.state === "recording")
        visualRecorder.current.stop();
      if (recorder.current?.state === "recording") recorder.current.stop();
      streams.current.forEach((stream) =>
        stream.getTracks().forEach((track) => track.stop()),
      );
      clearInterval(timer.current);
    };
  }, []);
  return (
    <div className={`recorder ${phase}`} ref={lifecycle}>
      {phase === "idle" ? (
        <>
          <button
            className="record-main"
            title="Record Feedback"
            aria-label="Record Feedback"
            onClick={() => void start()}
          >
            {mode === "camera" ? (
              <Icon name="Camera" size={25} />
            ) : (
              <img
                src={
                  mode === "voice"
                    ? "/images/recorder-microphone.svg"
                    : "/images/recorder-screen.svg"
                }
                alt=""
              />
            )}
          </button>
          <Menu label="" icon="ChevronDown" title="Recording Options">
            <MenuItem icon="Mic" onClick={() => setMode("voice")}>
              {mode === "voice" ? "✓ " : ""}Voice
            </MenuItem>
            <MenuItem icon="Camera" onClick={() => setMode("camera")}>
              {mode === "camera" ? "✓ " : ""}Camera and Voice
            </MenuItem>
            <MenuItem icon="Monitor" onClick={() => setMode("screen")}>
              {mode === "screen" ? "✓ " : ""}Screen and Voice
            </MenuItem>
            <div className="separator" />
            <MenuItem
              icon="Settings"
              onClick={async () => {
                try {
                  setDevices(await navigator.mediaDevices.enumerateDevices());
                } catch {
                  notify("No recording devices available");
                }
              }}
            >
              Choose Devices
            </MenuItem>
            {devices
              .filter((value) => value.kind === "audioinput")
              .map((value) => (
                <MenuItem
                  key={value.deviceId}
                  onClick={() => setMicrophone(value.deviceId)}
                >
                  {value.label || "Microphone"}
                </MenuItem>
              ))}
            {devices
              .filter((value) => value.kind === "videoinput")
              .map((value) => (
                <MenuItem
                  key={value.deviceId}
                  onClick={() => setCamera(value.deviceId)}
                >
                  {value.label || "Camera"}
                </MenuItem>
              ))}
          </Menu>
        </>
      ) : phase === "active" ? (
        <div className="record-active">
          <span className="record-dot" />
          <span>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </span>
          <IconButton
            icon="Camera"
            label="Camera"
            active={visual === "camera"}
            onClick={() => void switchVisual("camera")}
          />
          <IconButton
            icon="Monitor"
            label="Screen"
            active={visual === "screen"}
            onClick={() => void switchVisual("screen")}
          />
          {visual && (
            <IconButton
              icon="X"
              label="Stop Visual Recording"
              onClick={stopVisual}
            />
          )}
          <Pill primary onClick={() => stop()}>
            <Icon name="Square" size={13} />
            Stop
          </Pill>
          <IconButton
            icon="Trash2"
            label="Cancel Recording"
            onClick={() => stop(true)}
          />
        </div>
      ) : (
        <div className="record-status">
          <Icon name="LoaderCircle" />
          {status || "Starting..."}
        </div>
      )}
      <video
        className={`record-preview ${!visual || phase !== "active" ? "hidden" : ""}`}
        muted
        playsInline
        ref={(node) => {
          preview.current = node;
          if (node && visualStream.current) showPreview(node, visualStream.current);
        }}
      />
    </div>
  );
}
