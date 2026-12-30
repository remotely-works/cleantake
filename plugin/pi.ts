import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

const source = 'git:github.com/remotely-works/cleantake';
const checker = fileURLToPath(new URL('./updates.mjs', import.meta.url));

export default function cleanTake(pi: ExtensionAPI) {
  pi.on('session_start', (event, ctx) => {
    if (ctx.mode !== 'tui' || !['startup', 'resume'].includes(event.reason)) return;
    void pi.exec('node', [checker, 'pi'], { timeout: 3000 }).then(({ code, stdout }) => {
      if (code === 0 && stdout.trim()) ctx.ui.notify(stdout.trim(), 'info');
    }).catch(() => {});
  });

  pi.registerCommand('cleantake-update', {
    description: 'Update the CleanTake Git package and reload Pi',
    async handler(_args, ctx) {
      const result = await pi.exec('pi', ['update', source, '--no-approve'], { cwd: homedir() });
      if (result.code !== 0) {
        ctx.ui.notify(`CleanTake update failed. Check the Git source and network connection. For local installs, update the original checkout and run /reload.\n${result.stderr.trim()}`, 'error');
        return;
      }
      await ctx.reload();
    },
  });
}
