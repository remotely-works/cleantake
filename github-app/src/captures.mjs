export const captureRoles = ["before", "after"];

export function captureURL(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Supply an HTTPS screenshot link."); }
  const attachment = url.hostname === "github.com" && /^\/user-attachments\/assets\/[a-f0-9-]+\/?$/i.test(url.pathname);
  const githubImage = ["user-images.githubusercontent.com", "private-user-images.githubusercontent.com", "github-production-user-asset-6210df.s3.amazonaws.com"].includes(url.hostname);
  const r2Image = /^[0-9a-f]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/.test(url.hostname);
  if (url.protocol !== "https:" || url.port || url.username || url.password || !(attachment || githubImage || r2Image)) {
    throw new Error("Use a GitHub image attachment or a Cloudflare R2 screenshot link.");
  }
  return url;
}

function imageSource(text) {
  return text.match(/^!\[[^\]]*\]\((https:\/\/[^\s)]+)\)$/i)?.[1]
    ?? text.match(/^<img\b[^>]*?\bsrc=["'](https:\/\/[^"']+)["'][^>]*\/?>$/i)?.[1]?.replaceAll("&amp;", "&")
    ?? (/^https:\/\/\S+$/i.test(text) ? text : null);
}

export function readCaptureLines(lines) {
  const captures = {};
  const prose = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const label = line.match(/^(before|after):\s*(.*)$/i);
    const alt = line.match(/^!\[(before|after)\]\(/i);
    const role = (label?.[1] ?? alt?.[1])?.toLowerCase();
    let source = label ? label[2] : line;
    let end = i;
    if (label && !source) {
      while (end + 1 < lines.length && !lines[end + 1].trim()) end++;
      source = lines[end + 1]?.trim() ?? "";
      end++;
    }
    const url = role ? imageSource(source) : null;
    if (!url) {
      if (role && /^(?:!\[|<img\b|https?:\/\/)/i.test(source)) throw new Error(`Supply a valid ${role} screenshot link.`);
      prose.push(lines[i]);
      continue;
    }
    if (Object.hasOwn(captures, role)) throw new Error(`Supply one ${role} screenshot.`);
    captures[role] = captureURL(url).href;
    i = end;
  }
  return { captures, prose };
}
