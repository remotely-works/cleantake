export const bridge = String.raw`(() => {
  const send = (type, data) => parent.postMessage({ cleanVideo: true, type, ...data }, location.origin);
  const time = () => window.__player?.getTime?.() || 0;
  const active = (candidate, at = time()) => at >= candidate.start && at < candidate.start + candidate.duration;
  const query = (selector) => { try { return selector ? document.querySelector(selector) : null; } catch { return null; } };
  function visibleBox(node) {
    const rect = node.getBoundingClientRect();
    let left = Math.max(0, rect.left), top = Math.max(0, rect.top), right = Math.min(innerWidth, rect.right), bottom = Math.min(innerHeight, rect.bottom), opacity = 1;
    for (let current = node; current; current = current.parentElement) {
      const style = getComputedStyle(current);
      opacity *= Number(style.opacity);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" || opacity <= 0.01) return null;
      if (current !== node && (style.overflowX !== "visible" || style.overflowY !== "visible")) {
        const clip = current.getBoundingClientRect();
        left = Math.max(left, clip.left); top = Math.max(top, clip.top); right = Math.min(right, clip.right); bottom = Math.min(bottom, clip.bottom);
      }
    }
    return right > left && bottom > top && rect.width > 0 && rect.height > 0 ? rect : null;
  }
  function overlay(color, z, mark) {
    const node = document.createElement("div");
    node.setAttribute("aria-hidden", "true");
    node.dataset[mark] = "true";
    Object.assign(node.style, { position: "fixed", pointerEvents: "none", zIndex: z, border: "2px solid " + color, borderRadius: "4px", boxSizing: "border-box", display: "none" });
    return node;
  }
  function place(outline, rect) {
    if (!rect) { outline.style.display = "none"; return null; }
    Object.assign(outline.style, { display: "block", left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
    return { x: rect.x / innerWidth, y: rect.y / innerHeight, width: rect.width / innerWidth, height: rect.height / innerHeight };
  }
  const selectedOutline = overlay("#b7a3e3", "2147483646", "cleanVideoSelection");
  const hoverOutline = overlay("#b7a3e380", "2147483646", "cleanVideoHover");
  const reviewColors = { modified: "#e6b65b", added: "#75cfa5", removed: "#ec9292" };
  const hiddenStyle = document.createElement("style");
  hiddenStyle.dataset.cleanVideoLayerVisibility = "true";
  let candidates = [], nodes = new WeakMap(), enabled = true, selected = null, hover = null, lastBox = "", review = null;
  const muted = new Map();
  const box = (candidate) => { const node = candidate && candidate.tag !== "audio" && active(candidate) ? query(candidate.selector) : null; return node ? visibleBox(node) : null; };
  function find(target) {
    for (let node = target; node; node = node.parentElement) { const candidate = nodes.get(node); if (candidate && active(candidate)) return candidate; }
    return null;
  }
  function draw() {
    const bounds = place(selectedOutline, selected && box(selected));
    if (selected) { const signature = JSON.stringify(bounds); if (signature !== lastBox) { lastBox = signature; send("selection-geometry", { id: selected.id, box: bounds }); } }
    place(hoverOutline, hover && hover.id !== selected?.id ? box(hover) : null);
    if (review) { review.outline.style.borderColor = reviewColors[review.status] || reviewColors.modified; const node = active(review) && query(review.selector); place(review.outline, node ? visibleBox(node) : null); }
    for (const node of muted.keys()) node.muted = true;
    requestAnimationFrame(draw);
  }
  const handlers = {
    "inspect-view"(request) {
      const at = window.__player?.getTime?.() ?? request.time ?? 0;
      const elements = [];
      for (const candidate of request.candidates || []) {
        const node = active(candidate, at) ? query(candidate.selector) : null;
        if (!node) continue;
        const tag = String(candidate.tag).toLowerCase(), audio = tag === "audio";
        const rect = audio ? null : visibleBox(node);
        if (!audio && !rect) continue;
        elements.push({ id: candidate.id, tag, audio, text: audio ? "" : (node.textContent || "").replace(/\s+/g, " ").trim().slice(0, 1000),
          box: rect && { x: rect.x / innerWidth, y: rect.y / innerHeight, width: rect.width / innerWidth, height: rect.height / innerHeight } });
      }
      send("view-context", { requestId: request.requestId, revision: new URL(location.href).searchParams.get("v") || request.revision, time: at, elements });
    },
    "selection-context"(message) {
      candidates = message.candidates || [];
      enabled = message.enabled !== false;
      nodes = new WeakMap();
      for (const candidate of candidates) { const node = query(candidate.selector); if (node) nodes.set(node, candidate); }
      if (selected) selected = candidates.find((item) => item.id === selected.id) || null;
      if (!enabled) { hover = null; send("selection-hover", { id: null }); }
    },
    select(message) { selected = candidates.find((item) => item.selector === message.selector) || null; lastBox = ""; },
    "review-highlight"(message) {
      if (!message.selector) { review?.outline.remove(); review = null; return; }
      const outline = review?.outline || document.body.appendChild(overlay(reviewColors.modified, "2147483647", "cleanVideoReviewHighlight"));
      review = { outline, selector: message.selector, status: message.status, start: message.start, duration: message.duration };
    },
    "layer-visibility"(message) {
      const selectors = (message.selectors || []).filter((value) => typeof value === "string");
      const media = new Set();
      for (const selector of selectors) {
        try { for (const node of document.querySelectorAll(selector)) { if (node.matches("audio,video")) media.add(node); for (const child of node.querySelectorAll("audio,video")) media.add(child); } } catch {}
      }
      for (const [node, value] of muted) if (!media.has(node)) { node.muted = value; muted.delete(node); }
      for (const node of media) if (!muted.has(node)) muted.set(node, node.muted);
      hiddenStyle.textContent = selectors.map((selector) => selector + "," + selector + " *{visibility:hidden!important;pointer-events:none!important}").join("\n");
    },
  };
  addEventListener("message", (event) => {
    if (event.source !== parent || event.origin !== location.origin || !event.data?.cleanVideo) return;
    handlers[event.data.type]?.(event.data);
  });
  document.addEventListener("pointermove", (event) => {
    if (!enabled) return;
    const candidate = find(event.target);
    if (candidate?.id !== hover?.id) { hover = candidate; send("selection-hover", { id: hover?.id || null }); }
  }, true);
  document.addEventListener("pointerleave", () => { hover = null; send("selection-hover", { id: null }); });
  document.addEventListener("click", (event) => {
    event.preventDefault();
    if (!enabled) return;
    selected = find(event.target);
    lastBox = "";
    send("selection", { user: true, selection: selected ? { ...selected, time: time(), box: place(selectedOutline, box(selected)) } : null });
  }, true);
  function fit() {
    const root = document.querySelector("[data-composition-id]");
    if (!root) return;
    const width = Number(root.dataset.width) || 1920, height = Number(root.dataset.height) || 1080;
    root.style.transformOrigin = "top left";
    root.style.transform = "scale(" + Math.min(innerWidth / width, innerHeight / height) + ")";
    document.body.style.margin = "0";
    document.body.style.overflow = "hidden";
  }
  function mount() { document.head.append(hiddenStyle); document.body.append(hoverOutline, selectedOutline); draw(); }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount, { once: true }); else mount();
  addEventListener("resize", fit);
  addEventListener("load", () => {
    fit();
    for (const timeline of Object.values(window.__timelines || {})) if (timeline && typeof timeline.seek === "function") timeline.pause().seek(0, false);
    send("ready");
  });
})();`;

/** Inject the editor base URL and bridge script into compiled preview HTML. */
export function withBridge(html, base) {
  return html.replace(/<head([^>]*)>/i, `<head$1><base href="${base}">`).replace(/<\/body>/i, '<script src="/api/editor/bridge.js"></script></body>');
}
