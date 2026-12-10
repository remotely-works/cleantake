/** Sample a recorded terminal take at any time in seconds. Reveals input over [start, submit]; output is literal recorded text, never an executed command. */
export function terminalAt(time, { command, start = 0, submit, output = [] }) {
  const progress = submit > start ? Math.max(0, Math.min(1, (time - start) / (submit - start))) : Number(time >= submit);
  const chars = Array.from(command);
  return {
    input: chars.slice(0, Math.floor(chars.length * progress)).join(''),
    lines: time < submit ? [] : output.filter(line => line.at <= time).map(line => line.text),
    submitted: time >= submit,
  };
}

/** Select the last active cue in time order. Intervals include start and exclude end; gaps and empty tracks return null. Cues can carry a source line or callout as well as text. */
export function cueAt(time, cues) {
  return cues.findLast(cue => cue.start <= time && time < cue.end) ?? null;
}

/** Display a source excerpt as literal text. Line numbers are one-based; pass the first source line to retain its original numbering. */
export function codeLines(source, first = 1) {
  return source.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n').map((text, index) => ({ number: first + index, text }));
}
