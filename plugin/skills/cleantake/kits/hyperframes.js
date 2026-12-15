/**
 * Adapted from the HeyGen Hyperframes registry items named in motionComponents
 * at 12906e0bfba41b72d9aad83d6a98c0c8943e5682. Copyright 2026 HeyGen, Inc. Apache-2.0 (HYPERFRAMES-LICENSE).
 * Modified for Nanoframes: seek by elapsed seconds without GSAP, keep the product's typography and hold the final state.
 */
import { cameraToAnchor, cameraTransform, clamp01, easeOut, pointerArc, tapPulse } from './motion.js';

function landing(progress) {
  const split = 0.78, residual = 0.07;
  if (progress < split) {
    const x = progress / split;
    return (1 - residual) * (easeOut(x) + x) / 2;
  }
  const tail = (progress - split) / (1 - split);
  const slope = (1 - residual) / split * 0.5 * (1 - split);
  return 1 - residual + slope * tail + (3 * residual - 2 * slope) * tail ** 2 + (slope - 2 * residual) * tail ** 3;
}

function wordUnits(line) {
  const words = line.textContent.trim().split(/\s+/);
  const units = words.map(word => {
    const unit = line.ownerDocument.createElement('span');
    unit.style.display = 'inline-block';
    unit.textContent = word;
    return unit;
  });
  line.replaceChildren(...units.flatMap((unit, index) => index ? [' ', unit] : [unit]));
  return units;
}

function perWordRise(line, duration) {
  const units = wordUnits(line);
  const scale = Math.min(1, duration * 0.6 / 1.36);
  return seconds => units.forEach((unit, index) => {
    const start = index * 0.62 / Math.max(1, units.length - 1);
    const amount = landing(clamp01((seconds / scale - start) / 0.74));
    unit.style.opacity = amount;
    unit.style.transform = `translateY(${(1 - amount) * 0.8}em)`;
    unit.style.filter = amount >= 1 ? 'none' : `blur(${(1 - amount) * 0.14}em)`;
  });
}

function typedPrompt(line, duration) {
  let seed = 0x7f4a7c15;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const chars = Array.from(line.textContent);
  const rows = [];
  let at = 0.35;
  for (let i = 0; i < chars.length;) {
    if (/\s/.test(chars[i])) at += 0.1 + random() * 0.1;
    const count = 1 + Math.floor(random() * 3);
    at += count * (0.05 + random() * 0.04);
    i += count;
    rows.push({ at, end: i });
  }
  const scale = Math.min(1, duration * 0.65 / at);
  return seconds => {
    const end = rows.findLast(row => row.at * scale <= seconds)?.end ?? 0;
    line.textContent = chars.slice(0, end).join('') + (end < chars.length ? '▏' : '');
  };
}

function beforeAfterWipe(box, duration) {
  const [before, after] = box.children;
  if (box.children.length !== 2) throw new Error('A before-after-wipe needs exactly two pictures.');
  if (box.ownerDocument.defaultView.getComputedStyle(box).position === 'static') box.style.position = 'relative';
  box.style.overflow = 'hidden';
  for (const layer of [before, after]) Object.assign(layer.style, { position: 'absolute', inset: '0' });
  const divider = box.ownerDocument.createElement('span');
  divider.style.cssText = 'position:absolute;inset:0 auto 0 0;width:4px;background:var(--ink,currentColor);box-shadow:0 0 0 1px #fff8';
  box.append(divider);
  const scale = Math.min(1, duration * 0.65 / 1.3);
  return seconds => {
    const progress = clamp01((seconds / scale - 0.25) / 1.05);
    const split = 50 * (1 - Math.cos(progress * Math.PI));
    after.style.clipPath = `inset(0 ${100 - split}% 0 0)`;
    before.style.clipPath = `inset(0 0 0 ${split}%)`;
    divider.style.left = `${split}%`;
    divider.style.opacity = clamp01(Math.min(progress, 1 - progress) * 6);
  };
}

function focusBlurResolve(line, duration) {
  const units = wordUnits(line);
  return seconds => units.forEach((unit, index) => {
    const delay = 0.45 * index / Math.max(1, units.length - 1);
    const amount = easeOut((seconds / Math.min(1.1, duration * 0.6) - delay) / 0.55);
    unit.style.opacity = amount;
    unit.style.filter = `blur(${16 * (1 - amount)}px)`;
    unit.style.transform = `scale(${1.08 - amount * 0.08})`;
  });
}

function countUp(element, duration) {
  const original = element.textContent.trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(original) || !Number.isFinite(Number(original))) throw new Error('count-up needs a plain number.');
  const precision = original.split('.')[1]?.length ?? 0;
  const scale = Math.min(1, duration * 0.75 / 2.05);
  element.style.fontVariantNumeric = 'tabular-nums';
  element.style.display = 'inline-block';
  return seconds => {
    const time = seconds / scale;
    element.textContent = time >= 1.72 ? original : (Number(original) * easeOut(time / 1.72)).toFixed(Math.min(100, precision));
    const pulse = Math.sin(Math.PI * clamp01((time - 1.72) / 0.33));
    element.style.transform = `scale(${1 + pulse * 0.07})`;
  };
}

function pushIn(element, duration) {
  return seconds => {
    const progress = clamp01(seconds / duration);
    element.style.transform = `scale(${1 + 0.08 * (1 - Math.cos(progress * Math.PI)) / 2})`;
  };
}

function targetPoint(element) {
  const point = (element.dataset.point ?? '0.5 0.5').trim().split(/\s+/).map(Number);
  if (point.length !== 2 || !point.every(n => n >= 0 && n <= 1)) throw new Error('Use data-point="x y" with fractions from 0 to 1.');
  return point;
}

function focusZoom(element, duration) {
  const [x, y] = targetPoint(element);
  const end = Math.min(2, duration * 0.7);
  element.style.transformOrigin = 'center';
  return seconds => {
    const zoom = cameraToAnchor({ x, y, w: 0, h: 0 }, 1.5, [element.clientWidth, element.clientHeight]);
    element.style.transform = cameraTransform(seconds, [{ at: end * 0.45 }, { at: end, ...zoom }]);
  };
}

function agentCursor(element, duration) {
  const [x, y] = targetPoint(element);
  const doc = element.ownerDocument;
  if (doc.defaultView.getComputedStyle(element).position === 'static') element.style.position = 'relative';
  const cursor = doc.createElement('span'), ring = doc.createElement('span');
  cursor.style.cssText = 'position:absolute;z-index:2;pointer-events:none;width:4%;aspect-ratio:1;filter:drop-shadow(0 1px 3px #0005)';
  cursor.innerHTML = '<svg viewBox="0 0 64 64"><path d="M3 3L52 33L31 36L22 56Z" stroke="white" stroke-width="3" stroke-linejoin="round" fill="#151515"/></svg>';
  ring.style.cssText = 'position:absolute;z-index:1;pointer-events:none;width:7%;aspect-ratio:1;border:3px solid currentColor;border-radius:50%';
  ring.style.left = `${x * 100}%`;
  ring.style.top = `${y * 100}%`;
  element.append(ring, cursor);
  const click = Math.min(1.35, duration * 0.55);
  return seconds => {
    const point = pointerArc(seconds, [85, 85], [100 * x, 100 * y], 0, click, -10);
    cursor.style.left = `${point.x}%`;
    cursor.style.top = `${point.y}%`;
    cursor.style.opacity = clamp01(seconds / 0.18) * clamp01((click + 0.6 - seconds) / 0.24);
    const pulse = tapPulse(seconds, click, Math.min(0.48, duration * 0.35));
    ring.style.opacity = pulse.opacity;
    ring.style.transform = `translate(-50%,-50%) scale(${pulse.scale})`;
  };
}

export const motionComponents = {
  'per-word-rise': { mount: perWordRise, usage: 'Plain text line. Words rise in sequence and hold.' },
  'typed-prompt': { mount: typedPrompt, usage: 'Plain text span. Type a short prompt in place.' },
  'before-after-wipe': { mount: beforeAfterWipe, usage: 'Sized container with exactly two aligned children, old then new.' },
  'agent-cursor': { mount: agentCursor, usage: 'Sized UI container. Set data-point="0.7 0.4" to click at 70% across and 40% down. Animate the result separately.' },
  'ui-focus-zoom': { mount: focusZoom, usage: 'Zoom a full-size layer inside a clipped frame. Set data-point="0.7 0.4" for the focus point as x y fractions.' },
  'push-in': { mount: pushIn, usage: 'Centered block inside a clipped frame. Slow 8% camera push.' },
  'count-up': { mount: countUp, usage: 'Plain numeric text only. Put units outside the element. Count from zero to a verified value.' },
  'focus-blur-resolve': { mount: focusBlurResolve, usage: 'Plain text line. Words resolve from soft focus and hold.' },
};

/** Mount once on a scene or shadow root. Seek its marked descendants in either direction, in seconds since the cut. */
export function mountMotion(root, duration) {
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Supply a positive scene duration in seconds.');
  const tracks = [];
  for (const element of root.querySelectorAll('[data-nf]')) {
    const name = element.dataset.nf;
    if (!Object.hasOwn(motionComponents, name)) throw new Error(`Unknown Nanoframes motion: ${name}`);
    tracks.push(motionComponents[name].mount(element, duration));
  }
  return seconds => tracks.forEach(seek => seek(seconds));
}
