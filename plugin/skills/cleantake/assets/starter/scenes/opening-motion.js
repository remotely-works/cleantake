import { easeOut } from '../page/motion.js';

export function mount(body, { props }) {
  const title = body.querySelector('#opening-title');
  const index = body.querySelector('#opening-index');
  const bar = body.querySelector('.progress-fill');
  const total = props?.totalFrames || 210;

  return ({ frame, time }) => {
    bar.style.transform = `scaleX(${Math.min(1, frame / Math.max(1, total - 1)).toFixed(4)})`;
    const settle = easeOut(time / 0.5);
    title.style.transform = `translateY(${((1 - settle) * 10).toFixed(2)}px)`;
    const leadU = easeOut((time - 0.25) / 0.5);
    index.style.opacity = String((0.35 + 0.65 * leadU).toFixed(3));
    index.style.transform = `translateY(${((1 - leadU) * 12).toFixed(2)}px)`;
  };
}
