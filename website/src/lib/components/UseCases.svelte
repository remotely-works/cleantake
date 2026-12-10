<script lang="ts">
  let dialogEl = $state<HTMLDialogElement | undefined>(undefined);
  let videoEl = $state<HTMLVideoElement | undefined>(undefined);

  async function openLaunchVideo() {
    if (!dialogEl) return;
    if (!dialogEl.open) dialogEl.showModal();
    if (videoEl) {
      videoEl.currentTime = 0;
      try {
        await videoEl.play();
      } catch {
        videoEl.pause();
      }
    }
  }

  function closeLaunchVideo() {
    if (videoEl) {
      videoEl.pause();
      videoEl.currentTime = 0;
    }
    if (dialogEl?.open) dialogEl.close();
  }

  function onDialogClick(event: MouseEvent) {
    if (event.target === dialogEl) closeLaunchVideo();
  }
</script>

<section class="use-cases section" id="why" aria-labelledby="use-cases-heading">
  <div class="wrap">
    <div class="heading">
      <p class="overline">Use cases</p>
      <h2 class="section-heading" id="use-cases-heading">Show what changed to <span class="mark">the people who need to know.</span></h2>
    </div>
    <div class="cards">
      <article>
        <div class="frame">
          <button
            class="shot-launch"
            type="button"
            aria-label="Play launch video: One skill. Three harnesses."
            onclick={openLaunchVideo}
          >
            <img src="/images/use-case-launch-v2.webp" alt="One skill. Three harnesses. launch video thumbnail." width="848" height="477" loading="lazy" decoding="async" />
            <span class="play-badge" aria-hidden="true">
              <svg viewBox="0 0 12 12" width="14" height="14" fill="currentColor"><path d="M3 1.5 10.5 6 3 10.5Z" /></svg>
            </span>
          </button>
          <span class="chip fragment bottom-right"><i></i>MP4 + matching thumbnail</span>
        </div>
        <div class="text">
          <h3 class="title-3">Launch video</h3>
          <p class="body-2">Show customers what is new and how it works—not just a list of changes.</p>
        </div>
      </article>

      <article>
        <div class="frame">
          <img class="shot-changelog" src="/images/use-case-changelog-v2.webp" alt="The CleanTake timeline with scene, text, and audio tracks." width="1160" height="172" loading="lazy" decoding="async" />
          <span class="chip fragment top-left"><i></i>30 seconds to 3 minutes</span>
        </div>
        <div class="text">
          <h3 class="title-3">Team changelog</h3>
          <p class="body-2">Help teammates understand what shipped without another meeting or long Slack post.</p>
        </div>
      </article>

      <article>
        <div class="frame">
          <img class="shot-pr" src="/images/use-case-pr-v2.webp" alt="Clippy in the CleanTake editor with an edit request." width="518" height="215" loading="lazy" decoding="async" />
          <span class="chip fragment bottom-left"><i></i>Editable project files</span>
        </div>
        <div class="text">
          <h3 class="title-3">Pull request walkthrough</h3>
          <p class="body-2">Give reviewers the context behind a change before they read the diff.</p>
        </div>
      </article>
    </div>
  </div>

  <dialog
    bind:this={dialogEl}
    class="video-dialog"
    aria-label="Launch video: One skill. Three harnesses."
    onclick={onDialogClick}
    oncancel={closeLaunchVideo}
  >
    <div class="dialog-inner">
      <div class="dialog-head">
        <span class="dialog-title">One skill. Three harnesses.</span>
        <button class="dialog-close" type="button" aria-label="Close video" onclick={closeLaunchVideo}>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="m5 5 10 10M15 5 5 15" />
          </svg>
        </button>
      </div>
      <div class="dialog-stage">
        <video
          bind:this={videoEl}
          src="/videos/one-skill-three-harnesses-v1.mp4"
          poster="/videos/one-skill-three-harnesses-v1.jpg"
          controls
          playsinline
          preload="metadata"
        >
          <track kind="captions" src="/compare/one-skill-three-harnesses.vtt" srclang="en" label="English" />
        </video>
      </div>
    </div>
  </dialog>
</section>

<style>
  .use-cases { background: var(--white); }
  .wrap { display: flex; flex-direction: column; gap: 56px; }
  .cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
  article { display: flex; flex-direction: column; gap: 16px; padding: 12px 12px 32px; border-radius: 32px; background: var(--surface); }
  .frame { position: relative; height: 280px; overflow: hidden; border-radius: 24px; background: var(--frame); }
  .shot-launch {
    position: absolute;
    left: 24px;
    top: 28px;
    width: 78%;
    padding: 0;
    border: 0;
    background: transparent;
    border-radius: 12px;
    text-align: left;
  }
  .shot-launch img { display: block; width: 100%; height: auto; border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 12px 32px rgb(43 42 65 / 0.18); }
  .play-badge {
    position: absolute;
    left: 50%;
    top: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--ink);
    color: var(--white);
    box-shadow: 0 8px 20px rgb(12 10 8 / 0.25);
    transform: translate(-50%, -50%);
    transition: transform 200ms var(--ease), opacity 200ms ease-out;
  }
  .shot-launch:hover .play-badge { transform: translate(-50%, -50%) scale(1.08); }
  .shot-changelog { position: absolute; left: 24px; top: 92px; height: 132px; width: auto; max-width: none; border-radius: 12px 0 0 12px; box-shadow: 0 12px 32px rgb(43 42 65 / 0.18); }
  .shot-pr { position: absolute; right: 24px; top: 32px; width: 84%; height: auto; border-radius: 12px; box-shadow: 0 12px 32px rgb(43 42 65 / 0.18); }
  .fragment { position: absolute; z-index: 3; height: auto; padding: 8px 12px; border-radius: 16px; font-size: 13px; line-height: 18px; box-shadow: 0 8px 24px rgb(43 42 65 / 0.12); }
  .top-left { left: 24px; top: 28px; }
  .bottom-left { left: 24px; bottom: 24px; }
  .bottom-right { right: 20px; bottom: 20px; }
  .text { display: flex; flex-direction: column; gap: 12px; padding: 8px 20px 0; }

  .video-dialog {
    width: min(1040px, calc(100vw - 32px));
    padding: 0;
    border: 0;
    border-radius: 28px;
    background: var(--ink);
    color: var(--white);
    box-shadow: 0 32px 96px rgb(12 10 8 / 0.45);
    overflow: hidden;
  }
  .video-dialog::backdrop {
    background: rgb(12 10 8 / 0.72);
    backdrop-filter: blur(8px);
  }
  .dialog-inner {
    display: flex;
    flex-direction: column;
  }
  .dialog-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 20px 16px 24px;
    border-bottom: 1px solid rgb(255 255 255 / 0.12);
  }
  .dialog-title {
    font: 600 18px/24px var(--display);
    letter-spacing: -0.015em;
  }
  .dialog-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.12);
    color: var(--white);
    transition: background-color 180ms;
  }
  .dialog-close:hover { background: rgb(255 255 255 / 0.24); }
  .dialog-stage {
    aspect-ratio: 16 / 9;
    background: var(--ink);
  }
  .dialog-stage video {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: var(--ink);
  }

  @media (max-width: 991px) { .cards { grid-template-columns: minmax(0, 560px); } }
  @media (max-width: 640px) { .wrap { gap: 40px; } .video-dialog { border-radius: 20px; } }
</style>
