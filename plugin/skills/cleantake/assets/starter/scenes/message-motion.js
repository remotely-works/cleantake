import { easeOut } from '../page/motion.js';

export function mount(body, { props }) {
  const heading = body.querySelector('#message-heading');
  const copy = body.querySelector('#message-body');
  const bar = body.querySelector('.time-left-fill');
  const total = props?.totalFrames || 210;

  return ({ frame, time }) => {
    bar.style.transform = `scaleX(${Math.max(0, 1 - frame / total).toFixed(4)})`;
    const u = easeOut(time / 0.5);
    heading.style.opacity = String((0.25 + 0.75 * u).toFixed(3));
    heading.style.transform = `translateY(${((1 - u) * 14).toFixed(2)}px)`;
    const c = easeOut((time - 0.25) / 0.5);
    copy.style.opacity = String((0.2 + 0.8 * c).toFixed(3));
    copy.style.transform = `translateY(${((1 - c) * 14).toFixed(2)}px)`;
  };
}
