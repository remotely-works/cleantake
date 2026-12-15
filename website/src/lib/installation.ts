export const repositoryUrl = 'https://github.com/remotely-works/cleantake';
export const installationUrl = `${repositoryUrl}#install`;

export const harnesses = [
  {
    id: 'claude', name: 'Claude Code',
    commands: 'claude plugin marketplace add remotely-works/cleantake\nclaude plugin install cleantake@cleantake',
    firstVideo: '/cleantake:cleantake Make a 30-second walkthrough without narration.',
    restart: 'Restart Claude Code after installing.'
  },
  {
    id: 'codex', name: 'Codex',
    commands: 'codex plugin marketplace add remotely-works/cleantake\ncodex plugin add cleantake@cleantake',
    firstVideo: '$cleantake:cleantake Make a 30-second walkthrough without narration.',
    restart: 'Start a new Codex session after installing.'
  },
  {
    id: 'pi', name: 'Pi',
    commands: 'pi install git:github.com/remotely-works/cleantake',
    firstVideo: '/skill:cleantake Make a 30-second walkthrough without narration.',
    restart: 'Start Pi again or use /reload after installing.'
  }
] as const;

export type Harness = (typeof harnesses)[number];

export function createSetupPrompt(harness: Harness): string {
  return `Set up CleanTake for ${harness.name} from ${repositoryUrl}. Check my access to the private repo and ask before installing. Use the Git source so I can update later:\n${harness.commands}`;
}
