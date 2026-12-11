const ready = fetch('./edit/shot-plan.json').then(response => response.json());
const screen = document.querySelector('iframe');
let current;
let drawMotion;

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
    drawMotion = scene.motion ? (await import(new URL(scene.motion, document.baseURI))).mount(doc.body) : null;
    doc.body.getBoundingClientRect();
    await Promise.all([doc.fonts.ready, ...Array.from(doc.images, image => image.decode())]);
    current = scene;
  }
  await drawMotion?.({ time: local / timeline.fps });
};
