/**
 * Adapted from the HeyGen Hyperframes registry items named in motionComponents
 * at 12906e0bfba41b72d9aad83d6a98c0c8943e5682. Copyright 2026 HeyGen, Inc. Apache-2.0 (HYPERFRAMES-LICENSE).
 * Adapted to the Nanoframes frame clock, motion helpers and the scene's own typography.
 */
import { cameraToAnchor, cameraTransform, clamp01, easeInOut, easeOut, pointerArc, tapPulse } from './motion.js';

function wordUnits(line) {
  const units = [];
  const parts = line.textContent.split(/(\s+)/).map(word => {
    if (!word.trim()) return word;
    const unit = line.ownerDocument.createElement('span');
    unit.style.display = 'inline-block';
    unit.textContent = word;
    units.push(unit);
    return unit;
  });
  line.replaceChildren(...parts);
  return units;
}

function perWordRise(line, duration) {
  const units = wordUnits(line);
  const scale = Math.min(1, duration * 0.6 / 1.36);
  return seconds => units.forEach((unit, index) => {
    const start = index * 0.62 / Math.max(1, units.length - 1);
    const amount = easeOut((seconds / scale - start) / 0.74);
    unit.style.opacity = amount;
    unit.style.transform = `translateY(${(1 - amount) * 0.8}em)`;
    unit.style.filter = amount >= 1 ? 'none' : `blur(${(1 - amount) * 0.14}em)`;
  });
}

function typedPrompt(line, duration) {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const chars = Array.from(segmenter.segment(line.textContent), part => part.segment);
  const typing = Math.min(duration * 0.65, 0.25 + chars.length * 0.065);
  return seconds => {
    const end = Math.floor(chars.length * clamp01(seconds / typing));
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
    const split = 100 * easeInOut(progress);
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
    element.style.scale = String(1 + pulse * 0.07);
  };
}

function pushIn(element, duration) {
  return seconds => {
    element.style.scale = String(1 + 0.08 * easeInOut(seconds / duration));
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
  const release = Math.min(0.6, duration - click);
  return seconds => {
    const point = pointerArc(seconds, [85, 85], [100 * x, 100 * y], 0, click, -10);
    cursor.style.left = `${point.x}%`;
    cursor.style.top = `${point.y}%`;
    cursor.style.opacity = clamp01(seconds / Math.min(0.18, click)) * clamp01((click + release - seconds) / (release * 0.4));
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

/**
 * Mount once after the scene DOM exists. Assign the result to window.draw or pass it a shot-local frame.
 * Each [data-nf] runs on [data-nf-start, data-nf-end), in frames. Hold the endpoints outside that range.
 * A one-frame shot shows the completed state, so it can also serve as a poster.
 */
export function mountComponents(root, { fps, frames }) {
  if (!Number.isFinite(fps) || fps <= 0 || !Number.isSafeInteger(frames) || frames < 1) {
    throw new RangeError('Supply positive fps and a positive integer frame count.');
  }
  const tracks = Array.from(root.querySelectorAll('[data-nf]'), element => {
    const { nf: name, nfStart, nfEnd } = element.dataset;
    if (!Object.hasOwn(motionComponents, name)) throw new Error(`Unknown Nanoframes motion: ${name}`);
    const start = Number(nfStart ?? 0), end = Number(nfEnd ?? frames);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > frames) {
      throw new RangeError(`${name}: use frame bounds 0 <= start < end <= ${frames}.`);
    }
    const duration = Math.max(1, end - start - 1) / fps;
    const seek = motionComponents[name].mount(element, duration);
    return frame => seek(frame >= end - 1 ? duration : Math.max(0, frame - start) / fps);
  });
  return frame => tracks.forEach(draw => draw(frame));
}
