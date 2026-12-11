import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { run } from './runtime.mjs';

/** Decode up to 20 seconds to seekable frames. The storyboard shows the first, middle and last decoded frames to the planner. Source audio is not used. */
export async function prepareRecording(project, {role, format, bytes}) {
  const folder = join(project, 'assets', `capture-${role}`);
  await rm(folder, {recursive:true, force:true});
  await mkdir(folder, {recursive:true});
  const source = join(folder, format === 'mov' ? 'source.mp4' : 'source.webm');
  await writeFile(source, bytes);
  const args = ['-v','error','-nostdin','-xerror','-y'];
  const fps = 12;
  await run('ffmpeg', [...args,'-protocol_whitelist','file','-max_pixels','16777216','-threads','2','-f',format,'-i',source,'-map','0:v:0','-an','-sn','-dn','-t','20','-vf',`fps=${fps},scale='min(1280,iw)':-2`,'-q:v','3','-start_number','0',join(folder,'%03d.jpg')],{timeout:60000});
  const frames = (await readdir(folder)).filter(f => /^\d{3}\.jpg$/.test(f)).length;
  if (!frames) throw new Error('The recording has no decodable video frames.');
  const samples = [0, Math.floor(frames / 2), frames - 1].flatMap(n => ['-i',join(folder,`${String(n).padStart(3,'0')}.jpg`)]);
  await run('ffmpeg',[...args,...samples,'-filter_complex','[0:v]scale=400:-2[a];[1:v]scale=400:-2[b];[2:v]scale=400:-2[c];[a][b][c]hstack=inputs=3','-frames:v','1',join(project,'assets',`capture-${role}.png`)]);
  return {frames, fps};
}
