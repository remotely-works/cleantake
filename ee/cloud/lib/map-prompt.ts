/**
 * Build the prompt a user pastes into their local coding agent to map one repository into a CleanTake Cloud storyboard.
 *
 * The agent runs on the user's own account, captures the real product where it can, and publishes through the
 * CleanTake CLI, so the storyboard lands on the repository's row in CleanTake Cloud.
 */
export function storyboardMapPrompt({ repository, apiUrl }: { repository: string; apiUrl: string }): string {
  const name = repository.split("/").pop();
  const dir = `$PROJECTS/${name}/cloud-storyboard/storyboard`;
  return `Map ${repository} into a CleanTake Cloud storyboard with the CleanTake skill. Map only; do not make a film.

1. Use a separate CleanTake checkout at commit 87d984b3204cd0b146824ac9a568a58ed5c0c1ae for the legacy storyboard CLI. Run its plugin/skills/cleantake/scripts/setup.sh. If CLOUD_URL is not ${apiUrl}, run \`video_project.py cloud login --api-url ${apiUrl}\` and wait for me to approve it in the browser.
2. Use a local checkout of https://github.com/${repository} on its default branch; clone it if I do not have one. Write nothing into the repository.
3. Follow the skill's references/screens.md: pick the 4-7 decisive screens, capture the running product at @2x where you can, and measure anchors. Write the storyboard to "${dir}" with "repository": "${repository}" in screens.json. Set each screen's "route" to the repository path of its main source file and "components" to the real component names, so merged pull requests refresh the right screens.
4. Run \`video_project.py storyboard push "${dir}" --cloud\` and give me the storyboard URL it prints.`;
}
