import type { Feedback, ReviewMoment, Stroke } from "./types";

export function anchorContainsTime(
  feedback: Pick<Feedback, "anchor" | "timestamp" | "endTimestamp">,
  time: number,
  frameRate = 30,
) {
  if (feedback.anchor === "general" || feedback.anchor === "image") return true;
  const tolerance = 0.5 / (frameRate > 0 ? frameRate : 30);
  return feedback.anchor === "range" && feedback.endTimestamp !== undefined
    ? time >= feedback.timestamp - tolerance &&
        time <= feedback.endTimestamp + tolerance
    : Math.abs(time - feedback.timestamp) <= tolerance;
}

export function strokesAtTime(
  strokes: Stroke[],
  time: number,
  tolerance = 0.5,
) {
  return strokes.filter(
    (stroke) =>
      stroke.startTimestamp === undefined ||
      (time >= stroke.startTimestamp - tolerance &&
        time <= (stroke.endTimestamp ?? stroke.startTimestamp) + tolerance),
  );
}

export function reviewMomentAt(
  moments: ReviewMoment[] | undefined,
  recordingTime: number,
) {
  return (
    moments?.filter((moment) => moment.recordingTime <= recordingTime).at(-1) ??
    moments?.[0]
  );
}
