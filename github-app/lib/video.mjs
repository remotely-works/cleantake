import { createHash, randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cache, hosted, operator, projects, python, root, run, saveJSON, skill } from "./runtime.mjs";
import { collectPR, sourceLines } from "./pr-context.mjs";
import { planFilm } from "./film-plan.mjs";
import { narration } from "./narration.mjs";
import { callToAction, compose, coverHTML, sceneShot } from "./composition.mjs";
import { filmVersion } from "../profile.mjs";
import { normalizeRequest, requestProfile, videoTiming } from "../src/video-request.mjs";

const connectEditor = async receipt => hosted ? receipt : (await import("./editor.mjs")).connectEditor(receipt);
const exists = async path => { try { await stat(path); return true; } catch (error) { if (error.code === "ENOENT") return false; throw error; } };
const digest = async path => createHash("sha256").update(await readFile(path)).digest("hex");
const projectCommand = (args, options = {}) => run(python, [join(skill, "scripts/video_project.py"), ...args], options);

async function checkProse(files) {
  try { await run(python, [join(skill, "scripts/check_copy.py"), ...files, "--allow", "YAML"]); }
  catch (error) {
    const failures = (error.stdout ?? "").split("\n").filter(line => line.startsWith("FAIL")).map(line => line.split("“")[0].trim());
    throw new Error(failures.join("; ") || "The prose copy check failed. Inspect the authored copy metadata.");
  }
}

async function checkCopy(project, context) {
  await run(python, [join(root, "github-app/scripts/extract-copy.py"), project]);
  const literals = new Set([...callToAction(context).commands, ...context.files.flatMap(file => [file.path, ...sourceLines(file).map(line => line.trim())])]);
  const quoted = JSON.parse(await readFile(join(project, "metadata/code-copy.json"), "utf8"));
  if (quoted.some(text => !literals.has(text.trim()))) throw new Error("An authored source quote or identifier is absent from the pinned PR. Inspect metadata/code-copy.json.");
  await checkProse([join(project, "metadata/copy.json"), join(project, "audio/a/lines.txt")]);
}

export async function produceVideo(repository, number, expectedSha, progress = async () => {}, options = {}) {
  const request = normalizeRequest(options);
  const profile = requestProfile(request);
  await progress("Reading the pinned PR changes");
  const context = await collectPR(repository, number, expectedSha);
  context.videoRequest = request;
  const profileHash = createHash("sha256").update(JSON.stringify({ profile, request, baseSha: context.baseSha, filmVersion })).digest("hex").slice(0, 12);
  const project = join(projects, repository.split("/")[1], `pr-${repository.replace("/", "-")}-${number}-${context.headSha.slice(0, 12)}-${profileHash}`);
  const receiptPath = join(project, "out/operator-video.json");
  if (await exists(receiptPath)) {
    const receipt = JSON.parse(await readFile(receiptPath, "utf8"));
    if (await digest(receipt.video) !== receipt.videoSha256 || await digest(receipt.thumbnail) !== receipt.thumbnailSha256) throw new Error("A retained video changed. Restore the original artifacts before retrying.");
    const connected = await connectEditor(receipt);
    await saveJSON(receiptPath, connected);
    return connected;
  }
  if (!hosted) await run("bash", [join(skill, "scripts/setup.sh")], { timeout: 180000 });
  await mkdir(cache, { recursive: true, mode: 0o700 });
  if (!(await exists(join(project, "project.json")))) {
    const voices = join(cache, `voices-${randomUUID()}.json`);
    await saveJSON(voices, { host: profile.voice });
    try {
      await projectCommand(["init", project, "--brief", `${profile.duration}-second ${profile.theme} English draft explaining only ${repository} PR #${number}, pinned at ${context.headSha}. ${profile.narrator} narrates; no music. Evidence is the supplied GitHub patch, not a runtime test.`, "--repo-name", repository.split("/")[1], "--video-type", "pr-diff", "--mode", "lucky", "--theme", profile.theme, "--brand", "remotely", "--speaker-count", "1", "--voice-direction", "conversational", "--voices", voices]);
    } finally { await rm(voices, { force: true }); }
  }
  await saveJSON(join(project, "metadata/pr-context.json"), context);
  const planPath = join(project, "metadata/film-plan.json");
  let plan;
  if (await exists(planPath)) plan = JSON.parse(await readFile(planPath, "utf8"));
  else {
    await progress("Writing the evidence-based film plan");
    plan = await planFilm(context);
    await saveJSON(planPath, plan);
  }
  const prose = join(project, "metadata/prose-plan.json");
  await saveJSON(prose, [plan.title, plan.subtitle, ...plan.scenes.flatMap(scene => [scene.headline, scene.message, scene.narration])]);
  await checkProse([prose]);
  await progress(`Generating ${profile.narrator}'s narration`);
  const clips = await narration(project, plan.scenes, profile);
  await copyFile(join(root, "assets/app-icons/play.svg"), join(project, "assets/cleantake.svg"));
  await compose(project, context, plan, clips, profile);
  await saveJSON(join(project, "metadata/concepts.json"), {
    a: {
      title: plan.title,
      approach: "Outcome-first explanation with the prior state, changed behavior, exact source evidence, and a clear boundary.",
      pack: "developer",
      shots: plan.scenes.map(sceneShot),
      cta: (({ kind, line, commands, evidence }) => ({ kind, line, target: commands.join("\n"), evidence }))(callToAction(context)),
      honest_read: `Shots follow the evidence: ${plan.scenes.map(sceneShot).join(", ")}. Each panel arrives once with its contents; the strike, added line, highlight, or word ink-in lands as the narration reaches it. The empty placeholder card is gone. The opening is readable from frame zero. The film ends on a 4 s ${callToAction(context).kind} end card.`,
      casting: { direction: "conversational", speakers: { host: profile.voice } },
    },
  });
  await checkCopy(project, context);
  await progress("Freezing the film and validating its shots and end card");
  let batch;
  const state = JSON.parse(await readFile(join(project, "project.json"), "utf8"));
  const latest = state.batches.at(-1);
  if (latest) {
    const previous = JSON.parse(await readFile(join(project, "history/batches", latest, "batch.json"), "utf8"));
    const sources = Object.entries(previous.source_files).filter(([path]) => /^(candidates|compositions|audio|styles|assets)\//.test(path));
    const unchanged = await Promise.all(sources.map(async ([path, hash]) => await exists(join(project, path)) && await digest(join(project, path)) === hash));
    if (unchanged.every(Boolean)) batch = latest;
  }
  if (!batch) batch = (await projectCommand(["seal", project, "--request", `Automatically produce the single ${profile.duration}-second draft of ${repository} PR #${number}, at ${context.headSha}; ${profile.theme}, ${profile.narrator} narration, no music.`, "--concepts", join(project, "metadata/concepts.json")])).stdout.trim();
  await progress("Checking and rendering the frozen Cleantake composition");
  await projectCommand(["render", project, "--batch", batch, "--quality", "draft", "--fps", "30"], { timeout: 1200000 });
  const cover = join(project, "thumbnails/a");
  await run(python, [join(skill, "scripts/brand.py"), "--brand", "remotely", "--theme", profile.theme, "--out", cover]);
  await mkdir(join(cover, "metadata"), { recursive: true });
  await writeFile(join(cover, "index.html"), coverHTML(context, plan, profile));
  await saveJSON(join(cover, "metadata/brand-choice.json"), { brand: "remotely", selection: "repository", repository, reason: "The verified subject belongs to remotely-works; preserve the requested theme and Cleantake's own blue icon." });
  await checkCopy(project, context);
  await progress("Composing the matching thumbnail and packaging frame zero");
  await projectCommand(["thumbnail", project, "--batch", batch, "--candidate", "a", "--at", String(3 + videoTiming(profile.duration).sceneSeconds * 1.5), "--reason", "The middle evidence scene connects the PR's claimed result to an exact source excerpt; the cover uses that film's title and visual direction."], { timeout: 300000 });
  const thumbnails = JSON.parse(await readFile(join(project, "history/batches", batch, "thumbnails.json"), "utf8"));
  const packaged = thumbnails.a;
  if (!packaged.playback) throw new Error("The thumbnail did not produce a packaged video.");
  const video = join(project, packaged.playback.path);
  const thumbnail = join(project, packaged.path);
  const media = JSON.parse((await run("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", video])).stdout);
  const picture = media.streams.find(stream => stream.codec_type === "video");
  if (Math.abs(Number(media.format.duration) - profile.duration) > 0.15 || picture.width !== 1920 || picture.height !== 1080 || !media.streams.some(stream => stream.codec_type === "audio")) throw new Error("The video does not match the requested duration and narrated 1080p profile.");
  const receipt = {
    repository, number: Number(number), headSha: context.headSha, baseSha: context.baseSha, title: context.title,
    operator: operator.githubLogin, planning: plan.planning && { provider: plan.planning.provider, model: plan.planning.model }, profile, request, project, batch,
    video, thumbnail, videoSha256: await digest(video), thumbnailSha256: await digest(thumbnail),
    duration: Number(media.format.duration), width: picture.width, height: picture.height,
    generatedAt: new Date().toISOString(), limitations: plan.limitations,
  };
  if (!hosted) await progress("Opening the editable project in clean_video");
  const connected = await connectEditor(receipt);
  await saveJSON(receiptPath, connected);
  await progress("Video, thumbnail and editor are ready");
  return connected;
}
