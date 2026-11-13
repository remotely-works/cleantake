<script lang="ts">
  import { onMount } from 'svelte';

  type Grain = {
    fromX: number; fromY: number; toX: number; toY: number;
    lane: number; seed: number; size: number; accent: boolean;
  };

  const duration = 4.8;
  let canvas: HTMLCanvasElement;
  let ready = $state(false);
  let running = $state(false);
  let reducedMotion = $state(false);
  let phase = $state<'chaos' | 'forming' | 'ordered'>('chaos');
  let play: (() => void) | undefined;

  onMount(() => {
    const context = canvas.getContext('2d');
    if (!context) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let grains: Grain[] = [];
    let width = 0;
    let height = 0;
    let elapsed = 0;
    let previousTime = 0;
    let lastPaint = 0;
    let frame = 0;
    let visible = false;
    let disposed = false;
    let fontsReady = false;

    function buildGrains() {
      const mask = document.createElement('canvas');
      mask.width = Math.ceil(width);
      mask.height = Math.ceil(height);
      const ink = mask.getContext('2d', { willReadFrequently: true });
      if (!ink) return;

      const fontSize = Math.min(88, width * 0.16);
      ink.font = `600 ${fontSize}px "DM Sans", Arial, sans-serif`;
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      ink.fillText('cleantake', width * 0.53, height * 0.45);
      const wordLeft = width * 0.53 - ink.measureText('cleantake').width / 2;
      const markHeight = fontSize * 0.49;
      ink.save();
      ink.translate(wordLeft - fontSize * 0.4, height * 0.45 - markHeight / 2);
      ink.transform(1, 0, -0.27, 1, 0, 0);
      ink.fillRect(0, 0, fontSize * 0.1, markHeight);
      ink.fillRect(fontSize * 0.18, 0, fontSize * 0.1, markHeight);
      ink.restore();

      const pixels = ink.getImageData(0, 0, mask.width, mask.height).data;
      const targets: [number, number][] = [];
      const gap = width < 420 ? 2 : 2.4;
      for (let y = 0; y < height; y += gap) {
        for (let x = 0; x < width; x += gap) {
          if (pixels[(Math.floor(y) * mask.width + Math.floor(x)) * 4 + 3] > 100) targets.push([x, y]);
        }
      }

      let seed = 81;
      const random = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = targets.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [targets[i], targets[j]] = [targets[j], targets[i]];
      }
      const count = Math.min(width < 420 ? 800 : 1400, targets.length);
      grains = targets.slice(0, count).map(([x, y], index) => {
        const lane = index % 3;
        const centerX = width * [0.22, 0.5, 0.78][lane];
        const centerY = height * [0.4, 0.55, 0.38][lane];
        let localX = (random() - 0.5) * width * 0.28;
        let localY = (random() - 0.5) * height * 0.46;
        if (random() > 0.3) {
          if (random() > 0.5) localX = Math.sign(localX) * width * 0.14;
          else localY = Math.sign(localY) * height * 0.23;
        }
        const angle = [-0.19, 0.12, -0.09][lane];
        return {
          fromX: centerX + localX * Math.cos(angle) - localY * Math.sin(angle),
          fromY: centerY + localX * Math.sin(angle) + localY * Math.cos(angle),
          toX: x + (random() - 0.5) * 0.8,
          toY: y + (random() - 0.5) * 0.8,
          lane, seed: random(), size: 0.65 + random() * 0.6, accent: random() < 0.09
        };
      });
    }

    function draw(seconds: number) {
      if (!context) return;
      context.clearRect(0, 0, width, height);
      for (const accent of [false, true]) {
        context.fillStyle = accent ? '#e4f222' : '#0c0a08';
        context.globalAlpha = accent ? 0.9 : 0.48;
        context.beginPath();
        for (const grain of grains) {
          if (grain.accent !== accent) continue;
          const progress = Math.max(0, Math.min(1, (seconds - 0.45 - grain.toX / width * 0.18) / 3.7));
          const gather = progress ** 3 * (progress * (progress * 6 - 15) + 10);
          const loose = 1 - gather;
          const tide = seconds * 1.6 + grain.fromX / width * 4.8;
          const windX = Math.sin(tide) * width * 0.055;
          const windY = Math.cos(tide + grain.lane * 0.32) * height * 0.11;
          const flutter = Math.sin(grain.seed * 30 + seconds * 2) * 3;
          const sweep = Math.sin(gather * Math.PI);
          const x = grain.fromX * loose + grain.toX * gather + (windX + flutter) * loose;
          const y = grain.fromY * loose + grain.toY * gather + windY * loose - sweep * height * 0.12;
          context.moveTo(x + grain.size, y);
          context.arc(x, y, grain.size, 0, Math.PI * 2);
        }
        context.fill();
      }

      context.font = '11px "DM Sans", Arial, sans-serif';
      context.textAlign = 'center';
      context.fillStyle = '#6b6a64';
      const labelOpacity = Math.max(0, 1 - seconds / 1.8);
      context.globalAlpha = labelOpacity;
      for (const [index, label] of ['footage', 'b-roll', 'takes'].entries()) {
        context.fillText(label, width * [0.18, 0.5, 0.82][index], height * [0.15, 0.9, 0.14][index]);
      }
      context.globalAlpha = Math.max(0, Math.min(1, (seconds - 3.3) / 1.1));
      context.fillText('One clear video.', width * 0.51, height * 0.74);
      context.globalAlpha = 1;
    }

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    }

    function tick(now: number) {
      frame = 0;
      if (disposed || !visible || document.hidden || !running || reducedMotion) return;
      elapsed = Math.min(duration, elapsed + (now - previousTime) / 1000);
      previousTime = now;
      if (now - lastPaint >= 1000 / 30 || elapsed >= duration) {
        draw(elapsed);
        lastPaint = now;
      }
      if (elapsed > 0.6 && phase === 'chaos') phase = 'forming';
      if (elapsed >= duration) {
        running = false;
        phase = 'ordered';
        return;
      }
      frame = requestAnimationFrame(tick);
    }

    function resume() {
      if (!ready || !visible || document.hidden || !running || reducedMotion || frame) return;
      previousTime = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      if (Math.abs(width - bounds.width) < 1 && Math.abs(height - bounds.height) < 1) return;
      width = bounds.width;
      height = bounds.height;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context?.setTransform(scale, 0, 0, scale, 0, 0);
      buildGrains();
      draw(reducedMotion ? duration : elapsed);
    }

    function setMotion() {
      reducedMotion = motion.matches;
      if (reducedMotion) {
        stop();
        elapsed = duration;
        running = false;
        phase = 'ordered';
        if (ready) draw(duration);
      }
    }

    play = () => {
      if (!ready || reducedMotion) return;
      stop();
      elapsed = 0;
      phase = 'chaos';
      running = true;
      draw(0);
      resume();
    };

    function visibilityChanged() {
      if (document.hidden) stop();
      else resume();
    }

    const sizeObserver = new ResizeObserver(() => { if (fontsReady) resize(); });
    const viewportObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) resume();
      else stop();
    });
    sizeObserver.observe(canvas);
    viewportObserver.observe(canvas);
    motion.addEventListener('change', setMotion);
    document.addEventListener('visibilitychange', visibilityChanged);
    setMotion();

    document.fonts.ready.then(() => {
      if (disposed) return;
      fontsReady = true;
      resize();
      ready = true;
      if (reducedMotion) draw(duration);
      else play?.();
    });

    return () => {
      disposed = true;
      stop();
      sizeObserver.disconnect();
      viewportObserver.disconnect();
      motion.removeEventListener('change', setMotion);
      document.removeEventListener('visibilitychange', visibilityChanged);
      play = undefined;
    };
  });
</script>

<div class="sand-scene" data-phase={phase} data-running={running} data-ready={ready} data-reduced-motion={reducedMotion}>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
  {#if !ready}<span class="fallback" aria-hidden="true">cleantake</span>{/if}
  {#if ready && !reducedMotion}
    <button onclick={() => play?.()} aria-label="Replay the footage-to-video particle animation">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 7a6 6 0 1 1 0 6M4 3v4h4" /></svg>
      Replay
    </button>
  {/if}
</div>

<style>
  .sand-scene { position: absolute; z-index: 0; top: 140px; right: -20px; width: 42%; height: 220px; pointer-events: none; }
  canvas { display: block; width: 100%; height: 100%; }
  .fallback { position: absolute; inset: 0; display: grid; place-items: center; color: var(--muted); font-size: 38px; font-weight: 600; opacity: 0.35; }
  button { position: absolute; right: 0; bottom: 0; display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 8px 10px; border: 0; border-radius: 6px; background: transparent; color: var(--muted); font-size: 11px; pointer-events: auto; }
  button:hover { background: var(--surface); color: var(--ink); }
  svg { width: 15px; height: 15px; }
  @media (max-width: 1199px) {
    .sand-scene { position: relative; top: auto; right: auto; width: 100%; height: 180px; margin: -20px 0 20px; }
  }
  @media (max-width: 620px) { .sand-scene { height: 150px; margin-top: -15px; } }
</style>
