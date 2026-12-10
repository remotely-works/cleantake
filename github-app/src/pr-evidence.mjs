// Pure patch helpers shared by the Worker planner and local renderer.
export function sourceLines(file) {
  return file.patch.split("\n").filter(line => /^[ +\-]/.test(line) && !/^(---|\+\+\+)/.test(line)).map(line => line.slice(1));
}

export function changedLines(file, sign) {
  return file.patch.split("\n").filter(line => line.startsWith(sign) && !line.startsWith(sign.repeat(3))).map(line => line.slice(1));
}

export function boundContext(context, maxBytes = 60000, maxFiles = 60) {
  const bytes = value => new TextEncoder().encode(JSON.stringify(value)).length;
  if (context.files.length <= maxFiles && bytes(context) <= maxBytes) return context;
  const reason = 'patch outside planning budget';
  const bounded = { ...context, files: [], skipped: [...context.skipped, ...context.files.map(file => ({ path: file.path, reason }))] };
  if (bytes(bounded) > maxBytes) throw new Error('PR metadata exceeds the planning context budget.');
  const priority = file => {
    if (context.videoRequest?.focus?.includes(file.path)) return -1;
    if (file.status === 'removed') return 3;
    if (/(?:^|\/)(?:src|lib)\//.test(file.path)) return 0;
    return /\.(?:mjs|js|jsx|ts|tsx|py|go|rs|rb|java)$/.test(file.path) ? 1 : 2;
  };
  for (const file of context.files.toSorted((a, b) => priority(a) - priority(b))) {
    if (bounded.files.length >= maxFiles) break;
    const index = bounded.skipped.findIndex(item => item.path === file.path && item.reason === reason);
    const [omitted] = bounded.skipped.splice(index, 1);
    bounded.files.push(file);
    if (bytes(bounded) > maxBytes) {
      bounded.files.pop();
      bounded.skipped.splice(index, 0, omitted);
    }
  }
  if (!bounded.files.length) throw new Error('No complete PR patch fits the planning context budget.');
  return bounded;
}
