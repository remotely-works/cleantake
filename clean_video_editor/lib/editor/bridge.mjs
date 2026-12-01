export const bridge = String.raw`(() => {
  const send = (type, data) => parent.postMessage({ cleanVideo: true, type, ...data }, location.origin);
  const time = () => window.__player?.getTime?.() || 0;
  const active = (candidate, at = time()) => at >= candidate.start && at < candidate.start + candidate.duration;

  function queryTarget(selector) {
    if (!selector) return null;
    try {
      const match = /^scene:([^\s]+)\s+(.+)$/.exec(selector);
      if (match) {
        const [, sceneId, inner] = match;
        const host = document.querySelector('[data-composition-id="' + sceneId + '"]');
        const iframe = host?.querySelector("iframe");
        const doc = iframe?.contentDocument;
        const node = doc ? doc.querySelector(inner) : null;
        return node ? { node, iframe } : null;
      }
      const node = document.querySelector(selector);
      return node ? { node, iframe: null } : null;
    } catch {
      return null;
    }
  }

  function visibleBox(target) {
    if (!target?.node) return null;
    const { node, iframe } = target;
    const win = iframe ? iframe.contentWindow : window;
    const rect = node.getBoundingClientRect();
    let offsetLeft = 0, offsetTop = 0, scaleX = 1, scaleY = 1;
    if (iframe) {
      const hostRect = iframe.getBoundingClientRect();
      if (hostRect.width <= 0 || hostRect.height <= 0) return null;
      offsetLeft = hostRect.left;
      offsetTop = hostRect.top;
      scaleX = hostRect.width / (iframe.clientWidth || hostRect.width);
      scaleY = hostRect.height / (iframe.clientHeight || hostRect.height);
    }
    let opacity = 1;
    for (let current = node; current && current.nodeType === 1; current = current.parentElement) {
      const style = win.getComputedStyle(current);
      opacity *= Number(style.opacity);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" || opacity <= 0.01) return null;
    }
    const left = offsetLeft + rect.left * scaleX;
    const top = offsetTop + rect.top * scaleY;
    const width = rect.width * scaleX;
    const height = rect.height * scaleY;
    if (width <= 0 || height <= 0) return null;
    const clippedLeft = Math.max(0, left);
    const clippedTop = Math.max(0, top);
    const clippedRight = Math.min(innerWidth, left + width);
    const clippedBottom = Math.min(innerHeight, top + height);
    return clippedRight > clippedLeft && clippedBottom > clippedTop
      ? { x: left, y: top, left, top, width, height }
      : null;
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
  let candidates = [], enabled = true, selected = null, hover = null, lastBox = "", review = null;

  const box = (candidate) => {
    if (!candidate || candidate.tag === "audio" || !active(candidate)) return null;
    return visibleBox(queryTarget(candidate.selector));
  };

  function findAtPoint(clientX, clientY) {
    let best = null, bestArea = Infinity;
    for (const candidate of candidates) {
      if (!active(candidate) || candidate.tag === "audio") continue;
      const rect = box(candidate);
      if (!rect) continue;
      if (clientX >= rect.left && clientX <= rect.left + rect.width && clientY >= rect.top && clientY <= rect.top + rect.height) {
        const area = rect.width * rect.height;
        if (area < bestArea) { best = candidate; bestArea = area; }
      }
    }
    return best;
  }

  function draw() {
    const bounds = place(selectedOutline, selected && box(selected));
    if (selected) {
      const signature = JSON.stringify(bounds);
      if (signature !== lastBox) { lastBox = signature; send("selection-geometry", { id: selected.id, box: bounds }); }
    }
    place(hoverOutline, hover && hover.id !== selected?.id ? box(hover) : null);
    if (review) {
      review.outline.style.borderColor = reviewColors[review.status] || reviewColors.modified;
      const target = active(review) && queryTarget(review.selector);
      place(review.outline, target ? visibleBox(target) : null);
    }
    requestAnimationFrame(draw);
  }

  const handlers = {
    "inspect-view"(request) {
      const at = window.__player?.getTime?.() ?? request.time ?? 0;
      const elements = [];
      for (const candidate of request.candidates || []) {
        if (!active(candidate, at)) continue;
        const tag = String(candidate.tag).toLowerCase();
        const audio = tag === "audio";
        if (audio) {
          elements.push({ id: candidate.id, tag, audio: true, text: "", box: null });
          continue;
        }
        const target = queryTarget(candidate.selector);
        const rect = target ? visibleBox(target) : null;
        if (!rect) continue;
        elements.push({
          id: candidate.id, tag, audio: false,
          text: (target.node.textContent || "").replace(/\s+/g, " ").trim().slice(0, 1000),
          box: { x: rect.x / innerWidth, y: rect.y / innerHeight, width: rect.width / innerWidth, height: rect.height / innerHeight },
        });
      }
      send("view-context", { requestId: request.requestId, revision: new URL(location.href).searchParams.get("v") || request.revision, time: at, elements });
    },
    "selection-context"(message) {
      candidates = message.candidates || [];
      enabled = message.enabled !== false;
      if (selected) selected = candidates.find((item) => item.id === selected.id) || null;
      if (!enabled) { hover = null; send("selection-hover", { id: null }); }
    },
    select(message) {
      selected = candidates.find((item) => item.selector === message.selector) || null;
      lastBox = "";
    },
    "review-highlight"(message) {
      if (!message.selector) { review?.outline.remove(); review = null; return; }
      const outline = review?.outline || document.body.appendChild(overlay(reviewColors.modified, "2147483647", "cleanVideoReviewHighlight"));
      review = { outline, selector: message.selector, status: message.status, start: message.start, duration: message.duration };
    },
    "layer-visibility"(message) {
      const selectors = (message.selectors || []).filter((value) => typeof value === "string");
      const topRules = [];
      const sceneRules = new Map();
      const hiddenAudio = new Set();
      for (const selector of selectors) {
        const audioMatch = /^\[data-audio-index="(\d+)"\]$/.exec(selector);
        if (audioMatch) { hiddenAudio.add(Number(audioMatch[1])); continue; }
        const sceneMatch = /^scene:([^\s]+)\s+(.+)$/.exec(selector);
        if (sceneMatch) {
          const [, sceneId, inner] = sceneMatch;
          if (!sceneRules.has(sceneId)) sceneRules.set(sceneId, []);
          sceneRules.get(sceneId).push(inner + "," + inner + " *{visibility:hidden!important;pointer-events:none!important}");
        } else {
          topRules.push(selector + "," + selector + " *{visibility:hidden!important;pointer-events:none!important}");
        }
      }
      hiddenStyle.textContent = topRules.join("\n");
      for (const host of document.querySelectorAll("[data-composition-id]")) {
        const sceneId = host.getAttribute("data-composition-id");
        const doc = host.querySelector("iframe")?.contentDocument;
        if (!doc) continue;
        let style = doc.querySelector("style[data-clean-video-layer-visibility]");
        if (!style) {
          style = doc.createElement("style");
          style.dataset.cleanVideoLayerVisibility = "true";
          doc.head.append(style);
        }
        style.textContent = (sceneRules.get(sceneId) || []).join("\n");
      }
      window.__player?.setHiddenAudio?.(hiddenAudio);
    },
  };

  addEventListener("message", (event) => {
    if (event.source !== parent || event.origin !== location.origin || !event.data?.cleanVideo) return;
    handlers[event.data.type]?.(event.data);
  });

  function bindPointer(doc, offsetFor) {
    doc.addEventListener("pointermove", (event) => {
      if (!enabled) return;
      const pt = offsetFor(event);
      const candidate = findAtPoint(pt.x, pt.y);
      if (candidate?.id !== hover?.id) { hover = candidate; send("selection-hover", { id: hover?.id || null }); }
    }, true);
    doc.addEventListener("click", (event) => {
      event.preventDefault();
      if (!enabled) return;
      const pt = offsetFor(event);
      selected = findAtPoint(pt.x, pt.y);
      lastBox = "";
      send("selection", { user: true, selection: selected ? { ...selected, time: time(), box: place(selectedOutline, box(selected)) } : null });
    }, true);
  }

  bindPointer(document, (e) => ({ x: e.clientX, y: e.clientY }));
  document.addEventListener("pointerleave", () => { hover = null; send("selection-hover", { id: null }); });

  window.__cleanVideoBindIframe = (iframe) => {
    const doc = iframe?.contentDocument;
    if (!doc || doc.__cleanVideoBound) return;
    doc.__cleanVideoBound = true;
    bindPointer(doc, (e) => {
      const r = iframe.getBoundingClientRect();
      const sx = r.width / (iframe.clientWidth || r.width || 1);
      const sy = r.height / (iframe.clientHeight || r.height || 1);
      return { x: r.left + e.clientX * sx, y: r.top + e.clientY * sy };
    });
  };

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
    const wait = window.__playerReady || Promise.resolve();
    wait.then(() => { fit(); send("ready"); });
  });
})();`;

/** Rewrite the base href for checkpoint previews (the Nanoframes preview HTML already includes bridge.js). */
export function withBridge(html, base) {
  if (html.includes('data-clean-video-base')) {
    return html.replace(/const PROJECT_BASE = [^;]+;/, `const PROJECT_BASE = ${JSON.stringify(base)};`);
  }
  return html
    .replace(/<head([^>]*)>/i, `<head$1><base href="${base}">`)
    .replace(/<\/body>/i, '<script src="/api/editor/bridge.js"></script></body>');
}
