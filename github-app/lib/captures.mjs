import { createHash } from "node:crypto";
import { captureURL } from "../src/captures.mjs";

const maxBytes = 10 * 1024 * 1024;

export async function downloadCapture(value, { fetcher = fetch, githubToken = process.env.GH_TOKEN } = {}) {
  let url = captureURL(value);
  const signal = AbortSignal.timeout(60000);
  for (let redirects = 0; redirects <= 5; redirects++) {
    const headers = { Accept: "image/png, image/jpeg, video/webm, video/mp4", "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" };
    if (url.hostname === "github.com" && githubToken) headers.Authorization = `Bearer ${githubToken}`;
    const res = await fetcher(url, { headers, signal, redirect: "manual" });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get("location");
      await res.body?.cancel();
      if (!location) throw new Error("Screenshot redirect has no destination.");
      url = captureURL(new URL(location, url));
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(`Screenshot download returned HTTP ${res.status}. Check the attachment's access or expiry.`);
    }
    if (!res.body || Number(res.headers.get("content-length")) > maxBytes) {
      await res.body?.cancel();
      throw new Error("Supply a PNG, JPEG, WebM or MP4 up to 10 MiB.");
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of res.body) {
      length += chunk.length;
      if (length > maxBytes) throw new Error("The screenshot exceeds 10 MiB.");
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const codec = png ? 'png' : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'mjpeg' : null;
    const format = bytes.subarray(4, 8).toString() === 'ftyp' ? 'mov' : bytes.subarray(0, 4).equals(Buffer.from([26,69,223,163])) ? 'matroska' : null;
    if (!codec && !format) throw new Error('Supply a PNG or JPEG screenshot, or a WebM or MP4 recording.');
    return { bytes, codec, format, hash: createHash('sha256').update(bytes).digest('hex') };
  }
  throw new Error("Too many screenshot redirects.");
}
