export const scrubSheet = { columns: 6, rows: 4, width: 320, height: 180 };
export const scrubFrameCount = scrubSheet.columns * scrubSheet.rows;

export function scrubFrameTime(duration, index) {
  return Math.max(0, duration - 1 / 30) * index / (scrubFrameCount - 1);
}
