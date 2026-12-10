<script lang="ts">
  let videoEl = $state<HTMLVideoElement | undefined>(undefined);
  let playing = $state(false);
  let hasStarted = $state(false);
  let muted = $state(false);
  let currentTime = $state(0);
  let duration = $state(30.5);

  const progress = $derived(duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0);

  function formatTime(secs: number): string {
    const whole = Math.max(0, Math.floor(secs));
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  async function togglePlay() {
    if (!videoEl) return;
    if (videoEl.paused || videoEl.ended) {
      hasStarted = true;
      try {
        await videoEl.play();
      } catch {
        playing = false;
      }
    } else {
      videoEl.pause();
    }
  }

  function toggleMute() {
    if (!videoEl) return;
    muted = !muted;
    videoEl.muted = muted;
  }

  function seek(event: MouseEvent) {
    if (!videoEl || !duration) return;
    const bar = event.currentTarget as HTMLElement;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    videoEl.currentTime = ratio * duration;
    currentTime = videoEl.currentTime;
    hasStarted = true;
  }

  function requestFullscreen() {
    if (!videoEl) return;
    if (videoEl.requestFullscreen) {
      videoEl.requestFullscreen();
    } else if ('webkitEnterFullscreen' in videoEl) {
      (videoEl as HTMLVideoElement & { webkitEnterFullscreen: () => void }).webkitEnterFullscreen();
    }
  }
</script>

<div class="outcome" aria-label="Example: a pull request with code changes turned into a real CleanTake launch video.">
  <div class="code-card">
    <div class="code-head">
      <span class="pr-title">
        <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="5" cy="4" r="2" />
          <circle cx="5" cy="16" r="2" />
          <circle cx="15" cy="16" r="2" />
          <path d="M5 6v8M15 14V8q0-3-3-3H9M11 3 9 5l2 2" />
        </svg>
        <span>feat: bulk invoice export</span>
      </span>
      <span class="repo">your-repo</span>
    </div>

    <div class="diff-box">
      <div class="diff-bar">
        <span>src/export/bulk.ts</span>
        <span class="diff-stat">+3 −1</span>
      </div>
      <pre class="diff-code"><code><span class="line">  export async function run(ids) &#123;</span><span class="line del">−  for (const id of ids) await one(id)</span><span class="line add">+  const jobs = ids.map(toJob)</span><span class="line add">+  await queue.addAll(jobs)</span><span class="line add">+  return zip(jobs)</span><span class="line">  &#125;</span></code></pre>
    </div>

    <div class="files" aria-label="Included files">
      <span>bulk.ts</span>
      <span>ExportButton.tsx</span>
      <span>README.md</span>
    </div>
  </div>

  <div class="connector" aria-hidden="true">
    <span class="dash"></span>
    <span class="badge">
      <svg viewBox="0 0 26 30" width="22" height="26" fill="none" stroke-width="2.8" stroke-linecap="round">
        <path d="M11 1.5 4.5 28.5" stroke="#ffffff" />
        <path d="M21.5 1.5 15 28.5" stroke="#e4f222" />
      </svg>
    </span>
    <span class="arrow">
      <svg class="arrow-h" viewBox="0 0 28 12" width="28" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M1 6h25" stroke-dasharray="6 6" />
        <path d="m21 1 5 5-5 5" />
      </svg>
      <svg class="arrow-v" viewBox="0 0 12 28" width="12" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M6 1v25" stroke-dasharray="6 6" />
        <path d="m1 21 5 5 5-5" />
      </svg>
    </span>
  </div>

  <div class="video-card">
    <div class="screen" class:is-playing={playing}>
      <video
        bind:this={videoEl}
        src="/videos/bulk-invoice-export-v1.mp4"
        poster="/videos/bulk-invoice-export-v1.jpg"
        preload="metadata"
        playsinline
        onclick={togglePlay}
        onplay={() => { playing = true; hasStarted = true; }}
        onpause={() => { playing = false; }}
        onended={() => { playing = false; hasStarted = false; currentTime = 0; }}
        ontimeupdate={() => { if (videoEl) currentTime = videoEl.currentTime; }}
        onloadedmetadata={() => { if (videoEl && Number.isFinite(videoEl.duration)) duration = videoEl.duration; }}
      >
        <track kind="captions" src="/compare/bulk-invoice-export.vtt" srclang="en" label="English" />
      </video>

      {#if !hasStarted}
        <div class="cover-overlay">
          <div class="screen-head">
            <span class="screen-overline">New in your app</span>
            <p class="screen-title">Export every invoice <span class="accent-text">in one click.</span></p>
          </div>
          <button
            class="play-btn"
            type="button"
            aria-label="Play CleanTake launch video: Export every invoice in one click"
            onclick={togglePlay}
          >
            <svg viewBox="0 0 12 12" width="24" height="24" fill="currentColor" aria-hidden="true">
              <path d="M3.2 1.5 10.5 6 3.2 10.5Z" />
            </svg>
          </button>
          <div class="cover-spacer" aria-hidden="true"></div>
        </div>
      {:else if !playing}
        <button
          class="play-btn center-resume"
          type="button"
          aria-label="Resume launch video"
          onclick={togglePlay}
        >
          <svg viewBox="0 0 12 12" width="24" height="24" fill="currentColor" aria-hidden="true">
            <path d="M3.2 1.5 10.5 6 3.2 10.5Z" />
          </svg>
        </button>
      {/if}

      <div class="controls" class:started={hasStarted}>
        {#if hasStarted}
          <button
            class="ctrl-btn"
            type="button"
            aria-label={playing ? 'Pause video' : 'Play video'}
            onclick={togglePlay}
          >
            {#if playing}
              <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
                <rect x="3" y="2.5" width="3.5" height="11" rx="0.8" />
                <rect x="9.5" y="2.5" width="3.5" height="11" rx="0.8" />
              </svg>
            {:else}
              <svg viewBox="0 0 12 12" width="13" height="13" fill="currentColor" aria-hidden="true">
                <path d="M3 1.5 10.5 6 3 10.5Z" />
              </svg>
            {/if}
          </button>
        {/if}

        <span class="time">{formatTime(currentTime)}</span>

        <button
          class="track-btn"
          type="button"
          aria-label="Seek video timeline"
          onclick={seek}
        >
          <span class="track">
            <span class="fill" style={`width: ${progress}%`}></span>
          </span>
        </button>

        <span class="time">{formatTime(duration)}</span>

        {#if hasStarted}
          <button
            class="ctrl-btn"
            type="button"
            aria-label={muted ? 'Unmute video' : 'Mute video'}
            aria-pressed={muted}
            onclick={toggleMute}
          >
            {#if muted}
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3.5 7.5h3.2L11 4v12l-4.3-3.5H3.5zM14 7.5l4 5M18 7.5l-4 5" />
              </svg>
            {:else}
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3.5 7.5h3.2L11 4v12l-4.3-3.5H3.5zM14.5 7a4.5 4.5 0 0 1 0 6M16.8 4.8a7.5 7.5 0 0 1 0 10.4" />
              </svg>
            {/if}
          </button>

          <button
            class="ctrl-btn"
            type="button"
            aria-label="Open video fullscreen"
            onclick={requestFullscreen}
          >
            <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4" />
            </svg>
          </button>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .outcome {
    display: flex;
    align-items: center;
    gap: 0;
    width: 100%;
    max-width: 1104px;
    margin-top: 40px;
    text-align: left;
  }

  .code-card,
  .video-card {
    min-width: 0;
    border: 1px solid var(--line);
    border-radius: 24px;
    background: var(--white);
    box-shadow: 0 24px 56px rgb(43 42 65 / 0.12);
  }

  .code-card {
    flex: 1 1 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 24px;
  }

  .code-head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .pr-title {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    color: var(--ink);
    font-size: 15px;
    font-weight: 600;
    line-height: 20px;
  }

  .pr-title svg {
    flex: none;
  }

  .pr-title span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .repo {
    margin-left: auto;
    flex: none;
    color: var(--muted);
    font: 400 12px/16px var(--mono);
  }

  .diff-box {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--surface-2);
  }

  .diff-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 12px;
    border-bottom: 1px solid var(--line);
    color: var(--muted);
    font: 400 12px/18px var(--mono);
  }

  .diff-stat {
    font-variant-numeric: tabular-nums;
  }

  .diff-code {
    margin: 0;
    padding: 4px 0;
    overflow-x: auto;
    font: 400 12px/22px var(--mono);
    color: var(--muted);
  }

  .diff-code code {
    display: block;
  }

  .line {
    display: block;
    padding: 0 12px;
    white-space: pre;
  }

  .line.del {
    background: var(--surface);
    color: var(--muted);
  }

  .line.add {
    background: color-mix(in srgb, var(--accent) 40%, transparent);
    color: var(--ink);
  }

  .files {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .files span {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 10px;
    border-radius: 999px;
    background: var(--surface);
    color: var(--ink);
    font: 400 12px/16px var(--mono);
  }

  .connector {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 0 16px;
    color: var(--ink);
  }

  .dash {
    display: block;
    width: 28px;
    height: 2px;
    background: repeating-linear-gradient(90deg, var(--ink) 0 6px, transparent 6px 12px);
  }

  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: var(--ink);
    box-shadow: 0 12px 28px rgb(12 10 8 / 0.22);
  }

  .arrow {
    display: inline-flex;
    align-items: center;
    color: var(--ink);
  }

  .arrow-v {
    display: none;
  }

  .video-card {
    flex: 1.2 1 0;
    padding: 12px;
  }

  .screen {
    position: relative;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: 16px;
    background: var(--ink);
    color: var(--white);
  }

  video {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    cursor: pointer;
    background: var(--ink);
  }

  .cover-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 24px 24px 44px;
    background: var(--ink);
    text-align: center;
    z-index: 2;
  }

  .screen-head {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }

  .screen-overline {
    color: rgb(255 255 255 / 0.7);
    font: 400 11px/14px var(--mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .screen-title {
    max-width: 380px;
    margin: 0;
    font: 600 28px/32px var(--display);
    letter-spacing: -0.02em;
    text-wrap: balance;
  }

  .cover-spacer {
    height: 4px;
  }

  .play-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 84px;
    height: 84px;
    border: 0;
    border-radius: 50%;
    background: var(--accent);
    color: var(--ink);
    box-shadow: 0 0 0 14px rgb(255 255 255 / 0.08), 0 20px 40px rgb(0 0 0 / 0.45);
    transition: transform 200ms var(--ease), opacity 200ms ease-out;
  }

  .play-btn:hover {
    transform: scale(1.04);
    opacity: 0.94;
  }

  .play-btn:focus-visible {
    outline: 2px solid var(--white);
    outline-offset: 6px;
  }

  .center-resume {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    z-index: 3;
  }

  .center-resume:hover {
    transform: translate(-50%, -50%) scale(1.04);
  }

  .controls {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 18px 14px;
    color: rgb(255 255 255 / 0.85);
    font: 400 11px/14px var(--mono);
    font-variant-numeric: tabular-nums;
    transition: opacity 220ms ease-out;
  }

  .controls.started {
    background: linear-gradient(transparent, rgb(12 10 8 / 0.82));
    padding-top: 24px;
  }

  .screen.is-playing .controls {
    opacity: 0;
  }

  .screen.is-playing:hover .controls,
  .screen.is-playing:focus-within .controls {
    opacity: 1;
  }

  .ctrl-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.14);
    color: var(--white);
    flex: none;
    transition: background-color 180ms;
  }

  .ctrl-btn:hover {
    background: rgb(255 255 255 / 0.26);
  }

  .time {
    flex: none;
  }

  .track-btn {
    flex: 1;
    display: flex;
    align-items: center;
    height: 20px;
    padding: 0;
    border: 0;
    background: transparent;
  }

  .track {
    display: block;
    width: 100%;
    height: 4px;
    overflow: hidden;
    border-radius: 2px;
    background: rgb(255 255 255 / 0.25);
  }

  .fill {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: var(--accent);
  }

  @media (max-width: 991px) {
    .outcome {
      flex-direction: column;
      align-items: stretch;
      max-width: 560px;
    }

    .connector {
      flex-direction: column;
      padding: 12px 0;
    }

    .dash {
      width: 2px;
      height: 24px;
      background: repeating-linear-gradient(180deg, var(--ink) 0 6px, transparent 6px 12px);
    }

    .arrow-h {
      display: none;
    }

    .arrow-v {
      display: block;
    }
  }

  @media (max-width: 640px) {
    .outcome {
      margin-top: 24px;
    }

    .code-card {
      padding: 16px;
      border-radius: 20px;
    }

    .video-card {
      padding: 8px;
      border-radius: 20px;
    }

    .screen {
      border-radius: 14px;
    }

    .cover-overlay {
      padding: 16px 16px 38px;
    }

    .screen-overline {
      display: none;
    }

    .screen-title {
      font-size: 18px;
      line-height: 22px;
    }

    .play-btn {
      width: 60px;
      height: 60px;
      box-shadow: 0 0 0 10px rgb(255 255 255 / 0.08), 0 12px 28px rgb(0 0 0 / 0.45);
    }
  }
</style>
