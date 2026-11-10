export const layerVisibilityBridge = String.raw`(() => {
  const style = document.createElement('style');
  style.dataset.flaskLayerVisibility = 'true';
  document.head.append(style);
  const muted = new Map();
  let frame = 0;
  function enforceMute() {
    for (const node of muted.keys()) node.muted = true;
    if (muted.size) frame = requestAnimationFrame(enforceMute);
  }
  addEventListener('message', (event) => {
    if (event.source !== parent || event.origin !== location.origin || !event.data?.flask || event.data.type !== 'layer-visibility') return;
    cancelAnimationFrame(frame);
    const selectors = (event.data.selectors || []).filter((value) => typeof value === 'string');
    const media = new Set();
    for (const selector of selectors) {
      try {
        for (const node of document.querySelectorAll(selector)) {
          if (node.matches('audio,video')) media.add(node);
          for (const child of node.querySelectorAll('audio,video')) media.add(child);
        }
      } catch {}
    }
    for (const [node, value] of muted) if (!media.has(node)) { node.muted = value; muted.delete(node); }
    for (const node of media) if (!muted.has(node)) muted.set(node, node.muted);
    style.textContent = selectors.map((selector) => selector + ',' + selector + ' *{visibility:hidden!important;pointer-events:none!important}').join('\n');
    enforceMute();
  });
})();`;
