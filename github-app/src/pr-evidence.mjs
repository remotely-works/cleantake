// Pure patch helpers shared by the Worker planner and local renderer.
export function sourceLines(file) {
  return file.patch.split("\n").filter(line => /^[ +\-]/.test(line) && !/^(---|\+\+\+)/.test(line)).map(line => line.slice(1));
}

export function changedLines(file, sign) {
  return file.patch.split("\n").filter(line => line.startsWith(sign) && !line.startsWith(sign.repeat(3))).map(line => line.slice(1));
}
