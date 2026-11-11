export function editorLink(projectId, origin = "http://127.0.0.1:5292") {
  if (!/^[a-f0-9]{16}$/.test(projectId)) throw new Error("Invalid clean_video project ID.");
  const base = new URL(origin);
  if (base.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(base.hostname) || base.username || base.password)
    throw new Error("The editor must use a local HTTP address.");
  return `${base.origin}/projects/${projectId}`;
}

export function validEditorLink(url, projectId) {
  try { return url === editorLink(projectId, new URL(url).origin); }
  catch { return false; }
}
