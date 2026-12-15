import { fork } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Keep credentials, raw patches and provider clients in the host. Pi gets only the skill, tool schemas, authored scenes and review frames. */
export async function invokeCleanTake(task, tools, infer) {
  const cwd = await mkdtemp(join(tmpdir(), 'cleantake-agent-'));
  try {
    const child = fork(new URL('./skill-session.mjs', import.meta.url), [], {
      cwd, env: { HOME: cwd, PI_OFFLINE: '1' }, execArgv: [], stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    try {
      return await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', code => reject(new Error(`CleanTake exited before delivery (${code}).`)));
        child.on('message', async ({ op, data }) => {
          try {
            if (op === 'done') return resolve(data);
            if (op === 'error') throw new Error(data);
            const tool = tools.find(t => t.name === op);
            if (!tool && op !== 'infer') throw new Error('Unknown CleanTake tool.');
            const result = tool ? await tool.execute(data) : await infer(data);
            child.send(result);
          } catch (error) { reject(error); }
        });
        child.send({ task, definitions: tools.map(({ execute, ...definition }) => definition) });
      });
    } finally { child.kill(); }
  } finally { await rm(cwd, { recursive: true, force: true }); }
}
