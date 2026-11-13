export const repositoryUrl = 'https://github.com/remotely-works/cleantake';
export const installationUrl = `${repositoryUrl}#install`;

export const harnesses = [
  {
    id: 'claude', name: 'Claude Code',
    commands: 'claude plugin marketplace add "$PWD/dist/claude"\nclaude plugin install cleantake@cleantake',
    firstVideo: '/cleantake default-auto 30s no voice',
    restart: 'Restart Claude Code after installing.'
  },
  {
    id: 'codex', name: 'Codex',
    commands: 'codex plugin marketplace add "$PWD/dist/codex"\ncodex plugin add cleantake@cleantake',
    firstVideo: '$cleantake:cleantake default-auto 30s no voice',
    restart: 'Start a new Codex session after installing.'
  },
  {
    id: 'pi', name: 'Pi',
    commands: 'pi install "$PWD/dist/pi"',
    firstVideo: '/skill:cleantake default-auto 30s no voice',
    restart: 'Start Pi again or use /reload after installing.'
  }
] as const;

export type Harness = (typeof harnesses)[number];

export function createSetupPrompt(harness: Harness): string {
  return `Set up CleanTake and its editor for ${harness.name} from ${repositoryUrl}.`;
}

export function manualInstallCommands(harness: Harness): string {
  return [
    `git clone ${repositoryUrl}.git`,
    'cd cleantake',
    'npm run build:plugins',
    harness.commands,
    'npm ci --workspace clean-video-editor --include-workspace-root=false --ignore-scripts --no-audit --no-fund',
    harness.id === 'claude' ? 'CLEAN_VIDEO_AGENT=claude npm run dev' : 'npm run dev'
  ].join('\n');
}
