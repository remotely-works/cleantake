import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from 'node:os';
import { setupDemo, matchingDemo } from '../src/product-demo.mjs';
import { basename, join } from "node:path";
import { projects, root, run, saveJSON } from "./runtime.mjs";
import { patchIndex } from "../src/pr-evidence.mjs";
import { collectPR } from "./pr-context.mjs";
import { planFilm } from "./film-plan.mjs";
import { readCaptureLines, captureRoles } from '../src/captures.mjs';
import { prepareRecording } from './ui-recording.mjs';
import { downloadCapture } from "./captures.mjs";
import { narration } from "./narration.mjs";
import { compose } from "./composition.mjs";
import { exportFilm } from "./export-film.mjs";
import { filmVersion } from "../profile.mjs";
import { normalizeRequest, requestProfile } from "../src/video-request.mjs";
import { brandForTheme, brandProfile } from "../src/brand.mjs";

const exists = async path => { try { await stat(path); return true; } catch (error) { if (error.code === "ENOENT") return false; throw error; } };
const digest = async path => createHash("sha256").update(await readFile(path)).digest("hex");
const fontsDir = join(root, "plugin/skills/cleantake/assets/fonts");

/**
 * Write the `:root` rule of a film's brand.css: its font stacks, then the brand's colors when it has any.
 * A brand font the renderer does not ship falls back to the bundled face behind it.
 */
export function brandRule(brand = null) {
  const stack = (name, bundled, generic) => [...new Set([name, bundled].filter(Boolean))].map(face => `"${face}"`).join(", ") + `, ${generic}`;
  const names = { accent: "accent", ground: "ground", ink: "ink", muted: "muted", surface2: "surface2", border: "border", titleUnderline: "title-underline" };
  const colors = Object.entries(brand?.colors ?? {}).map(([key, value]) => `--${names[key]}: ${value};`);
  if (brand?.colors.accent) colors.push(`--accent-tint: color-mix(in srgb, ${brand.colors.accent} 24%, transparent);`);
  return [":root {", `--display: ${stack(brand?.fonts.display, "Roobert", "sans-serif")};`, `--text: ${stack(brand?.fonts.text, "Inter", "sans-serif")};`,
    `--mono: ${stack(brand?.fonts.mono, "Geist Mono", "monospace")};`, ...colors, "}"].join(" ");
}

async function prepareAssets(project, brand, theme) {
  const fonts = [
    ["Roobert", join(root, "website/static/fonts/roobert-semibold.woff2"), "600"],
    ["Inter", join(fontsDir, "Inter.ttf"), "100 900"],
    ["Geist Mono", join(fontsDir, "GeistMono.ttf"), "100 900"],
  ];
  const css = [];
  for (const [family, file, weight] of fonts) {
    const name = basename(file);
    await copyFile(file, join(project, "assets", name));
    css.push(`@font-face { font-family: "${family}"; src: url("../assets/${name}"); font-weight: ${weight}; }`);
  }
  css.push(brandRule(brand));
  await writeFile(join(project, "styles/brand.css"), css.join("\n"));
  await copyFile(join(root, 'plugin/skills/cleantake/assets/brands/cleantake/assets', theme === 'dark' ? 'cleantake-mark-on-dark.svg' : 'cleantake-mark.svg'), join(project, "assets/cleantake.svg"));
}

export async function produceVideo(repository, number, expectedSha, progress = async () => {}, options = {}, repositoryBrand = null) {
  const { captures = {}, ...request } = normalizeRequest({ ...options, theme: options.theme ?? repositoryBrand?.theme ?? requestProfile({}).theme });
  const brand = brandForTheme(repositoryBrand, request.theme);
  const profile = brandProfile(requestProfile(request), brand);
  await progress("Reading the pinned PR changes");
  const context = await collectPR(repository, number, expectedSha, request);
  const images = [];
  const attached = readCaptureLines(context.description.split('\n'), {optional:true});
  context.description = attached.prose.join('\n');
  for (const role of captureRoles) {
    const url = captures[role] ?? attached.captures[role] ?? (role === 'demo' ? matchingDemo(context) : null);
    if (!url) continue;
    await progress(`Reading the ${role} visual evidence`);
    try {
      if (url === setupDemo) {
        const dir = await mkdtemp(join(tmpdir(), 'ct-demo-'));
        try {
          const out = join(dir, 'setup.webm');
          await run(process.execPath, [join(root,'github-app/scripts/record-setup.mjs'),out], {timeout:45000});
          const bytes = await readFile(out);
          images.push({role, optional: !captures[role], source: 'Shipped CleanTake setup selector, not a PR preview', bytes, format:'matroska', hash:createHash('sha256').update(bytes).digest('hex')});
        } finally { await rm(dir,{recursive:true,force:true}); }
      } else images.push({ role, optional: !captures[role], ...await downloadCapture(url) });
    }
    catch (error) { if (captures[role]) throw error; console.warn(`Optional ${role} media unavailable`); }
  }
  context.captures = images.map(({ role, hash, source, format, optional }) => ({ role, hash, source, kind: format ? 'recording' : 'screenshot', optional }));
  context.brand = brand;
  const profileHash = createHash("sha256").update(JSON.stringify({ profile, brand, request, baseSha: context.baseSha, captures: context.captures, filmVersion })).digest("hex").slice(0, 12);
  const project = join(projects, repository.split("/")[1], `pr-${repository.replace("/", "-")}-${number}-${context.headSha.slice(0, 12)}-${profileHash}`);
  const receiptPath = join(project, "out/pr-video.json");
  if (await exists(receiptPath)) {
    const receipt = JSON.parse(await readFile(receiptPath, "utf8"));
    if (await digest(receipt.video) !== receipt.videoSha256 || await digest(receipt.thumbnail) !== receipt.thumbnailSha256) throw new Error("A retained video changed. Restore the original artifacts before retrying.");
    return receipt;
  }
  for (const name of ["out", "metadata", "assets", "styles"]) {
    await mkdir(join(project, name), { recursive: true });
  }
  const visualEvidence = [];
  for (const { role, bytes, codec, format, optional } of images) {
    const path = join(project, "assets", `capture-${role}.png`);
    try {
      if (format) Object.assign(context.captures.find(c => c.role === role), await prepareRecording(project, {role, format, bytes}));
      else await run("ffmpeg", ["-v", "error", "-xerror", "-y", "-f", "image2pipe", "-c:v", codec, "-max_pixels", "33554432", "-i", "pipe:0",
      "-frames:v", "1", "-vf", "scale=w='min(iw,1920)':h='min(ih,1080)':force_original_aspect_ratio=decrease", path], { input: bytes });
      visualEvidence.push({ role, data: (await readFile(path)).toString("base64") });
    } catch (error) {
      if (!optional) throw error;
      context.captures = context.captures.filter(c => c.role !== role);
      console.warn(`Optional ${role} media could not be decoded`);
    }
  }
  await prepareAssets(project, brand, profile.theme);
  await saveJSON(join(project, "metadata/pr-context.json"), patchIndex(context));
  const planPath = join(project, "metadata/film-plan.json");
  let plan;
  if (await exists(planPath)) plan = JSON.parse(await readFile(planPath, "utf8"));
  else {
    await progress("Writing the evidence-based film plan");
    plan = await planFilm(context, { visualEvidence });
    await saveJSON(planPath, plan);
  }
  await progress(`Generating ${profile.narrator}'s narration`);
  const clips = await narration(project, plan.scenes, profile);
  const composed = await compose(project, context, plan, clips, profile, brand);
  const video = join(project, "out/video.mp4");
  const thumbnail = join(project, "out/thumbnail.jpg");
  await progress("Rendering the narrated film");
  await exportFilm(project, video);
  await run("ffmpeg", ["-v", "error", "-y", "-i", video, "-frames:v", "1", "-q:v", "2", thumbnail]);
  const media = JSON.parse((await run("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", video])).stdout);
  const picture = media.streams.find(stream => stream.codec_type === "video");
  if (Math.abs(Number(media.format.duration) - composed) > 0.15 || picture.width !== 1920 || picture.height !== 1080 || !media.streams.some(stream => stream.codec_type === "audio")) throw new Error("The video does not match its authored timeline and narrated 1080p profile.");
  const receipt = {
    repository, number: Number(number), headSha: context.headSha, baseSha: context.baseSha, title: context.title,
    planning: plan.planning && { provider: plan.planning.provider, model: plan.planning.model, inspectedFiles: plan.planning.inspectedFiles, changedFiles: plan.planning.changedFiles }, profile, request, project,
    video, thumbnail, videoSha256: await digest(video), thumbnailSha256: await digest(thumbnail),
    duration: Number(media.format.duration), width: picture.width, height: picture.height,
    generatedAt: new Date().toISOString(), limitations: plan.limitations,
  };
  await saveJSON(receiptPath, receipt);
  await progress("Video and thumbnail are ready");
  return receipt;
}
