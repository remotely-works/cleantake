export const slashCommands = [
  { name: "brief", description: "Draft changes to the brief and protected choices", agent: true },
  { name: "brand", description: "Draft changes to brand attributes", agent: true },
  { name: "trim", description: "Cut a tagged scene or transcript quote", agent: true },
  { name: "compare", description: "Compare two tagged versions in chat", agent: false },
  { name: "subtitles", description: "Show, hide, or style spoken captions", agent: true },
  { name: "workflows", description: "Create or edit reusable instructions", agent: false },
];

const withoutMention = (text) => String(text).trimStart().replace(/^@clippy\b\s*/i, "");

/** Return the lowercase slash command name at the start of a chat request, or null. */
export function commandName(text) {
  return withoutMention(text).match(/^\/([a-z][a-z0-9-]*)\b/i)?.[1]?.toLowerCase() || null;
}

/** Return the built-in agent command a request starts with, or null for plain requests and saved workflows. */
export function agentCommand(text) {
  const name = commandName(text);
  return slashCommands.some((command) => command.agent && command.name === name) ? name : null;
}

/** Map `/subtitles show|hide|clean|boxed|bold` to its deterministic operation and the text after the keyword. */
export function subtitleOperation(text) {
  const match = withoutMention(text).match(/^\/subtitles (show|hide|clean|boxed|bold)\b(.*)$/is);
  if (!match) return null;
  const value = match[1].toLowerCase();
  const operation = value === "show" || value === "hide" ? { type: "subtitles.visibility", enabled: value === "show" } : { type: "subtitles.style", style: value };
  return { operation, rest: match[2].trim() };
}
