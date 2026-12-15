const ready = fetch('./edit/shot-plan.json').then(response => response.json());
const screen = document.querySelector('iframe');
let current, caption, animations;

function mountArt(stage) {
  const template = stage.ownerDocument.createElement('template');
  template.innerHTML = stage.dataset.art;
  for (const element of template.content.querySelectorAll('*')) {
    if (!/^(div|section|article|header|footer|aside|main|nav|figure|figcaption|ol|ul|li|span|label|button|table|thead|tbody|tr|th|td|p|b|i|em|s|small|strong|br|hr|pre|code|mark|h[1-6]|style|svg|g|rect|path|circle|line|polygon|polyline|ellipse|text|tspan|defs|linearGradient|radialGradient|stop|clipPath|mask|filter|feGaussianBlur)$/i.test(element.localName)
      || element.getAttributeNames().some(name => /^(on|src|href|xlink:|is$)/i.test(name))) throw new Error('Unsupported element in film artwork: ' + element.localName);
  }
  stage.attachShadow({ mode: 'open' }).append(template.content);
}

window.draw = async frame => {
  const timeline = await ready;
  let local = frame;
  const scene = timeline.scenes.find(shot => {
    if (local < shot.duration) return true;
    local -= shot.duration;
    return false;
  });
  if (!scene) throw new RangeError(`Frame ${frame} is outside the film`);
  if (current !== scene) {
    await new Promise((resolve, reject) => {
      screen.onload = resolve;
      screen.onerror = () => reject(new Error(`Could not load ${scene.src}`));
      screen.src = scene.src;
    });
    const doc = screen.contentDocument;
    const stage = doc.querySelector('main[data-art]');
    if (stage) mountArt(stage);
    caption = doc.querySelector('.nf-subtitle span');
    doc.body.getBoundingClientRect();
    animations = stage ? stage.shadowRoot.getAnimations() : [];
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 0;
    }
    await Promise.all([doc.fonts.ready, ...Array.from(doc.images, image => image.decode())]);
    current = scene;
  }
  for (const animation of animations) animation.currentTime = 1000 * local / Math.max(1, scene.duration - 1);
  if (caption) caption.textContent = (scene.captions.findLast(c => c.start <= (local - 3) / timeline.fps) ?? scene.captions[0]).text;
};
