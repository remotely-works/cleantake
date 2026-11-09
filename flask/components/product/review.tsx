"use client";
import { useCallback, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import {
  useProduct,
  Icon,
  IconButton,
  Menu,
  MenuItem,
  Pill,
  EditableName,
  Avatar,
  copyText,
  ago,
  Modal,
} from "./ui";
import { Composer, FeedbackCard } from "./feedback";
import {
  anchorContainsTime,
  strokesAtTime,
  reviewMomentAt,
} from "@/lib/product/annotations";
import { download, downloadFile } from "./library";
import { buildFilmstrip } from "@/lib/product/filmstrip";
import { CodeContext, WorkingFiles } from "./files";
import { YouTubePlayer, type MediaPlayback } from "./youtube";
import {
  bytes,
  identifier,
  timestamp,
  type Feedback,
  type Point,
  type Stroke,
  type Version,
} from "@/lib/product/types";

export function Review({
  path,
  showSidebar,
  sidebar,
  share,
}: {
  path: string;
  showSidebar: () => void;
  sidebar: boolean;
  share: (id: string) => void;
}) {
  const { data, store, navigate, notify, openUpload, openImport } =
    useProduct();
  const query = useSearchParams();
  const routeId = path.split("/")[2];
  const pinned = data.versions.find((v) => v.id === routeId && !v.deletedAt);
  const asset = data.assets.find(
    (v) => v.id === (pinned?.assetId || routeId) && !v.deletedAt,
  );
  const requested = query.get("version");
  const version = data.versions.find(
    (v) =>
      v.id ===
      (requested ||
        (query.has("pin") && pinned ? pinned.id : asset?.versionIds[0])),
  );
  const [versionsOpen, setVersionsOpen] = useState(query.has("versions"));
  const [feedbackOpen, setFeedbackOpen] = useState(
    query.has("comment") || query.has("element"),
  );
  const [draftDocked, setDraftDocked] = useState(false);
  const [mediaDimensions, setMediaDimensions] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const [anchorTarget, setAnchorTarget] = useState<HTMLDivElement | null>(null);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [synced, setSynced] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [secondPlaying, setSecondPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(version?.duration || 0);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [format, setFormat] = useState("Time");
  const [fit, setFit] = useState("Fit");
  const [zoom, setZoom] = useState(1);
  const [panMode, setPanMode] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panOrigin = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
    width: number;
    height: number;
  } | null>(null);
  const [filmstrip, setFilmstrip] = useState(false);
  const [filmstripFrames, setFilmstripFrames] = useState<
    { time: number; url: string }[]
  >([]);
  const filmstripTask = useRef(0);
  function loadFilmstrip() {
    if (!version || filmstripFrames.length) return;
    const task = ++filmstripTask.current;
    void buildFilmstrip(
      (version.proxyFile || version.file).url,
      12,
      (frame) => setFilmstripFrames((current) => [...current, frame]),
      () => filmstripTask.current !== task,
    ).catch(() => {});
  }
  const [drawing, setDrawing] = useState(false);
  const [color, setColor] = useState("#ffffff");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [redo, setRedo] = useState<Stroke[]>([]);
  const [previewFeedbackId, setPreviewFeedbackId] = useState<string | null>(
    null,
  );
  const [recordingActive, setRecordingActive] = useState(false);
  const [recordingPreviewTime, setRecordingPreviewTime] = useState<
    number | null
  >(null);
  const activeStroke = useRef<string | null>(null);
  const pointerOrigin = useRef<{
    point: Point;
    x: number;
    y: number;
    time: number;
  } | null>(null);
  const [filter, setFilter] = useState("All");
  const [sort, setSort] = useState("Timeline");
  const [labelFilter, setLabelFilter] = useState<string[]>([]);
  const [collapsedVersionContext, setCollapsedVersionContext] = useState<
    string[]
  >([]);
  const [filesVersion, setFilesVersion] = useState<Version | null>(null);
  const [merge, setMerge] = useState(false);
  const video = useRef<HTMLMediaElement | MediaPlayback | null>(null);
  const second = useRef<HTMLMediaElement | MediaPlayback | null>(null);
  const frame = useRef<HTMLDivElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const loadedVersion = useRef("");
  const selectedId = query.get("comment") || query.get("element");
  const selected = data.feedback.find(
    (v) => v.id === selectedId && v.versionId === version?.id,
  );
  const visualFeedback =
    selected ||
    data.feedback.find(
      (value) =>
        value.id === previewFeedbackId && value.versionId === version?.id,
    );
  const recordedMoment =
    recordingPreviewTime !== null
      ? reviewMomentAt(visualFeedback?.reviewMoments, recordingPreviewTime)
      : undefined;
  const visibleDrawing =
    visualFeedback &&
    anchorContainsTime(visualFeedback, time, version?.frameRate || 30)
      ? visualFeedback.strokes
      : [];
  const displayedStrokes = [
    ...(recordedMoment
      ? strokesAtTime(recordedMoment.strokes, time)
      : visibleDrawing),
    ...(recordingActive ? strokesAtTime(strokes, time, 1 / 60) : strokes),
  ];
  const guest = query.get("review") === "1";
  const secondVersion = data.versions.find((v) => v.id === compareId);
  const feedback = data.feedback
    .filter((v) => v.versionId === version?.id && !v.replyTo)
    .filter(
      (v) =>
        filter === "All" ||
        (filter === "Completed"
          ? v.tags.some(
              (tag) =>
                data.labels.find((l) => l.id === tag)?.category === "Completed",
            )
          : !v.tags.some(
              (tag) =>
                data.labels.find((l) => l.id === tag)?.category === "Completed",
            )),
    )
    .filter(
      (v) =>
        !labelFilter.length || labelFilter.every((id) => v.tags.includes(id)),
    )
    .sort((a, b) =>
      sort === "Newest"
        ? b.createdAt.localeCompare(a.createdAt)
        : sort === "Oldest"
          ? a.createdAt.localeCompare(b.createdAt)
          : a.timestamp - b.timestamp,
    );
  const seek = (value: number) => {
    const next = Math.max(0, Math.min(duration || Infinity, value));
    if (video.current) video.current.currentTime = next;
    if (second.current && synced)
      second.current.currentTime = Math.min(
        next,
        second.current.duration || next,
      );
    setTime(next);
    window.dispatchEvent(
      new CustomEvent("flask-review-moment", {
        detail: { videoTime: next, strokes },
      }),
    );
  };
  const play = () => {
    const main = video.current;
    if (!main) return;
    if (main.paused) void main.play().catch((error) => notify(error.message));
    else main.pause();
  };
  const lifecycle = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const key = (event: KeyboardEvent) => {
      if (
        (event.target as Element)?.closest(
          'input,textarea,[contenteditable="true"]',
        )
      )
        return;
      const main = video.current;
      if (!main) return;
      if (event.key === " ") {
        event.preventDefault();
        if (main.paused) void main.play();
        else main.pause();
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        const rate = Number(node.dataset.frameRate) || 30;
        main.currentTime = Math.min(
          main.duration || Infinity,
          (Math.round(main.currentTime * rate) + (event.shiftKey ? 1 : 10)) /
            rate,
        );
        setTime(main.currentTime);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        const rate = Number(node.dataset.frameRate) || 30;
        main.currentTime = Math.max(
          0,
          (Math.round(main.currentTime * rate) - (event.shiftKey ? 1 : 10)) /
            rate,
        );
        setTime(main.currentTime);
      }
    };
    const draw = () => setDrawing((value) => !value);
    window.addEventListener("keydown", key);
    window.addEventListener("flask-draw", draw);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("flask-draw", draw);
      filmstripTask.current++;
    };
  }, []);
  if (!asset || !version)
    return (
      <div className="not-found">
        <h1>Asset Not Found</h1>
        <p>This video may have been moved or deleted.</p>
        <Pill onClick={() => navigate("/assets")}>Go to Assets</Pill>
      </div>
    );
  if (guest && !asset.permissions.link)
    return (
      <div className="not-found">
        <Icon name="Users" size={40} />
        <h1>This link is private</h1>
        <p>The owner hasn’t enabled access to this review.</p>
      </div>
    );
  const latest = asset.versionIds[0] === version.id;
  const versionNumber =
    asset.versionIds.length - asset.versionIds.indexOf(version.id);
  const allowFeedback = !guest || asset.permissions.feedback;
  const canVersions = !guest || !asset.permissions.exclusive;
  const canContext = !guest || asset.permissions.context;
  const isAudio = version.file.mime.startsWith("audio/");
  const zoomStyle = {
    transform: `translate(${pan.x}%, ${pan.y}%) scale(${zoom})`,
  };
  function changeZoom(value: number) {
    setFit("Fit");
    setZoom(value);
    setPan({ x: 0, y: 0 });
  }
  async function mutate(
    path: string,
    method: string,
    body?: unknown,
    message?: string,
  ) {
    try {
      const result = await store.mutate<{ id: string }>(path, method, body);
      if (message) notify(message);
      return result;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save");
    }
  }
  function handleOpenComment(comment: Feedback) {
    setFeedbackOpen(true);
    seek(comment.timestamp);
    setPreviewFeedbackId(comment.id);
    setRecordingPreviewTime(null);
    navigate(
      `${path}?${new URLSearchParams({ ...Object.fromEntries(query), comment: comment.id })}`,
    );
  }
  function handleTimelineFeedback(event: React.MouseEvent<HTMLButtonElement>) {
    const feedback = data.feedback.find(
      (value) => value.id === event.currentTarget.dataset.feedbackId,
    );
    if (feedback) handleOpenComment(feedback);
  }
  function clearComment() {
    const params = new URLSearchParams(query);
    params.delete("comment");
    params.delete("element");
    navigate(`${path}${params.size ? "?" + params : ""}`);
    setPreviewFeedbackId(null);
    setRecordingPreviewTime(null);
  }
  function point(event: React.PointerEvent<SVGSVGElement>): Point {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * 1000,
      y: ((event.clientY - box.top) / box.height) * 1000,
    };
  }
  function beginStroke(origin: { point: Point; time: number }) {
    const id = identifier();
    activeStroke.current = id;
    setDrawing(true);
    if (!recordingActive) video.current?.pause();
    setStrokes((current) => [
      ...current,
      {
        id,
        color,
        width: 3,
        points: [origin.point],
        startTimestamp: origin.time,
        endTimestamp: origin.time,
      },
    ]);
    setRedo([]);
  }
  function pointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (!allowFeedback || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rate = version?.frameRate || 30;
    const origin = {
      point: point(event),
      x: event.clientX,
      y: event.clientY,
      time: Math.round((video.current?.currentTime ?? time) * rate) / rate,
    };
    pointerOrigin.current = origin;
    if (drawing) beginStroke(origin);
  }
  function pointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const origin = pointerOrigin.current;
    if (!origin) return;
    if (
      !activeStroke.current &&
      Math.hypot(event.clientX - origin.x, event.clientY - origin.y) >= 8
    )
      beginStroke(origin);
    const id = activeStroke.current;
    if (!id) return;
    const next = point(event);
    setStrokes((current) =>
      current.map((stroke) =>
        stroke.id === id
          ? {
              ...stroke,
              points: [...stroke.points, next],
              ...(recordingActive
                ? {
                    startTimestamp: Math.min(
                      stroke.startTimestamp ?? time,
                      time,
                    ),
                    endTimestamp: Math.max(stroke.endTimestamp ?? time, time),
                  }
                : {}),
            }
          : stroke,
      ),
    );
  }
  function pointerUp(event: React.PointerEvent<SVGSVGElement>) {
    const clicked = pointerOrigin.current && !activeStroke.current;
    pointerOrigin.current = null;
    activeStroke.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (clicked) play();
    window.dispatchEvent(
      new CustomEvent("flask-review-moment", {
        detail: { videoTime: time, strokes },
      }),
    );
  }
  function snapshot() {
    const media = video.current;
    if (!(media instanceof HTMLVideoElement)) {
      notify("Save Frame requires a stored video file.");
      return;
    }
    try {
      const canvas = document.createElement("canvas");
      canvas.width = media.videoWidth;
      canvas.height = media.videoHeight;
      const context = canvas.getContext("2d");
      context?.drawImage(media, 0, 0);
      context!.lineCap = "round";
      for (const stroke of displayedStrokes) {
        context!.strokeStyle = stroke.color;
        context!.lineWidth = (stroke.width * canvas.width) / 1000;
        context!.beginPath();
        stroke.points.forEach((p, i) =>
          i
            ? context!.lineTo(
                (p.x / 1000) * canvas.width,
                (p.y / 1000) * canvas.height,
              )
            : context!.moveTo(
                (p.x / 1000) * canvas.width,
                (p.y / 1000) * canvas.height,
              ),
        );
        context!.stroke();
      }
      const anchor = document.createElement("a");
      anchor.href = canvas.toDataURL("image/png");
      anchor.download = `${asset!.name}-${timestamp(time).replace(":", "-")}.png`;
      anchor.click();
    } catch {
      notify("Frame export is unavailable for this source");
    }
  }
  function rememberMediaSize(id: string, width: number, height: number) {
    if (width && height)
      setMediaDimensions((current) =>
        current[id]?.width === width && current[id]?.height === height
          ? current
          : { ...current, [id]: { width, height } },
      );
  }
  const media = (item: Version, secondary = false) =>
    item.file.mime.startsWith("audio/") ? (
      <div className="audio-review">
        <Icon name="Mic" size={28} />
        <strong>{item.name}</strong>
        {item.audioWaveform ? (
          <img
            src={item.audioWaveform.url}
            alt="Audio waveform"
            className="audio-waveform"
          />
        ) : (
          <span className="muted">Audio preview</span>
        )}
        <audio
          src={(item.proxyFile || item.file).url}
          preload="metadata"
          muted={secondary || muted}
          ref={(node) => {
            if (secondary) second.current = node;
            else video.current = node;
          }}
          onLoadedMetadata={(event) => {
            if (!secondary) {
              setDuration(event.currentTarget.duration);
              if (selected) {
                event.currentTarget.currentTime = selected.timestamp;
                setTime(selected.timestamp);
              }
            }
            if (!item.audioWaveform)
              void store
                .mutate(`versions/${item.id}/probe`, "POST", {})
                .catch((error) => notify(String(error)));
          }}
          onTimeUpdate={(event) => {
            if (!secondary) {
              const value = event.currentTarget.currentTime;
              setTime(value);
              if (
                synced &&
                second.current &&
                Math.abs(second.current.currentTime - value) > 0.25
              )
                second.current.currentTime = value;
            }
          }}
          onPlay={() => {
            if (secondary) setSecondPlaying(true);
            else {
              setPlaying(true);
              if (synced) void second.current?.play();
            }
          }}
          onPause={() => {
            if (secondary) setSecondPlaying(false);
            else {
              setPlaying(false);
              if (synced) second.current?.pause();
            }
          }}
          onEnded={() => {
            if (secondary) setSecondPlaying(false);
            else setPlaying(false);
          }}
        />
        <input
          className="audio-waveform-seek"
          aria-label={
            secondary ? "Compare audio waveform seek" : "Audio waveform seek"
          }
          type="range"
          min={0}
          max={item.duration || duration || 1}
          step="0.01"
          value={Math.min(time, item.duration || duration || 1)}
          onChange={(event) => seek(Number(event.target.value))}
        />
      </div>
    ) : item.file.mime.startsWith("image/") ? (
      <img
        className="review-media"
        src={item.file.url}
        alt={asset.name}
        ref={(node) => {
          if (node?.complete)
            rememberMediaSize(item.id, node.naturalWidth, node.naturalHeight);
        }}
        onLoad={(event) => {
          const image = event.currentTarget;
          rememberMediaSize(item.id, image.naturalWidth, image.naturalHeight);
        }}
      />
    ) : item.file.mime === "video/youtube" ? (
      <YouTubePlayer
        title={item.name}
        url={item.file.url}
        muted={secondary || muted}
        onReady={(player) => {
          if (secondary) second.current = player;
          else {
            video.current = player;
            setDuration(player.duration);
            if (selected) {
              player.currentTime = selected.timestamp;
              setTime(selected.timestamp);
            }
            if (player.duration && !item.duration)
              void store.mutate(`versions/${item.id}`, "PATCH", {
                duration: player.duration,
              });
          }
        }}
        onTime={(value) => {
          if (!secondary) {
            setTime(value);
            if (
              synced &&
              second.current &&
              Math.abs(second.current.currentTime - value) > 0.25
            )
              second.current.currentTime = value;
          }
        }}
        onPlaying={(value) => {
          if (secondary) setSecondPlaying(value);
          else {
            setPlaying(value);
            if (synced) {
              if (value) void second.current?.play();
              else second.current?.pause();
            }
          }
        }}
        onError={notify}
      />
    ) : (
      <video
        className="review-media"
        src={(item.proxyFile || item.file).url}
        poster={item.thumbnail || undefined}
        playsInline
        preload="metadata"
        muted={secondary ? true : muted}
        ref={(node) => {
          if (node)
            rememberMediaSize(item.id, node.videoWidth, node.videoHeight);
          if (secondary) {
            second.current = node;
          } else {
            video.current = node;
            if (
              node &&
              node.readyState >= 1 &&
              loadedVersion.current !== item.id
            ) {
              loadedVersion.current = item.id;
              setDuration(node.duration);
              if (selected) {
                node.currentTime = selected.timestamp;
                setTime(selected.timestamp);
              }
            }
          }
        }}
        onLoadedMetadata={(event) => {
          const media = event.currentTarget;
          rememberMediaSize(item.id, media.videoWidth, media.videoHeight);
          if (!secondary) {
            loadedVersion.current = item.id;
            setDuration(event.currentTarget.duration);
            if (selected) {
              event.currentTarget.currentTime = selected.timestamp;
              setTime(selected.timestamp);
            }
          } else if (synced && video.current)
            event.currentTarget.currentTime = Math.min(
              video.current.currentTime,
              event.currentTarget.duration,
            );
          if (!item.frameRate)
            void store.mutate(`versions/${item.id}/probe`, "POST", {});
        }}
        onSeeking={(event) => {
          if (
            !secondary &&
            selected &&
            (!previewFeedbackId || previewFeedbackId === selected.id) &&
            !anchorContainsTime(
              selected,
              event.currentTarget.currentTime,
              item.frameRate || 30,
            )
          ) {
            setPreviewFeedbackId(selected.id);
            const params = new URLSearchParams(query);
            params.delete("comment");
            params.delete("element");
            navigate(`${path}${params.size ? "?" + params : ""}`);
          }
        }}
        onTimeUpdate={(event) => {
          if (!secondary) {
            const t = event.currentTarget.currentTime;
            setTime(t);
            window.dispatchEvent(
              new CustomEvent("flask-review-moment", {
                detail: { videoTime: t, strokes },
              }),
            );
            if (
              synced &&
              second.current &&
              Math.abs(second.current.currentTime - t) > 0.25
            )
              second.current.currentTime = Math.min(
                t,
                second.current.duration || t,
              );
          }
        }}
        onPlay={() => {
          if (secondary) setSecondPlaying(true);
          if (!secondary) {
            setPlaying(true);
            if (synced && second.current) void second.current.play();
          }
        }}
        onPause={() => {
          if (secondary) setSecondPlaying(false);
          if (!secondary) {
            setPlaying(false);
            if (synced) second.current?.pause();
          }
        }}
        onEnded={() => {
          if (!secondary) setPlaying(false);
        }}
        onClick={() => {
          if (secondary) {
            if (second.current?.paused) void second.current.play();
            else second.current?.pause();
          } else if (!drawing) play();
        }}
      />
    );
  const controls = (item: Version, secondary = false) => (
    <div className="player-controls">
      <IconButton
        icon={
          secondary
            ? secondPlaying
              ? "Pause"
              : "Play"
            : playing
              ? "Pause"
              : "Play"
        }
        label={secondary ? "Play Compare" : playing ? "Pause" : "Play"}
        onClick={() => {
          if (!secondary) play();
          else if (second.current) {
            if (second.current.paused) void second.current.play();
            else second.current.pause();
          }
        }}
      />
      <Menu
        label={
          <span className="player-time">
            {format === "Frames"
              ? Math.floor(time * 30)
                  .toString()
                  .padStart(4, "0")
              : format === "Timecode"
                ? `00:${timestamp(time)}:${String(Math.floor((time % 1) * 30)).padStart(2, "0")}`
                : timestamp(time)}
            <span>/</span>
            {timestamp(item.duration || duration)}
          </span>
        }
        title="Time Format"
      >
        {["Time", "Timecode", "Frames"].map((value) => (
          <MenuItem key={value} onClick={() => setFormat(value)}>
            {format === value ? "✓ " : ""}
            {value}
          </MenuItem>
        ))}
      </Menu>
      <div className="timeline">
        <input
          aria-label={secondary ? "Compare Seek" : "Seek Video"}
          type="range"
          min="0"
          max={item.duration || duration || 1}
          step="0.01"
          value={Math.min(time, item.duration || duration || 1)}
          onChange={(event) => seek(Number(event.target.value))}
        />
        {feedback.map((comment) => (
          <button
            className={`timeline-comment ${selectedId === comment.id ? "selected" : ""}`}
            style={{
              left: `${Math.min(100, (comment.timestamp / (item.duration || duration || 1)) * 100)}%`,
            }}
            key={comment.id}
            title={`${timestamp(comment.timestamp)} — ${comment.body}`}
            aria-label={`Feedback at ${timestamp(comment.timestamp)}`}
            data-feedback-id={comment.id}
            onClick={handleTimelineFeedback}
          />
        ))}
      </div>
      {!secondary && (
        <>
          <Menu label={<span>{rate}x</span>} title="Playback Speed">
            {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
              <MenuItem
                key={value}
                onClick={() => {
                  setRate(value);
                  if (video.current) video.current.playbackRate = value;
                  if (second.current) second.current.playbackRate = value;
                }}
              >
                {value}x
              </MenuItem>
            ))}
          </Menu>
          <IconButton
            icon={muted ? "VolumeX" : "Volume2"}
            label={muted ? "Unmute" : "Mute"}
            onClick={() => {
              if (video.current) video.current.muted = !muted;
              setMuted((value) => !value);
            }}
          />
          <IconButton
            icon="Undo2"
            label="Back"
            className="mobile-only mobile-back"
            onClick={() => seek(time - 5)}
          />
          <IconButton
            icon="Redo2"
            label="Forward"
            className="mobile-only mobile-forward"
            onClick={() => seek(time + 5)}
          />
          <Menu label="" icon="SlidersHorizontal" title="View Options">
            {["Fit", "Fill", "Original"].map((value) => (
              <MenuItem key={value} onClick={() => setFit(value)}>
                {fit === value ? "✓ " : ""}
                {value}
              </MenuItem>
            ))}
            <MenuItem
              icon="Image"
              onClick={() => {
                setFilmstrip((value) => !value);
                loadFilmstrip();
              }}
            >
              {filmstrip ? "Hide" : "Show"} Filmstrip
            </MenuItem>
            <MenuItem icon="Download" onClick={snapshot}>
              Save Frame
            </MenuItem>
            <MenuItem
              icon="Maximize"
              onClick={() => void stage.current?.requestFullscreen()}
            >
              Fullscreen
            </MenuItem>
          </Menu>
        </>
      )}
    </div>
  );
  return (
    <div
      style={
        {
          "--feedback-width": selected ? "500px" : "360px",
          "--mobile-media-height": `calc((100vw - 33px) / ${mediaDimensions[version.id] ? mediaDimensions[version.id].width / mediaDimensions[version.id].height : version.width / (version.height || 1) || 16 / 9} + 8px)`,
        } as CSSProperties
      }
      className={`review ${feedbackOpen || draftDocked ? "with-feedback" : ""} ${versionsOpen ? "with-versions" : ""} ${draftDocked ? "with-draft" : ""} ${selected ? "with-selected" : ""}`}
      data-frame-rate={version.frameRate || 30}
      ref={lifecycle}
    >
      <header className="review-header">
        <div className="breadcrumbs">
          {!sidebar && (
            <button
              className="wordmark review-wordmark"
              aria-label="Show Sidebar"
              onClick={showSidebar}
            >
              flask
            </button>
          )}
          <Icon name="ChevronRight" size={13} />
          <button
            className="review-team"
            onClick={() =>
              navigate(asset.folderId ? `/f/${asset.folderId}` : "/assets")
            }
          >
            <span className="team-icon">{data.team.icon}</span>
            {data.team.name}
          </button>
          <Icon name="ChevronRight" size={13} />
          {guest ? (
            <span>{asset.name}</span>
          ) : (
            <EditableName
              label="Asset Name"
              value={asset.name}
              onSave={(name) =>
                void mutate(
                  `assets/${asset.id}`,
                  "PATCH",
                  { name },
                  "Asset Renamed",
                )
              }
            />
          )}
          <Menu label="" title="Asset Options">
            <MenuItem
              icon="Link"
              onClick={() =>
                void copyText(`${location.origin}/a/${asset.id}`, notify)
              }
            >
              Copy Link
            </MenuItem>
            {!guest && (
              <>
                <MenuItem icon="Users" onClick={() => share(asset.id)}>
                  Permissions
                </MenuItem>
                <MenuItem
                  icon="Move"
                  onClick={() => {
                    setMerge(true);
                  }}
                >
                  Merge Into Another Asset
                </MenuItem>
                <MenuItem
                  icon="Trash2"
                  danger
                  onClick={() =>
                    void mutate(
                      `assets/${asset.id}`,
                      "DELETE",
                      undefined,
                      "Asset Deleted",
                    ).then(() => navigate("/assets"))
                  }
                >
                  Delete Asset
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
        <div className="header-actions">
          {(!guest || asset.permissions.download) && (
            <Menu label="" icon="Download" title="Download">
              <MenuItem icon="Download" onClick={() => download(version)}>
                Original File <small>{bytes(version.file.size)}</small>
              </MenuItem>
              <MenuItem
                icon="Video"
                onClick={() => downloadFile(version.proxyFile || version.file)}
              >
                Web Version <small>MP4</small>
              </MenuItem>
            </Menu>
          )}
          <IconButton
            icon="Link"
            label={selected ? "Copy Link to This Feedback" : "Copy Link"}
            onClick={() =>
              void copyText(
                selected
                  ? location.href
                  : `${location.origin}/a/${asset.id}${guest ? "?review=1" : ""}`,
                notify,
              )
            }
          />
          {!guest && (
            <Pill primary onClick={() => share(asset.id)}>
              Share
              <Icon name="ChevronDown" size={12} />
            </Pill>
          )}
        </div>
      </header>
      {!guest && (
        <div className="review-workflow">
        </div>
      )}
      <div className="review-toolbar">
        <div>
          {canVersions && (
            <>
              <IconButton
                icon="PanelLeft"
                label={versionsOpen ? "Hide Versions" : "Show Versions"}
                active={versionsOpen}
                onClick={() => setVersionsOpen((value) => !value)}
              />
              <Pill
                className={versionsOpen ? "active" : ""}
                onClick={() => setVersionsOpen((value) => !value)}
              >
                <span className="version-pill">v{versionNumber}</span>
                {versionsOpen ? "Versions" : null}
              </Pill>
            </>
          )}
          {!latest && (
            <span className="old-version">
              This is not the latest version
              <button onClick={() => navigate(`/a/${asset.id}`)}>
                Open Latest
              </button>
            </span>
          )}
          {secondVersion && (
            <>
              <Pill className="active" onClick={() => setCompareId(null)}>
                v{versionNumber} vs v
                {asset.versionIds.length -
                  asset.versionIds.indexOf(secondVersion.id)}
                <Icon name="X" size={12} />
              </Pill>
              <button
                className={`sync-button ${synced ? "active" : ""}`}
                onClick={() => setSynced((value) => !value)}
              >
                <Icon name="Link" size={12} />
                {synced ? "Synced" : "Unsynced"}
              </button>
            </>
          )}
        </div>
        <div
          className={`review-feedback-heading ${draftDocked ? "draft-heading" : ""}`}
        >
          <button
            className="mobile-feedback-title"
            onClick={() => {
              setDraftDocked(false);
              setFeedbackOpen(true);
            }}
          >
            Feedback
          </button>
          {draftDocked && (
            <>
              <IconButton
                icon="ArrowLeft"
                label="Back to Feedback"
                onClick={() => setDraftDocked(false)}
              />
              <span className="draft-heading-title">Add Feedback</span>
            </>
          )}
          {!draftDocked && (
            <div
              className={`feedback-navigation ${!feedbackOpen ? "mobile-only" : ""}`}
            >
              {selected ? (
                <button onClick={clearComment}>
                  <Icon name="ArrowLeft" size={14} />
                  All Feedback
                </button>
              ) : (
                <>
                  <Menu
                    label={
                      <>
                        <Icon name="Filter" size={13} />
                        Filter
                        {filter !== "All" || labelFilter.length ? " •" : ""}
                      </>
                    }
                  >
                    <div className="menu-caption">Status</div>
                    {["All", "Open", "Completed"].map((value) => (
                      <MenuItem key={value} onClick={() => setFilter(value)}>
                        {filter === value ? "✓ " : ""}
                        {value}
                      </MenuItem>
                    ))}
                    <div className="separator" />
                    <div className="menu-caption">Labels</div>
                    {data.labels.map((label) => (
                      <MenuItem
                        key={label.id}
                        onClick={() =>
                          setLabelFilter((current) =>
                            current.includes(label.id)
                              ? current.filter((id) => id !== label.id)
                              : [...current, label.id],
                          )
                        }
                      >
                        <span
                          className="color-dot"
                          style={{ background: label.color }}
                        />
                        {labelFilter.includes(label.id) ? "✓ " : ""}
                        {label.name}
                      </MenuItem>
                    ))}
                  </Menu>
                  <Menu label="" icon="Ellipsis" title="Feedback Options">
                    {["Timeline", "Newest", "Oldest"].map((value) => (
                      <MenuItem key={value} onClick={() => setSort(value)}>
                        {sort === value ? "✓ " : ""}
                        {value}
                      </MenuItem>
                    ))}
                    <MenuItem
                      icon="Copy"
                      onClick={() =>
                        void copyText(
                          feedback
                            .map((v) => `[${timestamp(v.timestamp)}] ${v.body}`)
                            .join("\n\n"),
                          notify,
                        )
                      }
                    >
                      Copy All Feedback
                    </MenuItem>
                  </Menu>
                </>
              )}
            </div>
          )}
          {!draftDocked && !feedbackOpen && (
            <span className="feedback-count">
              <Icon name="MessageSquare" size={13} />
              {feedback.length}
            </span>
          )}
          <IconButton
            icon="PanelRight"
            label={
              feedbackOpen || draftDocked ? "Hide Feedback" : "Show Feedback"
            }
            active={feedbackOpen || draftDocked}
            onClick={() => {
              if (draftDocked) {
                setDraftDocked(false);
                setFeedbackOpen(false);
              } else setFeedbackOpen((value) => !value);
            }}
          />
        </div>
      </div>
      <div
        className="review-body"
        style={
          {
            "--composer-leading": versionsOpen
              ? "var(--versions-width)"
              : "0px",
            "--composer-trailing":
              feedbackOpen || draftDocked ? "var(--feedback-width)" : "0px",
          } as CSSProperties
        }
      >
        {versionsOpen && (
          <aside className="versions-column">
            <header>
              <span>Versions</span>
              {!guest && (
                <Menu label="" icon="Plus" title="Add Version">
                  <MenuItem
                    icon="Upload"
                    onClick={() => openUpload(undefined, asset.id)}
                  >
                    From Device
                  </MenuItem>
                  <MenuItem
                    icon="Folder"
                    onClick={() => openImport(undefined, asset.id)}
                  >
                    Drive / Link
                  </MenuItem>
                </Menu>
              )}
            </header>
            {asset.versionIds.map((id, index) => {
              const item = data.versions.find((v) => v.id === id);
              if (!item) return null;
              const contextOpen = collapsedVersionContext.includes(id);
              const count = data.feedback.filter(
                (v) => v.versionId === id,
              ).length;
              return (
                <article
                  className={`version-card ${id === version.id ? "selected" : ""}`}
                  key={id}
                  draggable={!guest}
                  onDragStart={(event) =>
                    event.dataTransfer.setData("application/flask-version", id)
                  }
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const source = event.dataTransfer.getData(
                      "application/flask-version",
                    );
                    if (!source || source === id) return;
                    const ids = asset.versionIds.filter((v) => v !== source);
                    ids.splice(ids.indexOf(id), 0, source);
                    void mutate(
                      `assets/${asset.id}`,
                      "PATCH",
                      { versionIds: ids },
                      "Versions Reordered",
                    );
                  }}
                >
                  <div className="version-card-top">
                    <Menu
                      label={
                        <>
                          <span className="radio-dot">
                            {id === version.id ? "●" : "○"}
                          </span>
                          <span>v{asset.versionIds.length - index}</span>
                        </>
                      }
                      title={`Version ${asset.versionIds.length - index}`}
                    >
                      <MenuItem
                        onClick={() => {
                          navigate(`/a/${id}?pin=1`);
                          setPreviewFeedbackId(null);
                          setRecordingPreviewTime(null);
                        }}
                      >
                        Open
                      </MenuItem>
                      <MenuItem
                        onClick={() => {
                          if (id !== version.id) setCompareId(id);
                          setVersionsOpen(false);
                        }}
                      >
                        Compare <kbd>⇧</kbd>
                      </MenuItem>
                    </Menu>
                    <Avatar size={14} />
                    <small>{ago(item.createdAt)}</small>
                  </div>
                  <button
                    className="version-thumbnail"
                    onClick={() => navigate(`/a/${id}?pin=1`)}
                  >
                    {item.thumbnail ? (
                      <img src={item.thumbnail} alt={item.name} />
                    ) : (
                      <Icon name="Video" size={30} />
                    )}
                    <span>{timestamp(item.duration)}</span>
                    {count > 0 && (
                      <small>
                        <Icon name="MessageSquare" size={10} />
                        {count}
                      </small>
                    )}
                  </button>
                  <div className="version-card-bottom">
                    {canContext && (
                      <button
                        onClick={() =>
                          setCollapsedVersionContext((current) =>
                            current.includes(id)
                              ? current.filter((v) => v !== id)
                              : [...current, id],
                          )
                        }
                      >
                        <Icon name="Code2" size={13} />
                        Code and Context
                      </button>
                    )}
                    <Menu label="" title="Version Options">
                      <MenuItem
                        icon="Link"
                        onClick={() =>
                          void copyText(
                            `${location.origin}/a/${id}?pin=1`,
                            notify,
                          )
                        }
                      >
                        Copy Version Link
                      </MenuItem>
                      {!guest && (
                        <MenuItem
                          icon="Pencil"
                          onClick={() => {
                            const name = prompt("Version Name", item.name);
                            if (name)
                              void mutate(`versions/${id}`, "PATCH", { name });
                          }}
                        >
                          Rename Version
                        </MenuItem>
                      )}
                      {!guest && (
                        <>
                          <MenuItem
                            icon="ArrowUp"
                            onClick={() =>
                              void mutate(
                                `assets/${asset.id}`,
                                "PATCH",
                                {
                                  versionIds: [
                                    id,
                                    ...asset.versionIds.filter((v) => v !== id),
                                  ],
                                },
                                "Current Version Updated",
                              )
                            }
                          >
                            Make Current
                          </MenuItem>
                          <MenuItem
                            icon="Move"
                            onClick={async () => {
                              const result = await mutate(
                                `versions/${id}/split`,
                                "POST",
                                {},
                                "Version Split",
                              );
                              if (result) navigate(`/a/${result.id}`);
                            }}
                          >
                            Split into New Asset
                          </MenuItem>
                        </>
                      )}
                      {!guest && (
                        <MenuItem
                          icon="RefreshCw"
                          onClick={() =>
                            void mutate(
                              `versions/${id}/process`,
                              "POST",
                              {},
                              "Web Version Created",
                            )
                          }
                        >
                          Create Web Version
                        </MenuItem>
                      )}
                      {!guest && (
                        <MenuItem
                          icon="Trash2"
                          danger
                          onClick={async () => {
                            await mutate(
                              `versions/${id}`,
                              "DELETE",
                              undefined,
                              "Version Deleted",
                            );
                            navigate(`/a/${asset.id}`);
                          }}
                        >
                          Delete Version
                        </MenuItem>
                      )}
                      {(!guest || asset.permissions.download) && (
                        <MenuItem
                          icon="Download"
                          onClick={() => download(item)}
                        >
                          Download
                        </MenuItem>
                      )}
                    </Menu>
                  </div>
                  {contextOpen && canContext && (
                    <CodeContext
                      version={item}
                      readonly={guest}
                      onFiles={() => setFilesVersion(item)}
                    />
                  )}
                </article>
              );
            })}
          </aside>
        )}
        <section className="player-section" ref={stage}>
          <div
            className={`media-stage ${secondVersion ? "comparing" : ""} fit-${fit.toLowerCase()}`}
            onPointerDownCapture={(event) => {
              if (
                !panMode ||
                drawing ||
                zoom <= 1 ||
                !(event.target as Element).closest(".media-fit")
              )
                return;
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.setPointerCapture(event.pointerId);
              panOrigin.current = {
                x: event.clientX,
                y: event.clientY,
                panX: pan.x,
                panY: pan.y,
                width: frame.current?.clientWidth || 1,
                height: frame.current?.clientHeight || 1,
              };
            }}
            onPointerMove={(event) => {
              const origin = panOrigin.current;
              if (!origin) return;
              const limit = 50 * (zoom - 1);
              setPan({
                x: Math.max(
                  -limit,
                  Math.min(
                    limit,
                    origin.panX +
                      ((event.clientX - origin.x) * 100) / origin.width,
                  ),
                ),
                y: Math.max(
                  -limit,
                  Math.min(
                    limit,
                    origin.panY +
                      ((event.clientY - origin.y) * 100) / origin.height,
                  ),
                ),
              });
            }}
            onPointerUp={() => {
              panOrigin.current = null;
            }}
            onPointerCancel={() => {
              panOrigin.current = null;
            }}
          >
            <div className="media-cell">
              <div
                className="media-fit"
                ref={frame}
                style={
                  {
                    "--ratio": mediaDimensions[version.id]
                      ? mediaDimensions[version.id].width /
                        mediaDimensions[version.id].height
                      : version.width / (version.height || 1) || 16 / 9,
                    ...zoomStyle,
                  } as CSSProperties
                }
              >
                {media(version)}
                <svg
                  className={`drawing-layer ${drawing ? "drawing" : ""} ${allowFeedback && !isAudio ? "interactive" : ""}`}
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  onPointerDown={pointerDown}
                  onPointerMove={pointerMove}
                  onPointerUp={pointerUp}
                  onPointerCancel={() => {
                    pointerOrigin.current = null;
                    activeStroke.current = null;
                  }}
                >
                  {displayedStrokes.map((stroke) => (
                    <polyline
                      key={stroke.id}
                      points={stroke.points
                        .map((p) => `${p.x},${p.y}`)
                        .join(" ")}
                      fill="none"
                      stroke={stroke.color}
                      strokeWidth={stroke.width}
                      vectorEffect="non-scaling-stroke"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                </svg>
              </div>
              {secondVersion && (
                <span className="compare-label">
                  v{versionNumber} · Main Version
                </span>
              )}
            </div>
            {secondVersion && (
              <div className="media-cell">
                <div
                  className="media-fit"
                  style={
                    {
                      "--ratio": mediaDimensions[secondVersion.id]
                        ? mediaDimensions[secondVersion.id].width /
                          mediaDimensions[secondVersion.id].height
                        : secondVersion.width / (secondVersion.height || 1) ||
                          16 / 9,
                      ...zoomStyle,
                    } as CSSProperties
                  }
                >
                  {media(secondVersion, true)}
                </div>
                <button
                  className="compare-label"
                  onClick={() => navigate(`/a/${secondVersion.id}?pin=1`)}
                >
                  v
                  {asset.versionIds.length -
                    asset.versionIds.indexOf(secondVersion.id)}{" "}
                  · Make Main
                </button>
              </div>
            )}
            {version.status === "failed" && (
              <div className="media-processing">
                <Icon name="RefreshCw" size={24} />
                Upload did not finish
                <Pill onClick={() => openUpload(undefined, asset.id)}>
                  Upload Again
                </Pill>
              </div>
            )}
            {version.status === "uploading" && (
              <div className="media-processing">
                <Icon name="LoaderCircle" size={24} />
                Processing your video...
              </div>
            )}
            {drawing && (
              <div className="drawing-toolbar">
                <button
                  className="drawing-pen"
                  aria-label="Draw on Frame"
                  onClick={() => setDrawing(false)}
                >
                  <img src="/images/recorder-pen.svg" alt="" />
                </button>
                {["#009cff", "#24d956", "#ffd600", "#ff453a", "#ffffff"].map(
                  (value) => (
                    <button
                      aria-label={`Pen ${value}`}
                      className={color === value ? "active" : ""}
                      style={{ background: value }}
                      key={value}
                      onClick={() => setColor(value)}
                    />
                  ),
                )}
                <Menu label="" title="Drawing Options">
                  <IconButton
                    icon="Undo2"
                    label="Undo Drawing"
                    onClick={() => {
                      if (strokes.length) {
                        setRedo((value) => [
                          strokes[strokes.length - 1],
                          ...value,
                        ]);
                        setStrokes((value) => value.slice(0, -1));
                      }
                    }}
                  />
                  <IconButton
                    icon="Redo2"
                    label="Redo Drawing"
                    onClick={() => {
                      if (redo.length) {
                        setStrokes((value) => [...value, redo[0]]);
                        setRedo((value) => value.slice(1));
                      }
                    }}
                  />
                  <IconButton
                    icon="Trash2"
                    label="Clear Drawing"
                    onClick={() => {
                      setRedo(strokes);
                      setStrokes([]);
                    }}
                  />
                  <IconButton
                    icon="Check"
                    label="Done Drawing"
                    onClick={() => setDrawing(false)}
                  />
                </Menu>
              </div>
            )}
            {!isAudio && (
              <div className="review-zoom">
                <label>
                  Zoom
                  <select
                    aria-label="Review zoom"
                    value={zoom}
                    onChange={(event) => changeZoom(Number(event.target.value))}
                  >
                    {[...new Set([1, 1.5, 2, 3, 4, zoom])]
                      .sort((a, b) => a - b)
                      .map((value) => (
                        <option key={value} value={value}>
                          {value === 1
                            ? "Fit"
                            : `${Math.round(value * 100)}% fit`}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  onClick={() =>
                    changeZoom(
                      (mediaDimensions[version.id]?.width ||
                        version.width ||
                        frame.current?.clientWidth ||
                        1) / (frame.current?.clientWidth || 1),
                    )
                  }
                >
                  1:1
                </button>
                <button
                  className={panMode ? "active" : ""}
                  aria-pressed={panMode}
                  onClick={() => {
                    setPanMode((value) => !value);
                    setDrawing(false);
                  }}
                >
                  Pan
                </button>
                <button onClick={() => changeZoom(1)}>Reset</button>
                {zoom > 1 && (
                  <div
                    className="review-minimap"
                    role="img"
                    aria-label={`Zoom overview at ${zoom * 100} percent`}
                  >
                    <span
                      style={{
                        width: `${100 / zoom}%`,
                        height: `${100 / zoom}%`,
                        left: `${50 - 50 / zoom - pan.x / zoom}%`,
                        top: `${50 - 50 / zoom - pan.y / zoom}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
          {filmstrip && (
            <div className="filmstrip">
              {Array.from({ length: 12 }, (_, i) => (
                <button
                  key={i}
                  onClick={() => seek((i * duration) / 12)}
                  style={{
                    backgroundImage: `url(${filmstripFrames[i]?.url || version.thumbnail})`,
                  }}
                >
                  <span>{timestamp((i * duration) / 12)}</span>
                </button>
              ))}
            </div>
          )}
          <div className="review-anchor-host" ref={setAnchorTarget} />
        </section>
        {allowFeedback && !selected && (
          <div className={`floating-composer ${draftDocked ? "docked" : ""}`}>
            <Composer
              key={version.id}
              docked={draftDocked}
              onDockChange={setDraftDocked}
              onActivate={() => {
                setDrawing(true);
                video.current?.pause();
              }}
              anchorTarget={anchorTarget}
              versionId={version.id}
              time={time}
              strokes={strokes}
              onRecording={(active) => {
                setRecordingActive(active);
                if (active) {
                  video.current?.pause();
                  window.dispatchEvent(
                    new CustomEvent("flask-review-moment", {
                      detail: { videoTime: time, strokes },
                    }),
                  );
                }
              }}
              onSubmitted={() => {
                setStrokes([]);
                setDrawing(false);
                setDraftDocked(false);
                setFeedbackOpen(true);
              }}
            />
          </div>
        )}
        {
          <aside
            className={`feedback-column ${draftDocked ? "draft-background" : ""} ${!feedbackOpen && !draftDocked ? "mobile-only" : ""}`}
          >
            <div className="feedback-list">
              {(selected ? [selected] : feedback).map((comment) => (
                <FeedbackCard
                  key={comment.id}
                  editable={!guest}
                  allowReply={allowFeedback}
                  feedback={comment}
                  selected={Boolean(selected)}
                  detail={Boolean(selected)}
                  onSeek={seek}
                  onDraw={(value) =>
                    setPreviewFeedbackId(value.length ? comment.id : null)
                  }
                  onRecordingTime={(value) => {
                    setRecordingPreviewTime(value);
                    setPreviewFeedbackId(comment.id);
                    const moment = reviewMomentAt(comment.reviewMoments, value);
                    if (moment && Math.abs(moment.videoTime - time) > 0.1)
                      seek(moment.videoTime);
                  }}
                  onOpen={() => {
                    if (!selected) handleOpenComment(comment);
                  }}
                />
              ))}
              {!selected && !feedback.length && (
                <div className="no-feedback">
                  <Icon name="MessageSquare" size={26} />
                  <p>No Feedback Yet</p>
                </div>
              )}
            </div>
          </aside>
        }
      </div>
      <div className="review-player-bottom">
        {controls(version)}
        {secondVersion && controls(secondVersion, true)}
      </div>
      {filesVersion && (
        <WorkingFiles
          version={filesVersion}
          onClose={() => setFilesVersion(null)}
        />
      )}
      {merge && (
        <Modal title="Merge Into Another Asset" onClose={() => setMerge(false)}>
          <div className="folder-picker">
            {data.assets
              .filter((v) => v.id !== asset.id && !v.deletedAt)
              .map((target) => (
                <button
                  key={target.id}
                  onClick={async () => {
                    await mutate(
                      `assets/${target.id}/merge`,
                      "POST",
                      { sourceIds: [asset.id] },
                      "Assets Merged",
                    );
                    setMerge(false);
                    navigate(`/a/${target.id}`);
                  }}
                >
                  <Icon name="Video" />
                  {target.name}
                  <Icon name="ArrowRight" />
                </button>
              ))}
            {data.assets.filter((v) => v.id !== asset.id && !v.deletedAt)
              .length === 0 && (
              <p className="muted">
                Upload another asset to merge these versions into it.
              </p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
