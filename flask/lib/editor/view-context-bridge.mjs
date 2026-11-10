export const viewContextBridge = String.raw`(() => {
  function visible(node, rect) {
    let left = Math.max(0, rect.left), top = Math.max(0, rect.top);
    let right = Math.min(innerWidth, rect.right), bottom = Math.min(innerHeight, rect.bottom);
    let opacity = 1;
    for (let current = node; current; current = current.parentElement) {
      const style = getComputedStyle(current);
      opacity *= Number(style.opacity);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" || opacity <= 0.01) return false;
      if (current !== node && (style.overflowX !== "visible" || style.overflowY !== "visible")) {
        const clip = current.getBoundingClientRect();
        left = Math.max(left, clip.left); top = Math.max(top, clip.top);
        right = Math.min(right, clip.right); bottom = Math.min(bottom, clip.bottom);
      }
    }
    return right > left && bottom > top && rect.width > 0 && rect.height > 0;
  }
  addEventListener("message", (event) => {
    if (event.source !== parent || event.origin !== location.origin || !event.data?.flask || event.data.type !== "inspect-view") return;
    const request = event.data;
    const time = window.__player?.getTime?.() ?? request.time ?? 0;
    const elements = [];
    for (const candidate of request.candidates || []) {
      if (time < candidate.start || time >= candidate.start + candidate.duration) continue;
      let node;
      try { node = document.querySelector(candidate.selector); } catch { continue; }
      if (!node) continue;
      const tag = String(candidate.tag).toLowerCase();
      const audio = tag === "audio";
      const rect = node.getBoundingClientRect();
      if (!audio && !visible(node, rect)) continue;
      elements.push({
        id: candidate.id, tag, audio,
        text: audio ? "" : (node.textContent || "").replace(/\s+/g, " ").trim().slice(0, 1000),
        box: audio ? null : { x: rect.x / innerWidth, y: rect.y / innerHeight, width: rect.width / innerWidth, height: rect.height / innerHeight }
      });
    }
    parent.postMessage({ flask: true, type: "view-context", requestId: request.requestId, revision: new URL(location.href).searchParams.get("v") || request.revision, time, elements }, location.origin);
  });
})();`;
