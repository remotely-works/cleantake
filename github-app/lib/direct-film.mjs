import { join } from 'node:path';
import { copyFile, readFile } from 'node:fs/promises';
import { filmSchema, validateFilm } from '../src/film-plan.mjs';
import { planFilm } from './film-plan.mjs';
import { invokeCleanTake } from './skill-host.mjs';
import { inspectCut, reviewCut, reviewSchema } from './review-cut.mjs';
import { saveJSON } from './runtime.mjs';
import { narration } from './narration.mjs';
import { compose } from './composition.mjs';
import { exportFilm } from './export-film.mjs';

export async function directFilm({ project, context, profile, brand, visualEvidence, video, progress }) {
  const planPath = join(project, 'metadata/film-plan.json');
  const reviews = [];
  let plan, clips, duration;
  async function render() {
    validateFilm(context, plan);
    await saveJSON(planPath, plan);
    if (!clips) {
      await progress(`Generating ${profile.narrator}'s narration`);
      clips = await narration(project, [{ narration: plan.subtitle }, ...plan.scenes], profile);
    }
    duration = await compose(project, context, plan, clips, profile, brand);
    await progress(`Rendering cut ${reviews.length + 1}`);
    await exportFilm(project, video);
    await progress('Inspecting the rendered frames');
    const revision = reviews.length + 1;
    const content = await inspectCut(project, video, revision);
    const archive = join(project, 'edit', `review-${revision}`);
    await copyFile(planPath, join(archive, 'plan.json'));
    await copyFile(video, join(archive, 'video.mp4'));
    return content;
  }
  function tool(name, description, parameters, apply) {
    return { name, label: name, description, parameters, async execute(args) {
      apply(args);
      return { content: await render() };
    } };
  }
  const tools = [
    tool('render_cut', 'Narrate and export the verified film, then return frames for visual review.', filmSchema(context), args => {
      plan = { ...args, planning: plan.planning, usage: plan.usage };
    }),
    tool('revise_cut', 'Replace artwork without changing the voice track. Render and inspect again.', reviewSchema, ({ edits }) => {
      const changed = new Set();
      for (const edit of edits) {
        const scene = plan.scenes[edit.scene - 1];
        if (!scene || scene.capture || changed.has(edit.scene)) throw new Error('Only edit an authored scene once per review.');
        changed.add(edit.scene);
        scene.html = edit.html;
      }
    }),
  ];
  const subject = context.recap ? 'one repository recap covering every merged PR' : 'a PR film';
  const task = `Make ${subject} from the supplied evidence. The hosted renderer supplies the pinned tools, brand, voice, captions, encoding and review frames. Use only those capabilities. Do not execute repository code. The request authorizes this render, not publication by you.`;
  async function infer({ brief, result }) {
    if (!result) {
      await progress('Running the CleanTake skill in Pi');
      try { plan = JSON.parse(await readFile(planPath, 'utf8')); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        plan = await planFilm(context, { visualEvidence, brief });
      }
      const first = plan.scenes[0];
      if (!context.recap && first.depiction === 'graphic' && plan.scenes.length > 1 && first.narration.trim() === plan.subtitle.trim()) plan.scenes.shift();
      const { planning, usage, ...args } = plan;
      return { tool: 'render_cut', args, usage };
    }
    const { review, model, usage } = await reviewCut(brief, result, plan, reviews);
    if (!review.observations?.trim() || !Array.isArray(review.edits)) throw new Error('Incomplete visual review.');
    reviews.push({ model, decision: review.decision, observations: review.observations, scenes: review.edits.map(edit => edit.scene), usage });
    await saveJSON(join(project, 'metadata/reviews.json'), reviews);
    if (review.decision === 'approve' && !review.edits.length) return { text: review.observations, usage };
    if (review.decision !== 'revise' || !review.edits.length || reviews.length >= 3) throw new Error('CleanTake did not approve the rendered film. Inspect the saved reviews.');
    return { tool: 'revise_cut', args: review, usage };
  }
  await invokeCleanTake(task, tools, infer);
  if (reviews.at(-1)?.decision !== 'approve') throw new Error('Missing final visual approval.');
  return { plan, duration, reviews: reviews.length };
}
