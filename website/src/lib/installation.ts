export const repositoryUrl = 'https://github.com/remotely-works/cleantake';
export const installationUrl = `${repositoryUrl}#install`;
export const editorUrl = 'http://127.0.0.1:5292/projects';

export const harnesses = [
  {
    id: 'claude', name: 'Claude Code',
    commands: 'claude plugin marketplace add "$PWD/dist/claude"\nclaude plugin install cleantake@cleantake',
    firstVideo: '/cleantake default-auto 30s no voice',
    restart: 'Restart Claude Code after installing.',
    editor: 'Run the editor with CLEAN_VIDEO_AGENT=claude so Clippy uses the existing Claude Code login.'
  },
  {
    id: 'codex', name: 'Codex',
    commands: 'codex plugin marketplace add "$PWD/dist/codex"\ncodex plugin add cleantake@cleantake',
    firstVideo: '$cleantake:cleantake default-auto 30s no voice',
    restart: 'Start a new Codex session after installing.',
    editor: 'Run the editor with CLEAN_VIDEO_AGENT=codex so Clippy uses the existing Codex login.'
  },
  {
    id: 'pi', name: 'Pi',
    commands: 'pi install "$PWD/dist/pi"',
    firstVideo: '/skill:cleantake default-auto 30s no voice',
    restart: 'Start Pi again or use /reload after installing.',
    editor: 'Clippy in the editor uses Codex or Claude Code, not Pi. Use an existing signed-in installation of one of those if available. Otherwise explain that Clippy needs one, but the CleanTake skill still works in Pi. Do not install another agent without asking.'
  }
] as const;

export type Harness = (typeof harnesses)[number];

export function createSetupPrompt(harness: Harness, includeEditor: boolean): string {
  return [
    `Install CleanTake for ${harness.name} on this computer using ${installationUrl}.`,
    'Check access to the private remotely-works/cleantake GitHub repository first; if access is denied, stop and explain how to resolve it.',
    'Read its README before running install commands. Check Git, Node 22+, npm, Python 3.12+, FFmpeg and ffprobe; ask before installing missing tools or changing existing configuration.',
    'Reuse any existing checkout and native installation; do not add duplicate marketplaces or packages. Otherwise clone the repository into a permanent folder, run npm run build:plugins there, and use these native commands from that checkout:',
    harness.commands.replaceAll('\n', '; ') + '.',
    'Locate the installed CleanTake SKILL.md and follow its bundled setup instructions for pinned dependencies. Keep any saved films folder, or use ~/Cleantake-projects if none is set.',
    includeEditor
      ? `Also install the optional local editor from the same checkout using its documented commands. ${harness.editor} Start it at ${editorUrl} only if port 5292 is free, keep it bound to 127.0.0.1, and tell me how to stop it. Do not stop another service.`
      : 'Install the skill only; do not install or start the optional editor.',
    'Respect sandbox restrictions and ask for specific network or browser permissions if needed; never disable sandboxing or bypass approval prompts. Do not overwrite projects, make commits, upload files, generate a film, or use paid narration or music during setup.',
    `Finish by reporting what was installed and any remaining steps. ${harness.restart} Show this request for my first video, to run from the project I want to explain: ${harness.firstVideo}`
  ].join(' ');
}

export function manualInstallCommands(harness: Harness): string {
  return [
    `git clone ${repositoryUrl}.git`,
    'cd cleantake',
    'npm run build:plugins',
    harness.commands
  ].join('\n');
}
