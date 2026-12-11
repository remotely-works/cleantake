export const setupDemo = 'https://cleantake.dev/#start';

export function matchingDemo(context) {
  return context.repository === 'remotely-works/cleantake' && context.files.some(({path}) =>
    ['website/src/lib/components/InstallSection.svelte', 'website/src/lib/installation.ts'].includes(path)) ? setupDemo : null;
}
