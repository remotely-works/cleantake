"use client";
import { useCallback, useImperativeHandle, useRef } from "react";

export type MediaPlayback = {
  currentTime: number;
  duration: number;
  paused: boolean;
  playbackRate: number;
  muted: boolean;
  play: () => Promise<void>;
  pause: () => void;
};
type Player = {
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getPlaybackRate(): number;
  isMuted(): boolean;
  seekTo(time: number, ahead: boolean): void;
  setPlaybackRate(rate: number): void;
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  unMute(): void;
  destroy(): void;
};
type YouTubeApi = {
  Player: new (node: HTMLElement, config: Record<string, unknown>) => Player;
};
let apiPromise: Promise<YouTubeApi> | undefined;
function loadApi() {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<YouTubeApi>((resolve, reject) => {
    const host = window as typeof window & {
      YT?: YouTubeApi;
      onYouTubeIframeAPIReady?: () => void;
    };
    if (host.YT?.Player) {
      resolve(host.YT);
      return;
    }
    const previous = host.onYouTubeIframeAPIReady;
    host.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (host.YT) resolve(host.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      apiPromise = undefined;
      reject(new Error("YouTube could not be loaded"));
    };
    document.head.appendChild(script);
  });
  return apiPromise;
}
export function YouTubePlayer(props: {
  url: string;
  title: string;
  muted: boolean;
  onReady: (player: MediaPlayback) => void;
  onTime: (time: number) => void;
  onPlaying: (playing: boolean) => void;
  onError: (message: string) => void;
}) {
  const current = useRef(props);
  useImperativeHandle(current, () => props);
  const attach = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      let canceled = false;
      let player: Player | undefined;
      let timer: ReturnType<typeof setInterval> | undefined;
      const source = new URL(current.current.url);
      const id =
        source.hostname === "youtu.be"
          ? source.pathname.slice(1)
          : source.searchParams.get("v") || source.pathname.split("/").pop();
      void loadApi()
        .then((api) => {
          if (canceled) return;
          const target = document.createElement("div");
          node.appendChild(target);
          player = new api.Player(target, {
            videoId: id,
            playerVars: {
              controls: 0,
              playsinline: 1,
              rel: 0,
              origin: location.origin,
            },
            events: {
              onReady: () => {
                if (!player || canceled) return;
                const controller: MediaPlayback = {
                  get currentTime() {
                    return player?.getCurrentTime() || 0;
                  },
                  set currentTime(time) {
                    player?.seekTo(time, true);
                  },
                  get duration() {
                    return player?.getDuration() || 0;
                  },
                  get paused() {
                    return player?.getPlayerState() !== 1;
                  },
                  get playbackRate() {
                    return player?.getPlaybackRate() || 1;
                  },
                  set playbackRate(rate) {
                    player?.setPlaybackRate(rate);
                  },
                  get muted() {
                    return player?.isMuted() || false;
                  },
                  set muted(value) {
                    if (value) player?.mute();
                    else player?.unMute();
                  },
                  play: async () => player?.playVideo(),
                  pause: () => player?.pauseVideo(),
                };
                controller.muted = current.current.muted;
                current.current.onReady(controller);
                timer = setInterval(
                  () => current.current.onTime(controller.currentTime),
                  200,
                );
              },
              onStateChange: (event: { data: number }) => {
                if (!canceled) current.current.onPlaying(event.data === 1);
              },
              onError: (event: { data: number }) =>
                !canceled &&
                current.current.onError(
                  `YouTube cannot play this video (${event.data}). Check that it allows embedded playback.`,
                ),
            },
          });
        })
        .catch((error) => {
          if (!canceled) current.current.onError(error.message);
        });
      return () => {
        canceled = true;
        clearInterval(timer);
        player?.destroy();
        node.replaceChildren();
      };
    },
    [props.url],
  );
  return (
    <div className="youtube-player" aria-label={props.title} ref={attach} />
  );
}
