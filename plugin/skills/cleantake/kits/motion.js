export const clamp01 = v => Math.max(0, Math.min(1, v));
export const easeOut = t => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInOut = t => {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};

/** Seekable closed-form damped spring (0 at t<=0, settles smoothly to 1). */
export function spring(t, { stiffness = 180, damping = 20, mass = 1 } = {}) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
  }
  if (Math.abs(zeta - 1) < 1e-4) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  const s = Math.sqrt(zeta * zeta - 1), r1 = -w0 * (zeta - s), r2 = -w0 * (zeta + s);
  return 1 + (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r1 - r2);
}

/** Interpolate CSS camera transform across sorted keyframes: [{ at, x, y, scale }]. x/y are pixel offsets before scaling. */
export function cameraTransform(t, keyframes) {
  if (!keyframes?.length) return 'scale(1) translate(0px, 0px)';
  if (t <= keyframes[0].at) {
    const k = keyframes[0];
    return `scale(${(k.scale ?? 1).toFixed(4)}) translate(${(k.x ?? 0).toFixed(2)}px, ${(k.y ?? 0).toFixed(2)}px)`;
  }
  const last = keyframes.at(-1);
  if (t >= last.at) {
    return `scale(${(last.scale ?? 1).toFixed(4)}) translate(${(last.x ?? 0).toFixed(2)}px, ${(last.y ?? 0).toFixed(2)}px)`;
  }
  let i = 0;
  while (i < keyframes.length - 2 && t >= keyframes[i + 1].at) i++;
  const a = keyframes[i], b = keyframes[i + 1];
  const u = easeInOut((t - a.at) / Math.max(1e-6, b.at - a.at));
  const lerp = (p, q) => p + (q - p) * u;
  return `scale(${lerp(a.scale ?? 1, b.scale ?? 1).toFixed(4)}) translate(${lerp(a.x ?? 0, b.x ?? 0).toFixed(2)}px, ${lerp(a.y ?? 0, b.y ?? 0).toFixed(2)}px)`;
}

/** Curved quadratic-Bezier pointer/finger travel from [x0,y0] to [x1,y1] over [start, start+dur]. */
export function pointerArc(t, from, to, start, dur, arcY = -48) {
  const u = easeInOut((t - start) / Math.max(1e-6, dur));
  const mx = (from[0] + to[0]) / 2, my = (from[1] + to[1]) / 2 + arcY;
  const inv = 1 - u;
  return {
    x: inv * inv * from[0] + 2 * inv * u * mx + u * u * to[0],
    y: inv * inv * from[1] + 2 * inv * u * my + u * u * to[1],
    visible: t >= start && t <= start + dur + 0.6,
  };
}

/** Tactile touch/click ripple state at time `at` lasting `dur` seconds. */
export function tapPulse(t, at, dur = 0.48) {
  const dt = t - at;
  if (dt < 0 || dt > dur) return { opacity: 0, scale: 0.4 };
  const u = dt / dur;
  return { opacity: u < 0.22 ? u / 0.22 : 1 - (u - 0.22) / 0.78, scale: 0.5 + easeOut(u) * 0.95 };
}

/** Crisp Apple-keynote vertical mask reveal styles for kinetic typography. */
export function maskReveal(t, start, dur = 0.45, liftPx = 22) {
  const u = easeOut((t - start) / Math.max(1e-6, dur));
  return {
    opacity: clamp01(u * 1.4),
    transform: `translateY(${((1 - u) * liftPx).toFixed(2)}px)`,
    clipPath: `inset(0 0 ${((1 - u) * 100).toFixed(1)}% 0)`,
  };
}

/**
 * Position an overlay element inside a screen container using a normalized measured anchor
 * (`{ x, y, w, h, radius? }` where x,y,w,h are in 0..1 relative to the captured screen).
 * Keeps highlight borders locked to exact UI edges regardless of container scale or render resolution.
 */
export function applyAnchorBox(el, anchor, { pad = 0, radiusScale = 1 } = {}) {
  if (!el || !anchor) return;
  const pct = n => `${(Number(n) * 100).toFixed(4)}%`;
  el.style.left = pad ? `calc(${pct(anchor.x)} - ${pad}px)` : pct(anchor.x);
  el.style.top = pad ? `calc(${pct(anchor.y)} - ${pad}px)` : pct(anchor.y);
  el.style.width = pad ? `calc(${pct(anchor.w)} + ${pad * 2}px)` : pct(anchor.w);
  el.style.height = pad ? `calc(${pct(anchor.h)} + ${pad * 2}px)` : pct(anchor.h);
  if (anchor.radius !== undefined && anchor.radius !== null) {
    const r = Math.max(0, Number(anchor.radius) * radiusScale + pad);
    el.style.borderRadius = `${r.toFixed(1)}px`;
  }
}

/**
 * Compute pixel [x, y] coordinates inside a screen container (element or `{ width, height }`)
 * from a normalized measured anchor (`{ x, y, w, h }`). Defaults to the anchor's center.
 */
export function anchorPoint(anchor, container, rx = 0.5, ry = 0.5) {
  if (!anchor || !container) return [0, 0];
  const width = container.clientWidth ?? container.width ?? 0;
  const height = container.clientHeight ?? container.height ?? 0;
  return [
    (anchor.x + anchor.w * rx) * width,
    (anchor.y + anchor.h * ry) * height,
  ];
}

/**
 * Compute a safe `cameraTransform` keyframe `{ scale, x, y }` centered on a measured anchor
 * inside a screen container, clamped so the scaled frame never reveals empty margins outside the stage.
 */
export function cameraToAnchor(anchor, scale, stageSize, frameBox) {
  const [sw, sh] = stageSize;
  const fx = frameBox?.left ?? 0, fy = frameBox?.top ?? 0;
  const fw = frameBox?.width ?? sw, fh = frameBox?.height ?? sh;
  const ax = fx + (anchor.x + anchor.w / 2) * fw;
  const ay = fy + (anchor.y + anchor.h / 2) * fh;
  const rawX = sw / 2 - ax;
  const rawY = sh / 2 - ay;
  const maxX = Math.max(0, (sw * (scale - 1)) / (2 * scale));
  const maxY = Math.max(0, (sh * (scale - 1)) / (2 * scale));
  return {
    scale,
    x: Math.max(-maxX, Math.min(maxX, rawX)),
    y: Math.max(-maxY, Math.min(maxY, rawY)),
  };
}
