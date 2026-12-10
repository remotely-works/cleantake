export const repositoryUrl = 'https://github.com/remotely-works/cleantake';
export const installationUrl = `${repositoryUrl}#install`;

export const harnesses = [
  {
    id: 'claude', name: 'Claude Code',
    commands: 'claude plugin marketplace add "$PWD/dist/claude"\nclaude plugin install cleantake@cleantake',
    firstVideo: '/cleantake:cleantake Make a 30-second walkthrough without narration.',
    restart: 'Restart Claude Code, then run the first video prompt in your project.'
  },
  {
    id: 'codex', name: 'Codex',
    commands: 'codex plugin marketplace add "$PWD/dist/codex"\ncodex plugin add cleantake@cleantake',
    firstVideo: '$cleantake:cleantake Make a 30-second walkthrough without narration.',
    restart: 'Start a new Codex session after installing.'
  },
  {
    id: 'pi', name: 'Pi',
    commands: 'pi install "$PWD/dist/pi"',
    firstVideo: '/skill:cleantake Make a 30-second walkthrough without narration.',
    restart: 'Start Pi again or use /reload after installing.'
  }
] as const;

export type Harness = (typeof harnesses)[number];

export function createSetupPrompt(harness: Harness): string {
  return `Set up CleanTake for ${harness.name} from ${repositoryUrl}.`;
}

export function manualInstallCommands(harness: Harness): string {
  return [
    `git clone ${repositoryUrl}.git`,
    'cd cleantake',
    'npm run build:plugins',
    harness.commands
  ].join('\n');
}
