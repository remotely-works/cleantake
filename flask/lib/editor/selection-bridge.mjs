export const selectionBridge = String.raw`(() => {
  let candidates = [], nodes = new WeakMap(), selected = null, hover = null, lastBox = "", enabled = true;
  const selectedOutline = document.createElement("div");
  const hoverOutline = document.createElement("div");
  for (const [outline, color] of [[selectedOutline, "#b7a3e3"], [hoverOutline, "#b7a3e380"]]) {
    outline.setAttribute("aria-hidden", "true");
    Object.assign(outline.style, { position: "fixed", pointerEvents: "none", zIndex: "2147483646", border: "2px solid " + color, borderRadius: "4px", boxSizing: "border-box", display: "none" });
  }
  selectedOutline.dataset.flaskSelection = "true";
  hoverOutline.dataset.flaskHover = "true";
  const send = (type, data) => parent.postMessage({ flask: true, type, ...data }, location.origin);
  const time = () => window.__player?.getTime?.() || 0;
  function find(target) {
    for (let node = target; node; node = node.parentElement) {
      const candidate = nodes.get(node);
      if (candidate && time() >= candidate.start && time() < candidate.start + candidate.duration) return candidate;
    }
    return null;
  }
  function box(candidate, outline) {
    let node;
    try { node = candidate && document.querySelector(candidate.selector); } catch {}
    let visible = Boolean(node && candidate.tag !== "audio" && time() >= candidate.start && time() < candidate.start + candidate.duration);
    for (let parent = node; parent && visible; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < .01) visible = false;
    }
    const rect = visible ? node.getBoundingClientRect() : null;
    if (!rect?.width || !rect?.height) { outline.style.display = "none"; return null; }
    Object.assign(outline.style, { display: "block", left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
    return { x: rect.x / innerWidth, y: rect.y / innerHeight, width: rect.width / innerWidth, height: rect.height / innerHeight };
  }
  function draw() {
    if (selected) {
      const bounds = box(selected, selectedOutline);
      const signature = JSON.stringify(bounds);
      if (signature !== lastBox) { lastBox = signature; send("selection-geometry", { id: selected.id, box: bounds }); }
    } else selectedOutline.style.display = "none";
    if (hover && hover.id !== selected?.id) box(hover, hoverOutline);
    else hoverOutline.style.display = "none";
    requestAnimationFrame(draw);
  }
  addEventListener("message", (event) => {
    if (event.source !== parent || event.origin !== location.origin || !event.data?.flask) return;
    const message = event.data;
    if (message.type === "selection-context") {
      candidates = message.candidates || [];
      enabled = message.enabled !== false;
      nodes = new WeakMap();
      for (const candidate of candidates) {
        try { const node = document.querySelector(candidate.selector); if (node) nodes.set(node, candidate); } catch {}
      }
      if (selected) selected = candidates.find((item) => item.id === selected.id) || null;
      if (!enabled) { hover = null; hoverOutline.style.display = "none"; send("selection-hover", { id: null }); }
    }
    if (message.type === "select") {
      selected = candidates.find((item) => item.selector === message.selector) || null;
      lastBox = "";
    }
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
    const bounds = selected ? box(selected, selectedOutline) : null;
    send("selection", { user: true, selection: selected ? { ...selected, time: time(), box: bounds } : null });
  }, true);
  function mount() { document.body.append(hoverOutline, selectedOutline); draw(); }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount, { once: true }); else mount();
})();`;
