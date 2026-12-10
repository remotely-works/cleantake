// Pure patch helpers shared by the Worker planner and local renderer.
export function sourceLines(file) {
  return file.patch.split("\n").filter(line => /^[ +\-]/.test(line) && !/^(---|\+\+\+)/.test(line)).map(line => line.slice(1));
}

export function changedLines(file, sign) {
  return file.patch.split("\n").filter(line => line.startsWith(sign) && !line.startsWith(sign.repeat(3))).map(line => line.slice(1));
}

export function patchIndex({ files, ...context }) {
  return { ...context, files: files.map(({ path, status, additions, deletions, patch }) => ({ path, status, additions, deletions, lines: patch.split("\n").length })) };
}

export function readPatch(files, { path, start = 1, end }) {
  const file = files.find(item => item.path === path);
  if (!file) throw new Error("Choose a path from the available patches.");
  const lines = file.patch.split("\n");
  end ??= lines.length;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || start > lines.length || end < start) {
    throw new Error(`Choose a patch range within lines 1–${lines.length}.`);
  }
  return lines.slice(start - 1, end).join("\n");
}
